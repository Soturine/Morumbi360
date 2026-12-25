import * as THREE from 'three';
import {
  type CameraPose, type Vec3, enuUpToField, solarPosition, sunDirectionEnu, sectorTRange, zonedToUtc,
} from '@m360/stadium-core';
import type { LoadedVenue } from '../data/venues.ts';
import { CameraController } from './controls.ts';
import { pickRay, type PickResult } from './picking.ts';
import { createFieldRoot, fieldToWorld, worldToField } from './frame.ts';
import { buildPitch, buildTrack } from './build/pitch.ts';
import { buildApron, buildFacade, buildGround, buildTiers, sectorOutline } from './build/structure.ts';
import { CrowdLayer, SeatLayer } from './build/seats.ts';
import { buildContext, buildFeatures, contextLabels, type FeatureGroup } from './build/features.ts';
import { terrainHeight, type Gate, type VenueContext } from '@m360/stadium-core';
import { FlagLayer, MatchSim } from './build/match.ts';
import { CloudDome } from './build/sky.ts';
import { SkyEnvironment } from './build/environment.ts';
import { patchShaders } from './build/shader-patches.ts';
import { SHADOW_HALF_M, createShadowMap, shadowMapSize } from './build/shadow-map.ts';
import { LabelLayer } from './build/labels.ts';
import { segmentHit } from '@m360/stadium-core';

export type QualityLevel = 'baixa' | 'media' | 'alta';

export interface RenderStats {
  readonly drawCalls: number;
  readonly triangles: number;
  readonly frameMs: number;
}

const QUALITY: Record<QualityLevel, { dpr: number; shadows: number; seatStride: number; crowdMax: number }> = {
  baixa: { dpr: 1, shadows: 0, seatStride: 2, crowdMax: 12000 },
  media: { dpr: 1.5, shadows: 2048, seatStride: 1, crowdMax: 30000 },
  alta: { dpr: 2, shadows: 4096, seatStride: 1, crowdMax: 60000 },
};

/** Distância (m) da câmera ao centro do campo a partir da qual a borda das sombras não é suavizada. */
const SHARP_SHADOW_M = 150;

/** Abaixo de 10 quadros por segundo, jogadores e bandeiras param (ADR-042). */
const SLOW_FRAME_MS = 100;

/**
 * Adaptador de renderização. Não guarda estado de negócio: recebe comandos da UI
 * (seleção, pose, cenário) e emite eventos (pick, hover, falhas).
 */
