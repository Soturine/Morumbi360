import * as THREE from 'three';
import type { MapLabel } from './labels.ts';
import { limitCasters, ringDistance } from './casters.ts';
import { mergeStatic } from './merge.ts';
import { mulberry32 } from '@m360/stadium-core';
import type { BowlModel, Gate, VenueContext, VenueFeature, VenuePack, Vec2 } from '@m360/stadium-core';
import { arcAt, benchRoofM, buildArcTable, evalCurve, outwardNormal, tAtArc, tAtPolarAngle, terrainHeight } from '@m360/stadium-core';

const GATE_POST_M = 5;

/**
 * Elementos complementares do estádio (telões, refletores, bancos, camarotes, faixas) e entorno (OSM).
 * Toda posição vem do venue pack/contexto; nada aqui inventa coordenadas — só dá forma visual a elas.
 * Os obstáculos que entram no cálculo de visão estão em stadium-core/geometry/occluders.ts, com as mesmas medidas.
 */

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const concrete = () => new THREE.MeshStandardMaterial({ color: 0xc9c4ba, roughness: 0.92 });
const steel = () => new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.5, metalness: 0.6 });

/** Instâncias de caixas alinhadas entre pares de pontos (vigas, tubos). */
export class BeamBatch {
  private readonly mats: THREE.Matrix4[] = [];
  constructor(private readonly w: number, private readonly h: number) {}
  add(a: THREE.Vector3, b: THREE.Vector3, w = this.w, h = this.h) {
    const len = a.distanceTo(b);
    if (len < 1e-3) return;
    const m = new THREE.Matrix4().lookAt(a, b, Math.abs(b.y - a.y) > len * 0.99 ? v3(1, 0, 0) : v3(0, 1, 0));
    m.scale(v3(w, h, len));
    m.setPosition(a.clone().add(b).multiplyScalar(0.5));
    this.mats.push(m);
  }
  build(material: THREE.Material, name: string): THREE.InstancedMesh {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    const im = new THREE.InstancedMesh(geo, material, Math.max(1, this.mats.length));
    this.mats.forEach((m, i) => im.setMatrixAt(i, m));
    im.count = this.mats.length;
    im.castShadow = true;
    im.receiveShadow = true;
    im.name = name;
    return im;
  }
}

/** Fita horizontal ao longo de uma polilinha (pinturas no piso). */
function ribbon(path: readonly Vec2[], width: number, y: number, material: THREE.Material): THREE.Mesh {
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < path.length; i++) {
    const a = path[Math.max(0, i - 1)]!;
    const b = path[Math.min(path.length - 1, i + 1)]!;
    let dx = b[0] - a[0], dz = b[1] - a[1];
    const l = Math.hypot(dx, dz) || 1;
    dx /= l; dz /= l;
    const p = path[i]!;
    pos.push(p[0] - dz * width / 2, y, p[1] + dx * width / 2, p[0] + dz * width / 2, y, p[1] - dx * width / 2);
    if (i > 0) idx.push((i - 1) * 2, i * 2, (i - 1) * 2 + 1, i * 2, i * 2 + 1, (i - 1) * 2 + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, material);
  m.receiveShadow = true;
  return m;
}

function shapeFromXZ(poly: readonly Vec2[]): THREE.Shape {
  // ShapeGeometry fica no plano XY; após rotação -90° em X, (x, y) → (x, -z)
  return new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z)));
}

function flatArea(poly: readonly Vec2[], y: number, material: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.ShapeGeometry(shapeFromXZ(poly)), material);
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  m.receiveShadow = true;
  return m;
}

const yawToCenter = (x: number, z: number) => Math.atan2(-x, -z);

export interface FeatureGroup {
  readonly group: THREE.Group;
  /** Materiais emissivos (luminárias, telões) ajustados conforme dia/noite. */
  setNight(night: boolean): void;
}

/** Contorno do escudo (forma de "casa invertida": topo reto, laterais curtas e ponta inferior). */
function emblemShape(w: number, d: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, d / 2);
  s.lineTo(w / 2, d / 2);
  s.lineTo(w / 2, d / 2 - 0.22 * d);
  s.lineTo(0, -d / 2);
  s.lineTo(-w / 2, d / 2 - 0.22 * d);
  s.closePath();
  return s;
}

/** Letreiro: linha principal em vermelho, secundária em cinza escuro, fundo transparente. */
function letteringTexture(lines: readonly string[], aspect: number): THREE.CanvasTexture {
  const Hh = 128, W = Math.min(4096, Math.round(Hh * aspect));
  const c = document.createElement('canvas');
  c.width = W;
  c.height = Hh;
  const x = c.getContext('2d');
  if (x) {
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = '#c8102e';
    x.font = `700 ${Math.round(Hh * 0.5)}px Georgia, 'Times New Roman', serif`;
    x.fillText(lines[0] ?? '', W / 2, Hh * 0.33, W * 0.92);
    if (lines[1]) {
      x.fillStyle = '#3a3a3a';
      x.font = `700 ${Math.round(Hh * 0.26)}px Arial, sans-serif`;
      x.fillText(lines[1], W / 2, Hh * 0.8, W * 0.7);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function buildFeatures(pack: VenuePack, model: BowlModel): FeatureGroup {
  const g = new THREE.Group();
  g.name = 'features';
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xf4f6ff, emissive: 0xffffff, emissiveIntensity: 0.15, roughness: 0.3 });
  // telões: conteúdo genérico (placar fictício "0 × 0", sem times, marcas ou anúncios reais)
  const screenTex = videoBoardTexture();
  const screenMat = new THREE.MeshStandardMaterial({ color: 0x0b0d10, emissive: 0xffffff, emissiveMap: screenTex, emissiveIntensity: 0.55, roughness: 0.35, metalness: 0.2 });
  const ledMats: THREE.MeshStandardMaterial[] = [];
  const benchGlass = new THREE.MeshPhysicalMaterial({ color: 0xbfd4e6, transparent: true, opacity: 0.35, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false });
  const adMat = new THREE.MeshStandardMaterial({ color: 0x0b0d10, emissive: 0xffffff, emissiveMap: adBoardTexture(), emissiveIntensity: 0.8, roughness: 0.5, side: THREE.DoubleSide });

  // gramado entre o campo e a pista (antes era piso cinza)
  if (pack.bowl.track) {
    const ti = pack.bowl.track.inner;
    const poly: Vec2[] = [];
    for (let i = 0; i < 160; i++) poly.push(evalCurve(ti, i / 160));
    g.add(flatArea(poly, 0.005, new THREE.MeshStandardMaterial({ color: 0x457f3a, roughness: 1 })));
  }

  const trusses = new BeamBatch(0.35, 0.35);
  const masts = new BeamBatch(1.1, 1.1);
  const lamps = new BeamBatch(1.2, 0.7);
  const frames = new BeamBatch(0.3, 0.3);
  const benchSeats = new BeamBatch(0.5, 0.5);
  const benchPosts = new BeamBatch(0.08, 0.08);
  // pintura de piso: uma camada por cor, na ordem em que a cor aparece (polígonos da mesma cor não se sobrepõem)
  const paintLayers = new Map<string, number>();
  const paintMats = new Map<string, THREE.Material>();

  for (const f of pack.features) {
    switch (f.kind) {
      case 'video-board': {
        const [x, z] = f.centerXZ;
        const yaw = yawToCenter(x, z);
        const board = new THREE.Mesh(new THREE.BoxGeometry(f.widthM, f.heightM, 0.9), [steel(), steel(), steel(), steel(), screenMat, steel()]);
        board.position.set(x, f.baseHeightM + f.heightM / 2, z);
        board.rotation.y = yaw;
        board.castShadow = true;
        board.name = f.id;
        g.add(board);
        // pés de apoio
        const right = v3(Math.cos(yaw), 0, -Math.sin(yaw));
        for (const s of [-0.35, 0.35]) {
          const p = v3(x, 0, z).addScaledVector(right, s * f.widthM);
          frames.add(v3(p.x, f.baseHeightM - 1.5, p.z), v3(p.x, f.baseHeightM + 0.2, p.z), 0.5, 0.5);
        }
        break;
      }
      case 'light-rig': {
        const h = f.heightM;
        const pts = f.pathXZ.map(([x, z]) => v3(x, h, z));
        // treliça espacial: banzos superior/inferior, frente/trás, e diagonais
        const inward = (p: THREE.Vector3) => v3(-p.x, 0, -p.z).normalize();
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i]!;
          const n = inward(p);
          const corners = [p.clone(), p.clone().addScaledVector(n, 2.5), p.clone().setY(h - 3), p.clone().addScaledVector(n, 2.5).setY(h - 3)];
          frames.add(corners[0]!, corners[2]!); frames.add(corners[1]!, corners[3]!); frames.add(corners[0]!, corners[1]!); frames.add(corners[2]!, corners[3]!);
          if (i > 0) {
            const q = pts[i - 1]!;
            const nq = inward(q);
            const prev = [q.clone(), q.clone().addScaledVector(nq, 2.5), q.clone().setY(h - 3), q.clone().addScaledVector(nq, 2.5).setY(h - 3)];
            for (let k = 0; k < 4; k++) trusses.add(prev[k]!, corners[k]!);
            trusses.add(prev[0]!, corners[2]!, 0.2, 0.2);
            trusses.add(prev[1]!, corners[3]!, 0.2, 0.2);
            // luminárias na face voltada para o campo
            for (let s = 0.25; s < 1; s += 0.25) {
              const a = q.clone().lerp(p, s).addScaledVector(n, 2.9).setY(h - 1.2);
              lamps.add(a.clone().setY(h - 1.6), a.clone().setY(h - 0.8));
            }
          }
        }
        // mastros duplos externos + braços até a treliça
        const mid = pts[Math.floor(pts.length / 2)]!;
        for (const [mx, mz] of f.mastsXZ) {
          const n = inward(v3(mx, 0, mz));
          const side = v3(-n.z, 0, n.x);
          for (const s of [-1.6, 1.6]) {
            const base = v3(mx, 0, mz).addScaledVector(side, s);
            masts.add(base, base.clone().setY(h + 2));
          }
          // braço: do topo dos mastros ao ponto mais próximo da treliça
          let best = mid;
          for (const p of pts) if (p.distanceToSquared(v3(mx, h, mz)) < best.distanceToSquared(v3(mx, h, mz))) best = p;
          trusses.add(v3(mx, h + 2, mz), best.clone().setY(h), 0.8, 0.8);
          trusses.add(v3(mx, h - 4, mz), best.clone().setY(h - 3), 0.6, 0.6);
          // plataforma
          const plat = new THREE.Mesh(new THREE.BoxGeometry(6, 0.5, 6), steel());
          plat.position.set(mx, h - 6, mz);
          g.add(plat);
        }
        break;
      }
      case 'bench': {
        const [x, z] = f.centerXZ;
        const sx = Math.sign(x) || 1;
        const grp = new THREE.Group();
        grp.name = f.id;
        // cobertura plana (medida no LiDAR), fundo e laterais de vidro, montantes vermelhos
        const roofY = benchRoofM(f), back = x + sx * (f.depthM / 2 - 0.05);
        const roof = new THREE.Mesh(new THREE.BoxGeometry(f.depthM, 0.08, f.lengthM), new THREE.MeshStandardMaterial({ color: 0xe9e4de, roughness: 0.45 }));
        roof.position.set(x, roofY - 0.04, z);
        roof.castShadow = true;
        grp.add(roof);
        const pane = (w: number, px: number, pz: number, ry: number) => {
          const m = new THREE.Mesh(new THREE.PlaneGeometry(w, roofY - 0.08), benchGlass);
          m.position.set(px, (roofY - 0.08) / 2, pz);
          m.rotation.y = ry;
          grp.add(m);
        };
        pane(f.lengthM, back, z, Math.PI / 2);
        pane(f.depthM, x, z - f.lengthM / 2, 0);
        pane(f.depthM, x, z + f.lengthM / 2, 0);
        const ribs = Math.max(2, Math.round(f.lengthM / 2));
        for (let k = 0; k <= ribs; k++) {
          const zz = z - f.lengthM / 2 + (k * f.lengthM) / ribs;
          benchPosts.add(v3(back, 0, zz), v3(back, roofY - 0.08, zz));
        }
        const n = f.seats ?? Math.round(f.lengthM / 0.55);
        for (let k = 0; k < n; k++) {
          const zz = z - f.lengthM / 2 + 0.3 + (k * (f.lengthM - 0.6)) / Math.max(1, n - 1);
          benchSeats.add(v3(x + sx * 0.4, 0.1, zz), v3(x + sx * 0.4, 0.55, zz), 0.45, 0.45);
        }
        g.add(grp);
        // área técnica (Regra 1 / regulamentos): 1 m além de cada lado do banco, até 1 m da linha lateral — tracejado
        const tl = pack.field.widthM / 2;
        if (f.lengthM >= 8) {
          const x0 = sx * (tl + 1), x1 = x - sx * (f.depthM / 2);
          const z0 = z - f.lengthM / 2 - 1, z1 = z + f.lengthM / 2 + 1;
          const dash = new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 0.6, gapSize: 0.4 });
          const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([v3(x1, 0.04, z0), v3(x0, 0.04, z0), v3(x0, 0.04, z1), v3(x1, 0.04, z1)]), dash);
          line.computeLineDistances();
          line.name = `${f.id}-area-tecnica`;
          g.add(line);
        }
        break;
      }
      case 'tunnel-ramp': {
        // O piso do entorno não é recortado: a boca aparece como abertura escura com rampa em degradê,
        // muretas nas laterais e no fundo (onde o túnel segue coberto).
        const grp = new THREE.Group();
        grp.name = f.id;
        const w = f.widthM, L = f.lengthM;
        const c = document.createElement('canvas');
        c.width = 8;
        c.height = 64;
        const cx = c.getContext('2d');
        if (cx) {
          const gr = cx.createLinearGradient(0, 0, 0, 64);
          gr.addColorStop(0, '#6f6d68');
          gr.addColorStop(1, '#0c0c0e');
          cx.fillStyle = gr;
          cx.fillRect(0, 0, 8, 64);
        }
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, L), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -3 }));
        floor.rotation.x = -Math.PI / 2;
        floor.position.y = 0.04;
        grp.add(floor);
        const wallMat = new THREE.MeshStandardMaterial({ color: 0xb8b4aa, roughness: 0.85 });
        const wallH = 1.0, t = 0.2;
        for (const sx of [-1, 1]) {
          const wall = new THREE.Mesh(new THREE.BoxGeometry(t, wallH, L), wallMat);
          wall.position.set(sx * (w / 2 + t / 2), wallH / 2, 0);
          wall.castShadow = true;
          grp.add(wall);
        }
        const back = new THREE.Mesh(new THREE.BoxGeometry(w + 2 * t, wallH, t), wallMat);
        back.position.set(0, wallH / 2, L / 2 + t / 2);
        grp.add(back);
        // a forma local desce para +Z; gira para a direção de campo headingDeg (0 = +Z)
        grp.rotation.y = (f.headingDeg * Math.PI) / 180;
        grp.position.set(f.centerXZ[0], 0, f.centerXZ[1]);
        g.add(grp);
        break;
      }
      case 'emblem': {
        const w = f.widthM, d = f.depthM;
        const shield = emblemShape(w, d);
        const grp = new THREE.Group();
        grp.name = f.id;
        const body = new THREE.Mesh(
          new THREE.ExtrudeGeometry(shield, { depth: 0.35, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.05, bevelSegments: 1 }),
          new THREE.MeshStandardMaterial({ color: 0xe9e9e6, roughness: 0.7 }),
        );
        body.castShadow = true;
        grp.add(body); // sempre neutro: o app não desenha marca de clube (ADR-030)
        // forma no plano XY → piso: topo do escudo (+Y da forma) aponta para o ângulo de campo `rotationDeg`
        grp.rotation.order = 'YXZ';
        grp.rotation.x = -Math.PI / 2;
        grp.rotation.y = (f.rotationDeg * Math.PI) / 180 + Math.PI;
        grp.position.set(f.centerXZ[0], 0.02, f.centerXZ[1]);
        g.add(grp);
        break;
      }
      case 'facade-lettering': {
        if (f.artwork === 'none') break;
        const outer = model.outer;
        const H = pack.bowl.facadeHeightM.value;
        const t0 = tAtPolarAngle(outer, (f.angleDeg * Math.PI) / 180);
        // amostra o arco ao redor do centro por comprimento aproximado
        const n = 48;
        const pts: { x: number; z: number; nx: number; nz: number }[] = [];
        let span = 0;
        const step = 0.0005;
        // encontra Δt que cobre lengthM/2 para cada lado
        let ta = t0, tb = t0;
        while (span < f.lengthM / 2) {
          const p0 = evalCurve(outer, ta), p1 = evalCurve(outer, ta - step);
          span += Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
          ta -= step;
        }
        span = 0;
        while (span < f.lengthM / 2) {
          const p0 = evalCurve(outer, tb), p1 = evalCurve(outer, tb + step);
          span += Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
          tb += step;
        }
        for (let i = 0; i <= n; i++) {
          // percorre o arco de tb para ta; com o espelho do frame do campo (frame.ts) o u é invertido abaixo para o
          // texto correr da esquerda para a direita de quem olha de fora
          const t = tb - ((tb - ta) * i) / n;
          const p = evalCurve(outer, ((t % 1) + 1) % 1);
          const nn = outwardNormal(outer, ((t % 1) + 1) % 1);
          pts.push({ x: p[0] + nn[0] * 0.06, z: p[1] + nn[1] * 0.06, nx: nn[0], nz: nn[1] });
        }
        const pos: number[] = [], uv: number[] = [], idx: number[] = [];
        const y0 = H - 2.55, y1 = H + 0.35;
        pts.forEach((q, i) => {
          pos.push(q.x, y0, q.z, q.x, y1, q.z);
          uv.push(1 - i / n, 0, 1 - i / n, 1);
          if (i > 0) idx.push((i - 1) * 2, i * 2, (i - 1) * 2 + 1, i * 2, i * 2 + 1, (i - 1) * 2 + 1);
        });
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        geo.setIndex(idx);
        geo.computeVertexNormals();
        const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: letteringTexture(f.lines, f.lengthM / 2.3), transparent: true, roughness: 0.8, side: THREE.DoubleSide }));
        m.name = f.id;
        g.add(m);
        break;
      }
      case 'hospitality-band': {
        const level = model.levelById(f.levelId);
        if (!level) break;
        const ref = model.curveFor(f.levelId);
        const [a0, a1] = f.angularRangeDeg;
        const full = Math.abs(a1 - a0) >= 360;
        const n = 220;
        const pos: number[] = [];
        const idx: number[] = [];
        let t0 = 0, t1 = 1;
        if (!full) {
          t0 = tAtPolarAngle(ref.curve, (a1 * Math.PI) / 180);
          t1 = tAtPolarAngle(ref.curve, (a0 * Math.PI) / 180);
          if (t1 < t0) t1 += 1;
        }
        for (let i = 0; i <= n; i++) {
          const t = (t0 + ((t1 - t0) * i) / n) % 1;
          const p = evalCurve(ref.curve, t);
          const nn = outwardNormal(ref.curve, t);
          const x = p[0] + nn[0] * f.offsetM, z = p[1] + nn[1] * f.offsetM;
          pos.push(x, f.bottomHeightM, z, x, f.topHeightM, z);
          if (i > 0) idx.push((i - 1) * 2, i * 2, (i - 1) * 2 + 1, i * 2, i * 2 + 1, (i - 1) * 2 + 1);
          if (i % 3 === 0) frames.add(v3(x, f.bottomHeightM, z), v3(x, f.topHeightM, z), 0.12, 0.12);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setIndex(idx);
        geo.computeVertexNormals();
        const glass = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x2b3440, roughness: 0.15, metalness: 0.5, side: THREE.DoubleSide }));
        glass.name = f.id;
        g.add(glass);
        break;
      }
      case 'pole-set': {
        const geo = new THREE.CylinderGeometry(f.radiusM * 0.7, f.radiusM, 1, 10);
        geo.translate(0, 0.5, 0);
        const mat = new THREE.MeshStandardMaterial({ color: 0xb8bcc2, roughness: 0.6, metalness: 0.3 });
        const inst = new THREE.InstancedMesh(geo, mat, f.positionsXZ.length);
        const mtx = new THREE.Matrix4();
        // do topo da fachada (aprox.) até o topo medido: a base fica escondida na estrutura
        const base = Math.max(0, f.topHeightM - 9);
        f.positionsXZ.forEach(([x, z], i) => { mtx.compose(v3(x, base, z), new THREE.Quaternion(), v3(1, f.topHeightM - base, 1)); inst.setMatrixAt(i, mtx); });
        inst.castShadow = true;
        inst.name = f.id;
        g.add(inst);
        break;
      }
      case 'led-ribbon': {
        if (!model.levelById(f.levelId)) break;
        const ref = model.curveFor(f.levelId);
        const [a0, a1] = f.angularRangeDeg;
        const full = Math.abs(a1 - a0) >= 360;
        let t0 = 0, t1 = 1;
        if (!full) {
          t0 = tAtPolarAngle(ref.curve, (a1 * Math.PI) / 180);
          t1 = tAtPolarAngle(ref.curve, (a0 * Math.PI) / 180);
          if (t1 < t0) t1 += 1;
        }
        const n = 360;
        const pos: number[] = [], uv: number[] = [], idx: number[] = [];
        const repeats = 48; // padrão repetido ao longo do anel
        for (let i = 0; i <= n; i++) {
          const t = (t0 + ((t1 - t0) * i) / n) % 1;
          const p = evalCurve(ref.curve, t);
          const nn = outwardNormal(ref.curve, t);
          const x = p[0] + nn[0] * f.offsetM, z = p[1] + nn[1] * f.offsetM;
          pos.push(x, f.bottomHeightM, z, x, f.topHeightM, z);
          uv.push((i / n) * repeats, 0, (i / n) * repeats, 1);
          if (i > 0) idx.push((i - 1) * 2, (i - 1) * 2 + 1, i * 2, i * 2, (i - 1) * 2 + 1, i * 2 + 1);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        geo.setIndex(idx);
        geo.computeVertexNormals();
        const tex = ledRibbonTexture();
        const ledMat = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.9, roughness: 0.4, side: THREE.DoubleSide });
        ledMats.push(ledMat);
        const led = new THREE.Mesh(geo, ledMat);
        led.name = f.id;
        g.add(led);
        break;
      }
      case 'ad-boards': {
        // face de LED voltada para o centro do campo + caixa escura atrás; u acompanha a direita de quem
        // olha do centro (no frame do campo, espelhado, direita = (fz, −fx)).
        const pos: number[] = [], uv: number[] = [], idx: number[] = [];
        const y0 = f.baseHeightM, y1 = f.baseHeightM + f.heightM;
        const PANEL_M = 12; // comprimento de uma repetição do conteúdo
        for (const [a, b] of f.segmentsXZ) {
          const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
          const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
          const fl = Math.hypot(mx, mz) || 1;
          const right = [mz / fl, -mx / fl];
          const [p, q] = (b[0] - a[0]) * right[0]! + (b[1] - a[1]) * right[1]! >= 0 ? [a, b] : [b, a];
          const k = pos.length / 3;
          pos.push(p[0], y0, p[1], p[0], y1, p[1], q[0], y0, q[1], q[0], y1, q[1]);
          uv.push(0, 0, 0, 1, len / PANEL_M, 0, len / PANEL_M, 1);
          idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
          // caixa de suporte (atrás da face)
          const back = new THREE.Mesh(new THREE.BoxGeometry(len, f.heightM, 0.25), steel());
          const nx = -mx / fl, nz = -mz / fl;
          back.position.set(mx - nx * 0.14, (y0 + y1) / 2, mz - nz * 0.14);
          back.rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]) + Math.PI / 2;
          g.add(back);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        geo.setIndex(idx);
        geo.computeVertexNormals();
        const face = new THREE.Mesh(geo, adMat); // a caixa fica 1,5 cm atrás da face
        face.name = f.id;
        g.add(face);
        break;
      }
      case 'tribune': {
        if (!model.levelById(f.levelId)) break;
        const curve = model.curveFor(f.levelId).curve;
        const table = buildArcTable(curve);
        const sc = arcAt(table, tAtPolarAngle(curve, (f.angleDeg * Math.PI) / 180));
        const n = 24;
        const front: [THREE.Vector3, THREE.Vector3][] = [], back: [THREE.Vector3, THREE.Vector3][] = [];
        for (let i = 0; i <= n; i++) {
          const sArc = sc + f.lengthM * (i / n - 0.5);
          const t = tAtArc(table, ((sArc % table.length) + table.length) % table.length);
          const p = evalCurve(curve, t), nn = outwardNormal(curve, t);
          const at = (off: number, y: number) => v3(p[0] + nn[0] * off, y, p[1] + nn[1] * off);
          const fo = f.offsetM - f.depthM / 2, bo = f.offsetM + f.depthM / 2;
          front.push([at(fo, f.bottomHeightM), at(fo, f.topHeightM - 0.45)]);
          back.push([at(bo, f.bottomHeightM), at(bo, f.topHeightM)]);
        }
        const quads = (rows: [THREE.Vector3, THREE.Vector3][]) => {
          const pos: number[] = [], idx: number[] = [];
          rows.forEach(([a, b], i) => {
            pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
            if (i > 0) idx.push((i - 1) * 2, i * 2, (i - 1) * 2 + 1, i * 2, i * 2 + 1, (i - 1) * 2 + 1);
          });
          const geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
          geo.setIndex(idx);
          geo.computeVertexNormals();
          return geo;
        };
        const tg = new THREE.Group();
        tg.name = f.id;
        // vidro frontal, laje de cobertura (da frente, com beiral, até o fundo) e fechamentos laterais
        tg.add(new THREE.Mesh(quads(front), new THREE.MeshStandardMaterial({ color: 0x1f2730, roughness: 0.12, metalness: 0.55, side: THREE.DoubleSide })));
        const roofMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(f.roofColor), roughness: 0.7, side: THREE.DoubleSide });
        tg.add(new THREE.Mesh(quads(front.map(([, b], i) => {
          const eave = b.clone().add(b.clone().sub(back[i]![1]).setY(0).normalize().multiplyScalar(1.2));
          return [eave.setY(b.y + 0.45), back[i]![1].clone()];
        })), roofMat));
        for (const i of [0, n]) {
          const wall = new THREE.BufferGeometry().setFromPoints([front[i]![0], front[i]![1], back[i]![1], front[i]![0], back[i]![1], back[i]![0]]);
          wall.computeVertexNormals();
          tg.add(new THREE.Mesh(wall, new THREE.MeshStandardMaterial({ color: 0xd9d6cf, roughness: 0.9, side: THREE.DoubleSide })));
        }
        g.add(tg);
        break;
      }
      case 'ground-paint': {
        const key = f.color.toLowerCase();
        if (!paintLayers.has(key)) paintLayers.set(key, paintLayers.size);
        const layer = paintLayers.get(key)!;
        let mat = paintMats.get(key);
        if (!mat) {
          mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(f.color), roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -3 - layer });
          paintMats.set(key, mat);
        }
        const m = flatArea(f.polygonXZ, 0.035 + Math.min(layer, 8) * 0.002, mat);
        g.add(m);
        break;
      }
      case 'track-decoration': {
        const color = new THREE.Color(f.colors[0] ?? '#ffffff');
        g.add(ribbon(f.pathXZ, f.widthM, 0.03, new THREE.MeshStandardMaterial({ color, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2 })));
        break;
      }
    }
  }
  g.add(trusses.build(steel(), 'truss'), masts.build(new THREE.MeshStandardMaterial({ color: 0xb8bcc0, roughness: 0.6, metalness: 0.4 }), 'masts'));
  g.add(lamps.build(lampMat, 'lamps'), frames.build(steel(), 'frames'));
  g.add(benchSeats.build(new THREE.MeshStandardMaterial({ color: 0xb3131f, roughness: 0.6 }), 'bench-seats'), benchPosts.build(new THREE.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.5 }), 'bench-posts'));
  mergeStatic(g);
  return {
    group: g,
    setNight(night: boolean) {
      lampMat.emissiveIntensity = night ? 2.2 : 0.15;
      screenMat.emissiveIntensity = night ? 1.25 : 0.55;
      adMat.emissiveIntensity = night ? 1.5 : 0.8;
      for (const m of ledMats) m.emissiveIntensity = night ? 1.7 : 0.9;
    },
  };
}