export class StadiumRenderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  /** Conteúdo no frame do campo (espelho em Z para orientação real; ver frame.ts). */
  readonly world = createFieldRoot();
  readonly camera = new THREE.PerspectiveCamera(50, 1, 0.1, 3000);
  readonly controls: CameraController;
  private readonly sun = new THREE.DirectionalLight(0xffffff, 2.2);
  private readonly floods: THREE.SpotLight[] = [];
  private readonly sky: SkyEnvironment;
  private labels: LabelLayer | null = null;
  private showLabels = true;
  private readonly clouds = new CloudDome();
  private seats: SeatLayer | null = null;
  private crowd: CrowdLayer | null = null;
  private match: MatchSim | null = null;
  private flags: FlagLayer | null = null;
  private outline: THREE.Line | null = null;
  private features: FeatureGroup | null = null;
  private contextGroup: THREE.Group | null = null;
  private marker: THREE.Mesh;
  private needsRender = true;
  private raf = 0;
  private last = performance.now();
  private simTime = 0;
  private quality: QualityLevel = 'media';
  private animateSim = false;
  /** Quadros lentos seguidos em que só a animação decorativa pediu desenho; `animPaused` a interrompe. */
  private slowIdleFrames = 0;
  private animPaused = false;
  private shadowsDirty = true;
  private simFrame = 0;
  private disposed = false;
  onPick: (p: PickResult | null) => void = () => {};
  onHover: (p: PickResult | null) => void = () => {};
  onContextLost: () => void = () => {};
  onContextRestored: () => void = () => {};
  onFrame: (stats: RenderStats) => void = () => {};

  constructor(readonly canvas: HTMLCanvasElement, private readonly venue: LoadedVenue, quality: QualityLevel) {
    patchShaders(); // antes de compilar qualquer material
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene.fog = new THREE.Fog('#c9dcea', 500, 2300);
    this.sky = new SkyEnvironment(this.renderer, this.scene);
    this.controls = new CameraController(this.camera, canvas);
    this.controls.onChange = () => { this.needsRender = true; }; // só a câmera mudou: as sombras continuam valendo
    this.renderer.shadowMap.autoUpdate = false;
    this.scene.add(this.sky.mesh, this.sun, this.sun.target, this.world, this.clouds.mesh);
    this.marker = new THREE.Mesh(new THREE.ConeGeometry(1.2, 3, 16), new THREE.MeshBasicMaterial({ color: '#ffd23f', depthTest: false }));
    this.marker.rotation.x = Math.PI;
    this.marker.renderOrder = 20;
    this.marker.visible = false;
    this.world.add(this.marker);
    this.buildStatic();
    this.setQuality(quality);
    canvas.addEventListener('webglcontextlost', this.onLost, false);
    canvas.addEventListener('webglcontextrestored', this.onRestored, false);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointermove', this.onPointerMove);
    this.loop();
  }

  private buildStatic() {
    const { pack, model, tierMesh } = this.venue;
    this.world.add(buildGround(model));
    if (pack.bowl.track) this.world.add(buildTrack({ coeffs: pack.bowl.track.inner.coeffs }, { coeffs: pack.bowl.track.outer.coeffs }));
    this.world.add(buildPitch(pack.field.lengthM, pack.field.widthM, this.renderer.capabilities.getMaxAnisotropy()));
    this.world.add(buildTiers(tierMesh));
    this.world.add(buildFacade(model, pack.bowl.facadeHeightM.value));
    this.features = buildFeatures(pack, model);
    this.world.add(this.features.group);
    this.match = new MatchSim(pack.field.lengthM, pack.field.widthM);
    this.world.add(this.match.group);
    // Bandeiras ilustrativas na última fileira do nível superior, atrás dos gols: ninguém senta atrás delas.
    // Antes ficavam na fileira 8 e tapavam o campo de quem estava mais acima, sem entrar no cálculo de visão.
    const spots: { x: number; y: number; z: number; yaw: number; color: string }[] = [];
    const sup = [...model.levels].sort((a, b) => b.order - a.order)[0];
    if (sup) {
      const colors = ['#c8102e', '#ffffff', '#1c1c1e'];
      [0, 0.5].forEach((t0, side) => {
        for (let k = -4; k <= 4; k++) {
          const t = (t0 + k * 0.012 + 1) % 1;
          const p = model.rowPoint(sup.id, sup.profile.rows, t);
          spots.push({ x: p[0], y: sup.profile.startHeightM + (sup.profile.rows - 1) * sup.profile.riserM + 2.6, z: p[1], yaw: side ? Math.PI : 0, color: colors[(k + 6) % 3]! });
        }
      });
    }
    this.flags = new FlagLayer(spots);
    this.world.add(this.flags.group);
    // refletores: uma luz por treliça do pack, apontada para o gramado (fotometria ilustrativa, sem dados reais)
    for (const f of pack.features ?? []) {
      if (f.kind !== 'light-rig') continue;
      const mid = f.pathXZ[Math.floor(f.pathXZ.length / 2)]!;
      const light = new THREE.SpotLight(0xf3f6ff, 0, 245, 1.12, 0.55, 0);
      light.position.copy(fieldToWorld([mid[0], f.heightM, mid[1]]));
      light.target.position.copy(fieldToWorld([-mid[0] * 0.12, 0, 0]));
      this.floods.push(light);
      this.scene.add(light, light.target);
    }
  }

  /** Entorno (OSM) carregado sob demanda; não afeta métricas. */
  setContext(ctx: VenueContext | null, gates: readonly Gate[] = []) {
    if (this.contextGroup) {
      this.world.remove(this.contextGroup);
      this.contextGroup.traverse((o) => { if (o instanceof THREE.Mesh || o instanceof THREE.Sprite) { o.geometry.dispose(); disposeMaterial(o.material); } });
      this.contextGroup = null;
    }
    if (this.labels) {
      this.world.remove(this.labels.group);
      this.labels.dispose();
      this.labels = null;
    }
    const plain = this.scene.getObjectByName('ground-outside');
    if (ctx) {
      this.contextGroup = buildContext(ctx, gates);
      if (ctx.terrain) this.contextGroup.add(buildApron(this.venue.model, (x, z) => terrainHeight(ctx.terrain!, x, z)));
      this.world.add(this.contextGroup);
      this.labels = new LabelLayer(contextLabels(ctx, gates), (a, b) => segmentHit(this.venue.bvh, worldToField(a), worldToField(b), 0.01) !== null);
      this.world.add(this.labels.group);
      // com relevo, a planície de fundo desce abaixo do ponto mais baixo da grade (vira só o horizonte)
      if (plain && ctx.terrain) plain.position.y = Math.min(...ctx.terrain.heightsDm) / 10 - 1.5;
      const ter = ctx.terrain;
      this.controls.groundAt = ter ? (x, z) => terrainHeight(ter, x, z) : null;
    } else {
      if (plain) plain.position.y = -0.1;
      this.controls.groundAt = null;
    }
    this.precompileOtherLighting(); // os materiais do entorno chegam depois dos do estádio
    this.invalidate();
  }

  setQuality(q: QualityLevel) {
    this.quality = q;
    this.animPaused = false; // com outra qualidade a máquina pode dar conta
    this.slowIdleFrames = 0;
    const cfg = QUALITY[q];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, cfg.dpr));
    this.renderer.shadowMap.enabled = cfg.shadows > 0;
    this.sun.castShadow = cfg.shadows > 0;
    if (cfg.shadows > 0) {
      const s = this.sun.shadow.camera;
      s.left = s.bottom = -SHADOW_HALF_M; s.right = s.top = SHADOW_HALF_M; s.near = 10; s.far = 900;
      s.updateProjectionMatrix();
      this.sun.shadow.bias = -0.0004;
      this.sun.shadow.normalBias = 0.6;
      this.fitShadowMap();
    }
    // reconstruir assentos (stride depende da qualidade)
    if (this.seats) {
      this.world.remove(this.seats.group);
      this.seats.dispose();
    }
    this.seats = new SeatLayer(this.venue.seats, this.venue.model.levels.length, cfg.seatStride);
    this.world.add(this.seats.group);
    this.scene.traverse((o) => { if (o instanceof THREE.Mesh) for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.needsUpdate = true; });
    this.invalidate();
  }

  /** Troca a resolução das sombras quando a câmera se aproxima ou se afasta (só na qualidade alta há mais de uma). */
  private fitShadowMap() {
    const max = QUALITY[this.quality].shadows;
    if (!max) return;
    const shadow = this.sun.shadow;
    const size = shadowMapSize(max, this.camera.position.length(), this.canvas.height, this.camera.fov, shadow.map?.width);
    // de longe um ponto do mapa é menor que um pixel: suavizar a borda com mais leituras não aparece
    shadow.radius = this.camera.position.length() > SHARP_SHADOW_M ? 0 : 1;
    if (shadow.map?.width === size) return;
    shadow.map?.depthTexture?.dispose();
    shadow.map?.dispose();
    shadow.mapSize.set(size, size);
    shadow.map = createShadowMap(size);
    this.shadowsDirty = true;
  }

  resize(w: number, h: number) {
    if (w <= 0 || h <= 0) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.invalidate();
  }

  /** Algo na cena mudou: redesenha o quadro e o mapa de sombras. */
  invalidate() { this.needsRender = true; this.shadowsDirty = true; }

  /** Ilumina por posição solar calculada (data/hora local do venue). */
  setEnvironment(whenLocal: string) {
    const { pack } = this.venue;
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(whenLocal);
    if (!m) return;
    const utc = zonedToUtc(+m[1]!, +m[2]!, +m[3]!, +m[4]!, +m[5]!, pack.geo.timezone);
    const sp = solarPosition(utc, pack.geo.lat, pack.geo.lon);
    const d = enuUpToField(pack.geo, sunDirectionEnu(sp));
    const el = sp.elevationDeg;
    const day = THREE.MathUtils.smoothstep(el, -4, 8);
    this.sun.position.copy(fieldToWorld([d[0] * 500, d[1] * 500, d[2] * 500]));
    this.sun.target.position.set(0, 0, 0);
    this.sun.intensity = 4 * day * THREE.MathUtils.smoothstep(el, -1, 6);
    const warm = THREE.MathUtils.smoothstep(el, 0, 20);
    this.sun.color.setRGB(1, 0.72 + 0.25 * warm, 0.48 + 0.44 * warm);
    const { horizon } = this.sky.update({ day, warm, sunDir: this.sun.position.clone().normalize() });
    (this.scene.fog as THREE.Fog).color.copy(horizon);
    this.scene.environmentIntensity = 0.95 + 0.9 * (1 - day);
    // luz apagada sai da cena: com intensidade zero ela ainda custaria em cada pixel
    for (const f of this.floods) { f.intensity = 2.1 * (1 - day); f.visible = day < 1; }
    this.sun.visible = this.sun.intensity > 0 || !this.floods.length;
    this.precompileOtherLighting();
    this.features?.setNight(day < 0.3);
    this.clouds.setDaylight(day);
    this.renderer.toneMappingExposure = 1.02 + 0.4 * (1 - day);
    this.invalidate();
    return sp;
  }

  private precompile: ReturnType<typeof setTimeout> | undefined;
  /**
   * O número de luzes faz parte do shader. Compila em segundo plano as versões de dia (sol), anoitecer (sol e holofotes)
   * e noite (holofotes) que ainda faltam, uma por vez, para arrastar a barra de horário não travar a tela.
   */
  private precompileOtherLighting() {
    clearTimeout(this.precompile);
    if (!this.floods.length) return;
    const pending = [[true, true], [false, true], [true, false]] as const;
    const step = (k: number) => {
      if (this.disposed || this.renderer.getContext().isContextLost()) return;
      const [sun, floods] = pending[k]!;
      const lights = [this.sun, ...this.floods], was = lights.map((l) => l.visible);
      lights.forEach((l, i) => { l.visible = i ? floods : sun; });
      this.renderer.compile(this.scene, this.camera); // o que já está compilado não custa de novo
      lights.forEach((l, i) => { l.visible = was[i]!; });
      if (k + 1 < pending.length) this.precompile = setTimeout(() => step(k + 1), 700);
    };
    this.precompile = setTimeout(() => step(0), 2500);
  }

  /** Nuvens ilustrativas (sem clima real). */
  setClouds(on: boolean) {
    this.clouds.visible = on;
    this.invalidate();
  }

  setLabels(on: boolean) {
    this.showLabels = on;
    this.invalidate();
  }

  setScenario(opts: { crowdDensity: number; standing: boolean; match: boolean; flags: boolean; hiddenLevels: Set<number>; excludeNear?: Vec3 | null }) {
    if (!this.crowd) {
      this.crowd = new CrowdLayer(this.venue.seats);
      this.world.add(this.crowd.group);
    }
    this.crowd.update(opts.crowdDensity, opts.standing, QUALITY[this.quality].crowdMax, opts.hiddenLevels, opts.excludeNear ? { x: opts.excludeNear[0], y: opts.excludeNear[1], z: opts.excludeNear[2], r: 0.75 } : null);
    if (this.match) this.match.group.visible = opts.match;
    if (this.flags) this.flags.group.visible = opts.flags;
    this.animateSim = opts.match || opts.flags;
    this.invalidate();
  }

  setSimulationRunning(run: boolean) {
    this.animateSim = run;
    this.invalidate();
  }

  setLevelVisibility(levelIndex: number, visible: boolean) {
    this.seats?.setLevelVisible(levelIndex, visible);
    this.invalidate();
  }

  paintSeats(selectedSector: number | null, hoverSector: number | null, heat: ((gi: number) => number) | null) {
    this.seats?.paint({ selectedSector, hoverSector, heat, dimOthers: !heat });
    this.invalidate();
  }

  highlightSector(sectorId: string | null) {
    if (this.outline) {
      this.world.remove(this.outline);
      this.outline.geometry.dispose();
      (this.outline.material as THREE.Material).dispose();
      this.outline = null;
    }
    const s = sectorId ? this.venue.model.sectorById(sectorId) : undefined;
    if (s) {
      const r = sectorTRange(this.venue.model, s);
      if (r) {
        this.outline = sectorOutline(this.venue.model, s.levelId, r, 0xffd23f);
        this.world.add(this.outline);
      }
    }
    this.invalidate();
  }

  setMarker(p: Vec3 | null) {
    this.marker.visible = !!p && this.controls.mode === 'orbit';
    if (p) this.marker.position.set(p[0], p[1] + 4, p[2]);
    this.invalidate();
  }

  enterSeat(pose: CameraPose) {
    this.marker.visible = false;
    this.controls.enterSeat(pose, performance.now());
  }
  updateSeat(pose: CameraPose) { this.controls.updateSeat(pose, performance.now()); }
  exitSeat() { this.controls.exitSeat(); }

  private rayFromEvent(e: PointerEvent): { o: Vec3; d: Vec3 } {
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, this.camera);
    // raio no mundo → frame do campo (a BVH do core está no frame do campo)
    return { o: worldToField(ray.ray.origin), d: worldToField(ray.ray.direction) };
  }

  private onPointerUp = (e: PointerEvent) => {
    if (this.controls.lastDragDistance > 6 || this.controls.mode === 'seat') return;
    const { o, d } = this.rayFromEvent(e);
    this.onPick(pickRay(this.venue.model, this.venue.bvh, o, d, true));
  };

  private hoverPending = false;
  private onPointerMove = (e: PointerEvent) => {
    if (e.buttons || this.controls.mode === 'seat' || this.hoverPending || e.pointerType === 'touch') return;
    this.hoverPending = true;
    requestAnimationFrame(() => {
      this.hoverPending = false;
      const { o, d } = this.rayFromEvent(e);
      this.onHover(pickRay(this.venue.model, this.venue.bvh, o, d, false));
    });
  };

  /** Renderiza uma pose arbitrária para imagem (miniaturas do comparador), sem alterar a câmera principal. */
  renderPoseToDataUrl(pose: CameraPose, width = 480, height = 300): string {
    const cam = new THREE.PerspectiveCamera(pose.vFovDeg, width / height, 0.1, 3000);
    cam.position.copy(fieldToWorld(pose.eye));
    const f = [Math.sin(pose.yaw) * Math.cos(pose.pitch), Math.sin(pose.pitch), Math.cos(pose.yaw) * Math.cos(pose.pitch)];
    cam.lookAt(fieldToWorld([pose.eye[0] + f[0]!, pose.eye[1] + f[1]!, pose.eye[2] + f[2]!]));
    const marker = this.marker.visible;
    this.marker.visible = false;
    if (this.labels) this.labels.group.visible = false;
    const size = new THREE.Vector2();
    this.renderer.getSize(size);
    const dpr = this.renderer.getPixelRatio();
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(width, height, false);
    this.updateDetail(cam); // o quadro seguinte da câmera principal ajusta de novo
    this.renderer.render(this.scene, cam);
    const url = this.canvas.toDataURL('image/jpeg', 0.85);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(size.x, size.y, false);
    this.marker.visible = marker;
    this.invalidate();
    return url;
  }

  /** Cadeiras e torcida perto da câmera com a malha detalhada, o resto com a simples (ADR-041 e ADR-044). */
  private updateDetail(camera: THREE.Camera) {
    const eye = worldToField(camera.position);
    this.seats?.updateDetail(eye);
    this.crowd?.updateDetail(eye);
  }

  /** Captura de tela (para exportar comparação) — força um render síncrono antes. */
  snapshot(): string {
    this.renderer.render(this.scene, this.camera);
    return this.canvas.toDataURL('image/png');
  }

  private onLost = (e: Event) => {
    e.preventDefault();
    cancelAnimationFrame(this.raf);
    this.onContextLost();
  };
  private onRestored = () => {
    this.invalidate();
    this.onContextRestored();
    this.loop();
  };

  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    const gap = now - this.last;
    const dt = Math.min(0.1, gap / 1000);
    this.last = now;
    const moving = this.controls.update(now, dt);
    const animating = this.animateSim && !this.controls.reducedMotion && !this.animPaused;
    if (animating && !moving && !this.needsRender) {
      this.slowIdleFrames = gap > SLOW_FRAME_MS ? this.slowIdleFrames + 1 : 0;
      if (this.slowIdleFrames >= 6) this.animPaused = true; // enfeite não pode travar o painel de quem tem máquina lenta
    }
    if (animating) {
      this.simTime += dt;
      this.match?.step(dt);
      this.flags?.step(this.simTime);
    }
    if (!(moving || this.needsRender || animating)) return;
    this.needsRender = false;
    this.fitShadowMap();
    // o sol não anda entre quadros; para as sombras dos jogadores basta 1 quadro em 4, ou 1 em 8 de longe (atraso de ~2 pixels)
    const every = this.camera.position.length() > 150 ? 8 : 4;
    if (this.shadowsDirty || (animating && ++this.simFrame % every === 0)) {
      this.renderer.shadowMap.needsUpdate = true;
      this.shadowsDirty = false;
    }
    this.updateDetail(this.camera);
    // plano próximo maior fora do assento: mais precisão de profundidade nas pinturas e placas vistas de longe
    const near = this.controls.mode === 'seat' || this.controls.inTransition ? 0.1 : 2;
    if (this.camera.near !== near) {
      this.camera.near = near;
      this.camera.updateProjectionMatrix();
    }
    this.labels?.update(this.camera, this.canvas.clientWidth, this.canvas.clientHeight, this.showLabels && this.controls.mode === 'orbit');
    const t0 = performance.now();
    this.renderer.render(this.scene, this.camera);
    const frameMs = performance.now() - t0;
    this.onFrame({ drawCalls: this.renderer.info.render.calls, triangles: this.renderer.info.render.triangles, frameMs });
  };

  dispose() {
    this.disposed = true;
    clearTimeout(this.precompile);
    cancelAnimationFrame(this.raf);
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored);
    this.canvas.removeEventListener('pointerup', this.onPointerUp);
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.controls.dispose();
    this.clouds.dispose();
    this.labels?.dispose();
    this.sky.dispose();
    this.seats?.dispose();
    this.crowd?.dispose();
    this.match?.dispose();
    this.flags?.dispose();
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh || o instanceof THREE.Line) {
        o.geometry.dispose();
        disposeMaterial(o.material);
      }
    });
    this.renderer.dispose();
  }
}

/** Libera material (ou lista de materiais, como a do telão) e a textura `map`, se houver. */
export function disposeMaterial(material: THREE.Material | THREE.Material[]) {
  for (const m of Array.isArray(material) ? material : [material]) {
    (m as THREE.Material & { map?: THREE.Texture | null }).map?.dispose();
    m.dispose();
  }
}

export function detectWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}