/**
 * Entorno OSM. Com relevo: malha de terreno com ruas/áreas pintadas numa textura (acompanham o relevo
 * sem z-fighting), prédios apoiados no ponto mais baixo do lote. Sem relevo: tudo no plano.
 */
export function buildContext(ctx: VenueContext, gates: readonly Gate[] = []): THREE.Group {
  const g = new THREE.Group();
  g.name = 'context';
  const fill: Record<string, string> = {
    residential: '#8f9186', park: '#7f9a68', wood: '#64805a', club: '#8ba377', parking: '#a3a29b', pitch: '#6f9a5e', pool: '#6fb3c8',
  };
  const roadColor: Record<string, string> = { major: '#5b5d60', minor: '#6a6c6f', service: '#7c7d7f', path: '#b5b0a5' };
  const ter = ctx.terrain;
  const H = (x: number, z: number) => (ter ? terrainHeight(ter, x, z) : 0);
  if (ter) {
    const W = (ter.nx - 1) * ter.stepM;
    const D = (ter.nz - 1) * ter.stepM;
    const [x0, z0] = ter.originXZ;
    // textura: 1 px ≈ 0,6 m
    const size = 2048;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const c = canvas.getContext('2d');
    if (c) {
      const px = (x: number) => ((x - x0) / W) * size;
      const pz = (z: number) => ((z - z0) / D) * size;
      c.fillStyle = '#8f9488';
      c.fillRect(0, 0, size, size);
      for (const a of ctx.areas) {
        if (a.kind === 'building') continue;
        c.fillStyle = fill[a.kind] ?? '#555555';
        c.beginPath();
        a.polygonXZ.forEach(([x, z], i) => (i ? c.lineTo(px(x), pz(z)) : c.moveTo(px(x), pz(z))));
        c.closePath();
        c.fill();
      }
      c.lineCap = 'round';
      c.lineJoin = 'round';
      for (const kind of ['path', 'service', 'minor', 'major'] as const) {
        for (const r of ctx.roads) {
          if (r.kind !== kind) continue;
          c.strokeStyle = roadColor[kind]!;
          c.lineWidth = (r.widthM / W) * size;
          c.beginPath();
          r.pathXZ.forEach(([x, z], i) => (i ? c.lineTo(px(x), pz(z)) : c.moveTo(px(x), pz(z))));
          c.stroke();
        }
      }
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = false;
    tex.anisotropy = 4;
    const pos = new Float32Array(ter.nx * ter.nz * 3);
    const uv = new Float32Array(ter.nx * ter.nz * 2);
    for (let iz = 0; iz < ter.nz; iz++) for (let ix = 0; ix < ter.nx; ix++) {
      const k = iz * ter.nx + ix;
      // levemente abaixo de y=0 para não disputar profundidade com gramado/pista/piso do estádio
      pos.set([x0 + ix * ter.stepM, ter.heightsDm[k]! / 10 - 0.08, z0 + iz * ter.stepM], k * 3);
      uv.set([ix / (ter.nx - 1), iz / (ter.nz - 1)], k * 2);
    }
    const idx: number[] = [];
    for (let iz = 0; iz < ter.nz - 1; iz++) for (let ix = 0; ix < ter.nx - 1; ix++) {
      const a = iz * ter.nx + ix, b = a + 1, cc = a + ter.nx, d = cc + 1;
      idx.push(a, cc, b, b, cc, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 1 }));
    mesh.receiveShadow = true;
    mesh.name = 'terrain';
    mesh.renderOrder = 1; // depois do estádio e dos prédios: os pixels que eles cobrem não são calculados duas vezes
    g.add(mesh);
  } else {
    const heights: Record<string, number> = { residential: 0.01, wood: 0.04, park: 0.05, club: 0.06, parking: 0.08, pitch: 0.1, pool: 0.12 };
    for (const a of ctx.areas) {
      if (a.kind === 'building') continue;
      g.add(flatArea(a.polygonXZ, heights[a.kind] ?? 0.02, new THREE.MeshStandardMaterial({ color: fill[a.kind] ?? '#555555', roughness: 1 })));
    }
    for (const r of ctx.roads) g.add(ribbon(r.pathXZ, r.widthM, r.kind === 'path' ? 0.16 : 0.14, new THREE.MeshStandardMaterial({ color: roadColor[r.kind]!, roughness: 0.95 })));
  }
  g.add(buildBuildings(ctx, H));
  if (ctx.trees?.length) g.add(buildTrees(ctx.trees, H));
  if (gates.some((x) => x.positionXZ)) g.add(buildGateMarkers(gates, H));
  return g;
}

/** Rótulos do entorno; quem decide quais aparecem é a LabelLayer. */
export function contextLabels(ctx: VenueContext, gates: readonly Gate[] = []): MapLabel[] {
  const H = (x: number, z: number) => (ctx.terrain ? terrainHeight(ctx.terrain, x, z) : 0);
  const out: MapLabel[] = gates.filter((g) => g.positionXZ).map((g) => {
    const [x, z] = g.positionXZ!;
    return { text: g.subGates?.length ? `${g.label} (${g.subGates.join(', ')})` : g.label, kind: 'gate', at: [x, H(x, z) + GATE_POST_M + 2, z] };
  });
  for (const l of ctx.labels) out.push({ text: l.text, kind: l.kind === 'road' ? 'road' : 'area', at: [l.atXZ[0], H(l.atXZ[0], l.atXZ[1]) + 6, l.atXZ[1]] });
  return out;
}

/** Portões com posição documentada: poste com placa azul. Sem posição, nada é desenhado no 3D. */
function buildGateMarkers(gates: readonly Gate[], H: (x: number, z: number) => number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'gates';
  const postGeo = new THREE.CylinderGeometry(0.12, 0.12, GATE_POST_M, 8);
  const signGeo = new THREE.BoxGeometry(1.6, 1.0, 0.1);
  const postMat = new THREE.MeshStandardMaterial({ color: '#d7dbe0', roughness: 0.6 });
  const signMat = new THREE.MeshStandardMaterial({ color: '#1f6fb2', roughness: 0.5, emissive: '#0d3558' });
  for (const gate of gates) {
    if (!gate.positionXZ) continue;
    const [x, z] = gate.positionXZ;
    const y = H(x, z);
    const post = new THREE.Mesh(postGeo, postMat);
    post.position.set(x, y + GATE_POST_M / 2, z);
    const sign = new THREE.Mesh(signGeo, signMat);
    sign.position.set(x, y + GATE_POST_M - 0.5, z);
    sign.lookAt(0, y + GATE_POST_M - 0.5, 0); // placa virada para o estádio
    post.name = sign.name = `gate:${gate.id}`;
    g.add(post, sign);
  }
  return mergeStatic(g);
}

/**
 * Todas as edificações numa malha só, com cor por vértice: paredes neutras, telhado na cor média medida no
 * LiDAR quando houver. A base acompanha o ponto mais baixo do terreno sob o contorno.
 */
function buildBuildings(ctx: VenueContext, H: (x: number, z: number) => number): THREE.Mesh {
  const wall = new THREE.Color('#d3cfc6');
  const defaultRoof = new THREE.Color('#bcb7ad');
  const parts: THREE.BufferGeometry[] = [];
  // do mais perto ao mais longe do campo: o mapa de sombras usa só os primeiros
  const near = ctx.areas.filter((a) => a.kind === 'building').map((a) => {
    const outline = simplifyRing(a.polygonXZ, 1.3);
    return { a, outline, distance: ringDistance(outline) };
  }).sort((p, q) => p.distance - q.distance);
  for (const { a, outline } of near) {
    const hs = outline.map(([x, z]) => H(x, z));
    const base = Math.min(...hs), top = Math.max(...hs);
    const ex = new THREE.ExtrudeGeometry(shapeFromXZ(outline), { depth: (a.heightM ?? 6) + (top - base), bevelEnabled: false });
    ex.rotateX(-Math.PI / 2);
    ex.translate(0, base - 0.1, 0);
    const geo = ex.toNonIndexed();
    ex.dispose();
    // cor medida, puxada para o neutro: o entorno é uma maquete e o estádio fica em primeiro plano
    const roof = a.roofColor ? new THREE.Color(a.roofColor).lerp(defaultRoof, 0.35) : defaultRoof;
    // grupo 0 = tampas (topo e base), grupo 1 = paredes
    const n = geo.getAttribute('position').count;
    const col = new Float32Array(n * 3);
    for (const gr of geo.groups) {
      const c = gr.materialIndex === 0 ? roof : wall;
      for (let i = gr.start; i < gr.start + gr.count; i++) col.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.clearGroups();
    parts.push(geo);
  }
  const merged = mergeNonIndexed(parts);
  parts.forEach((p) => p.dispose());
  const m = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }));
  m.name = 'buildings';
  m.castShadow = true;
  m.receiveShadow = true;
  const ends: number[] = [];
  for (const p of parts) ends.push((ends.at(-1) ?? 0) + p.getAttribute('position').count);
  merged.computeBoundingBox();
  const { min, max } = merged.boundingBox!;
  limitCasters(m, near.map((b) => b.distance), Math.max(Math.abs(min.y), Math.abs(max.y)), (n) => merged.setDrawRange(0, n ? ends[n - 1]! : 0));
  return m;
}

/**
 * Douglas–Peucker em anel fechado. Os contornos vêm de um raster de 1 m e têm degraus dessa ordem; tirá-los
 * só no desenho não perde informação medida (os prédios não entram em nenhuma métrica).
 */
export function simplifyRing(ring: readonly Vec2[], tolerance: number): Vec2[] {
  if (ring.length < 5) return [...ring];
  const far = ring.reduce((b, p, i) => (Math.hypot(p[0] - ring[0]![0], p[1] - ring[0]![1]) > Math.hypot(ring[b]![0] - ring[0]![0], ring[b]![1] - ring[0]![1]) ? i : b), 0);
  const dp = (pts: readonly Vec2[]): Vec2[] => {
    const a = pts[0]!, b = pts[pts.length - 1]!;
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    let worst = 0, at = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const d = Math.abs((b[0] - a[0]) * (pts[i]![1] - a[1]) - (b[1] - a[1]) * (pts[i]![0] - a[0])) / L;
      if (d > worst) { worst = d; at = i; }
    }
    return worst <= tolerance ? [a, b] : [...dp(pts.slice(0, at + 1)).slice(0, -1), ...dp(pts.slice(at))];
  };
  const out = [...dp(ring.slice(0, far + 1)).slice(0, -1), ...dp([...ring.slice(far), ring[0]!]).slice(0, -1)];
  return out.length >= 3 ? out : [...ring];
}

function mergeNonIndexed(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const total = parts.reduce((n, p) => n + p.getAttribute('position').count, 0);
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color'] as const) {
    const arr = new Float32Array(total * 3);
    let off = 0;
    for (const p of parts) {
      const at = p.getAttribute(name) as THREE.BufferAttribute;
      arr.set(at.array as Float32Array, off);
      off += at.count * 3;
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, 3));
  }
  out.computeBoundingSphere();
  return out;
}

/** Copa: esfera de raio 1 com lóbulos e base mais escura (sombra própria barata, por cor de vértice). */
function crownGeometry(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(1, 11, 7);
  const p = g.getAttribute('position');
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 0.93 + 0.07 * Math.sin(5 * x + 3 * y) * Math.cos(4 * z - 2 * y) + 0.04 * Math.sin(9 * z + 7 * x);
    p.setXYZ(i, x * k, y * k, z * k);
    const v = 0.52 + 0.48 * THREE.MathUtils.smoothstep(y, -0.9, 0.7);
    col.set([v, v, v], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** Árvores medidas no LiDAR: tronco e copa instanciados; copa com o raio e a cor medidos. */
function buildTrees(trees: NonNullable<VenueContext['trees']>, H: (x: number, z: number) => number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'trees';
  const crownGeo = crownGeometry();
  const trunkGeo = new THREE.CylinderGeometry(0.12, 0.18, 1, 6);
  trunkGeo.translate(0, 0.5, 0);
  const crowns = new THREE.InstancedMesh(crownGeo, new THREE.MeshStandardMaterial({ roughness: 1, vertexColors: true }), trees.length);
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 1 }), trees.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3();
  const c = new THREE.Color(), fallback = new THREE.Color('#5f8349');
  const rnd = mulberry32(11), yAxis = new THREE.Vector3(0, 1, 0);
  // da mais perto à mais longe do campo: o mapa de sombras usa só as primeiras
  const order = trees.map((t) => ({ t, turn: rnd() * Math.PI * 2, distance: Math.max(0, Math.hypot(...t.atXZ) - t.crownRadiusM) })).sort((a, b) => a.distance - b.distance);
  let maxAbsY = 0;
  order.forEach(({ t, turn }, i) => {
    const y0 = H(t.atXZ[0], t.atXZ[1]);
    const r = t.crownRadiusM;
    maxAbsY = Math.max(maxAbsY, Math.abs(y0), Math.abs(y0 + t.heightM));
    // copa: elipsoide com raio medido; altura vertical até o topo medido (mín. 1,2 m de tronco)
    const crownH = Math.max(1.2, Math.min(t.heightM - 1.2, r * 1.6)) / 2;
    pos.set(t.atXZ[0], y0 + t.heightM - crownH, t.atXZ[1]);
    q.setFromAxisAngle(yAxis, turn); // mesma copa girada: quebra a repetição
    m.compose(pos, q, sc.set(r, crownH, r));
    crowns.setMatrixAt(i, m);
    // cor medida (aérea, lavada), aproximada de um verde de folhagem
    if (t.color) c.set(t.color).lerp(fallback, 0.55); else c.copy(fallback);
    crowns.setColorAt(i, c);
    pos.set(t.atXZ[0], y0, t.atXZ[1]);
    m.compose(pos, q, sc.set(1, Math.max(0.5, t.heightM - 2 * crownH + 0.3), 1));
    trunks.setMatrixAt(i, m);
  });
  crowns.castShadow = true;
  crowns.receiveShadow = true;
  trunks.castShadow = true;
  for (const im of [crowns, trunks]) limitCasters(im, order.map((o) => o.distance), maxAbsY, (n) => { im.count = n; });
  g.add(trunks, crowns);
  return g;
}

/** Padrão ilustrativo do anel de LED (faixas nas cores do clube, sem marcas nem anúncios). */
function ledRibbonTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 16;
  const x = c.getContext('2d');
  if (x) {
    const grad = x.createLinearGradient(0, 0, 256, 0);
    grad.addColorStop(0, '#c8102e');
    grad.addColorStop(0.45, '#c8102e');
    grad.addColorStop(0.5, '#f2f2f2');
    grad.addColorStop(0.6, '#f2f2f2');
    grad.addColorStop(0.65, '#151515');
    grad.addColorStop(1, '#c8102e');
    x.fillStyle = grad;
    x.fillRect(0, 0, 256, 16);
    x.fillStyle = 'rgba(0,0,0,0.35)'; // grade de módulos
    for (let i = 0; i < 256; i += 8) x.fillRect(i, 0, 1, 16);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

/** Conteúdo ilustrativo dos telões: placar fictício, sem times, marcas ou anúncios reais. */
function videoBoardTexture(): THREE.CanvasTexture {
  const W = 1024, H = 390;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d');
  if (x) {
    const bg = x.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0d1b33');
    bg.addColorStop(1, '#050a14');
    x.fillStyle = bg;
    x.fillRect(0, 0, W, H);
    // faixas nas cores do clube (vermelho, branco, preto)
    for (const [i, col] of ['#c8102e', '#f2f2f2', '#151515'].entries()) {
      x.fillStyle = col;
      x.fillRect(0, H - 36 + i * 12, W, 12);
    }
    x.fillStyle = '#ffffff';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = '700 150px system-ui, sans-serif';
    x.fillText('0  ×  0', W / 2, 170);
    x.font = '600 46px system-ui, sans-serif';
    x.fillStyle = '#c9d6ea';
    x.fillText('CASA', 190, 170);
    x.fillText('VISITANTE', W - 190, 170);
    x.font = '600 38px system-ui, sans-serif';
    x.fillStyle = '#f2c14e';
    x.fillText('00:00  ·  conteúdo ilustrativo', W / 2, 290);
    x.fillStyle = 'rgba(0,0,0,0.25)'; // grade de módulos
    for (let i = 0; i < W; i += 8) x.fillRect(i, 0, 1, H);
    for (let j = 0; j < H; j += 8) x.fillRect(0, j, W, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  // a face +Z da caixa é vista espelhada pelo frame do campo (frame.ts): inverte u
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.x = -1;
  tex.offset.x = 1;
  return tex;
}

/** Placas de beira de campo: blocos genéricos com o nome do projeto, sem anunciantes reais. */
function adBoardTexture(): THREE.CanvasTexture {
  const W = 1024, H = 80;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const x = c.getContext('2d');
  if (x) {
    const blocks: [string, string, string][] = [
      ['#c8102e', '#ffffff', 'MORUMBI360'],
      ['#151515', '#f2f2f2', 'CONTEÚDO ILUSTRATIVO'],
      ['#f2f2f2', '#151515', 'MORUMBI360'],
      ['#151515', '#f2c14e', 'SEM ANUNCIANTES REAIS'],
    ];
    const bw = W / blocks.length;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = '800 40px system-ui, sans-serif';
    blocks.forEach(([bg, fg, label], i) => {
      x.fillStyle = bg;
      x.fillRect(i * bw, 0, bw, H);
      x.fillStyle = fg;
      x.fillText(label, i * bw + bw / 2, H / 2 + 2, bw - 16);
    });
    x.fillStyle = 'rgba(0,0,0,0.3)';
    for (let i = 0; i < W; i += 6) x.fillRect(i, 0, 1, H);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}
