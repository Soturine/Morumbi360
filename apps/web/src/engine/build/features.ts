import * as THREE from 'three';
import type { BowlModel, VenueContext, VenueFeature, VenuePack, Vec2 } from '@m360/stadium-core';
import { evalCurve, outwardNormal, tAtPolarAngle } from '@m360/stadium-core';

/**
 * Elementos complementares do estádio (telões, refletores, bancos, camarotes, faixas) e entorno (OSM).
 * Toda posição vem do venue pack/contexto; nada aqui inventa coordenadas — só dá forma visual a elas.
 * Nenhum destes objetos participa da análise de oclusão (declarado no contrato: occludes=false).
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

export function buildFeatures(pack: VenuePack, model: BowlModel): FeatureGroup {
  const g = new THREE.Group();
  g.name = 'features';
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xf4f6ff, emissive: 0xffffff, emissiveIntensity: 0.15, roughness: 0.3 });
  const screenMat = new THREE.MeshStandardMaterial({ color: 0x14171c, emissive: 0x1d2a3a, emissiveIntensity: 0.4, roughness: 0.35, metalness: 0.2 });

  // gramado entre o campo e a pista (antes era piso cinza)
  if (pack.bowl.track) {
    const ti = pack.bowl.track.inner;
    const poly: Vec2[] = [];
    for (let i = 0; i < 160; i++) poly.push(evalCurve(ti, i / 160));
    g.add(flatArea(poly, 0.005, new THREE.MeshStandardMaterial({ color: 0x2f7a33, roughness: 1 })));
  }

  const trusses = new BeamBatch(0.35, 0.35);
  const masts = new BeamBatch(1.1, 1.1);
  const lamps = new BeamBatch(1.2, 0.7);
  const frames = new BeamBatch(0.3, 0.3);
  const benchSeats = new BeamBatch(0.5, 0.5);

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
        // vala rebaixada (foto: bancos afundados junto à pista)
        const pit = new THREE.Mesh(new THREE.BoxGeometry(f.depthM, 0.1, f.lengthM), new THREE.MeshStandardMaterial({ color: 0x55585e, roughness: 0.9 }));
        pit.position.set(x, 0.02, z);
        grp.add(pit);
        // cobertura curva de vidro com nervuras vermelhas
        const canopy = new THREE.Mesh(
          // meio-tubo com eixo ao longo de Z: θ ∈ [π/2, 3π/2] após rotação em X fica acima do piso
          new THREE.CylinderGeometry(1.5, 1.5, f.lengthM, 24, 1, true, Math.PI / 2, Math.PI),
          new THREE.MeshPhysicalMaterial({ color: 0xbfd4e6, transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0, side: THREE.DoubleSide, depthWrite: false }),
        );
        canopy.rotation.x = Math.PI / 2;
        canopy.position.set(x, 0.2, z);
        grp.add(canopy);
        const ribMat = new THREE.MeshStandardMaterial({ color: 0xc8102e, roughness: 0.5 });
        const ribs = Math.max(2, Math.round(f.lengthM / 2));
        for (let k = 0; k <= ribs; k++) {
          const zz = z - f.lengthM / 2 + (k * f.lengthM) / ribs;
          // toro no plano XY (arco de 0 a π passa por +Y): já perpendicular ao eixo Z do banco
          const arc = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.05, 6, 16, Math.PI), ribMat);
          arc.position.set(x, 0.2, zz);
          grp.add(arc);
        }
        const n = f.seats ?? Math.round(f.lengthM / 0.55);
        for (let k = 0; k < n; k++) {
          const zz = z - f.lengthM / 2 + 0.3 + (k * (f.lengthM - 0.6)) / Math.max(1, n - 1);
          benchSeats.add(v3(x + sx * 0.5, 0.25, zz), v3(x + sx * 0.5, 0.75, zz), 0.5, 0.5);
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
      case 'emblem-placeholder': {
        // volume neutro em forma de escudo genérico; a arte do clube NÃO é reproduzida (artworkLicensed=false)
        const w = f.widthM, d = f.depthM;
        const s = new THREE.Shape();
        s.moveTo(-w / 2, d / 2);
        s.lineTo(w / 2, d / 2);
        s.lineTo(w / 2, 0);
        s.quadraticCurveTo(w / 2, -d / 2, 0, -d / 2);
        s.quadraticCurveTo(-w / 2, -d / 2, -w / 2, 0);
        s.closePath();
        const geo = new THREE.ExtrudeGeometry(s, { depth: 0.35, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.05, bevelSegments: 1 });
        const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xe9e9e6, roughness: 0.7 }));
        m.rotation.x = -Math.PI / 2;
        m.rotation.z = (f.rotationDeg * Math.PI) / 180;
        m.position.set(f.centerXZ[0], 0.02, f.centerXZ[1]);
        m.castShadow = true;
        m.name = f.id;
        m.userData = { note: 'Arte do escudo não reproduzida (marca registrada; sem autorização registrada).' };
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
      case 'track-decoration': {
        const color = new THREE.Color(f.colors[0] ?? '#ffffff');
        const isWave = f.id.startsWith('ondas-');
        const m = ribbon(f.pathXZ, f.widthM, isWave ? 0.04 : 0.03, new THREE.MeshStandardMaterial({ color, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: isWave ? -3 : -2 }));
        m.name = f.id;
        g.add(m);
        break;
      }
    }
  }
  g.add(trusses.build(steel(), 'truss'), masts.build(new THREE.MeshStandardMaterial({ color: 0xb8bcc0, roughness: 0.6, metalness: 0.4 }), 'masts'));
  g.add(lamps.build(lampMat, 'lamps'), frames.build(steel(), 'frames'));
  g.add(benchSeats.build(new THREE.MeshStandardMaterial({ color: 0xb3131f, roughness: 0.6 }), 'bench-seats'));
  return {
    group: g,
    setNight(night: boolean) {
      lampMat.emissiveIntensity = night ? 2.2 : 0.15;
      screenMat.emissiveIntensity = night ? 0.9 : 0.4;
    },
  };
}

/** Entorno OSM: ruas, clube, piscinas, estacionamentos, praças e prédios (volumes simples). */
export function buildContext(ctx: VenueContext): THREE.Group {
  const g = new THREE.Group();
  g.name = 'context';
  const colors: Record<string, number> = {
    residential: 0x4a5246, park: 0x4f7a43, wood: 0x355f33, club: 0x5d7f52, parking: 0x6d6d6a, pitch: 0x3f8a46, pool: 0x3aa6d8, building: 0xb9b2a6,
  };
  const heights: Record<string, number> = { residential: 0.01, wood: 0.04, park: 0.05, club: 0.06, parking: 0.08, pitch: 0.1, pool: 0.12 };
  const buildingMat = new THREE.MeshStandardMaterial({ color: 0xb9b2a6, roughness: 0.9 });
  for (const a of ctx.areas) {
    if (a.kind === 'building') {
      const geo = new THREE.ExtrudeGeometry(shapeFromXZ(a.polygonXZ), { depth: a.heightM ?? 6, bevelEnabled: false });
      const m = new THREE.Mesh(geo, buildingMat);
      m.rotation.x = -Math.PI / 2;
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
    } else {
      const mat = new THREE.MeshStandardMaterial({ color: colors[a.kind] ?? 0x555555, roughness: a.kind === 'pool' ? 0.15 : 1, metalness: a.kind === 'pool' ? 0.2 : 0 });
      g.add(flatArea(a.polygonXZ, heights[a.kind] ?? 0.02, mat));
    }
  }
  const roadMat: Record<string, THREE.Material> = {
    major: new THREE.MeshStandardMaterial({ color: 0x3b3d40, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1 }),
    minor: new THREE.MeshStandardMaterial({ color: 0x48494c, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1 }),
    service: new THREE.MeshStandardMaterial({ color: 0x55565a, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1 }),
    path: new THREE.MeshStandardMaterial({ color: 0x8c877e, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1 }),
  };
  for (const r of ctx.roads) g.add(ribbon(r.pathXZ, r.widthM, r.kind === 'path' ? 0.16 : 0.14, roadMat[r.kind]!));
  // rótulos (sprites em canvas) só para ruas/áreas nomeadas
  for (const l of ctx.labels) g.add(textSprite(l.text, l.atXZ, l.kind === 'road' ? 10 : 18));
  return g;
}

function textSprite(text: string, [x, z]: Vec2, y: number): THREE.Sprite {
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  const fs = 28;
  c.width = 512;
  c.height = 64;
  if (ctx) {
    ctx.font = `600 ${fs}px system-ui, sans-serif`;
    const w = Math.min(500, ctx.measureText(text).width + 24);
    ctx.fillStyle = 'rgba(15,16,20,0.72)';
    ctx.fillRect((512 - w) / 2, 10, w, 44);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 33, 490);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true }));
  s.scale.set(96, 12, 1);
  s.position.set(x, y, z);
  s.name = `label:${text}`;
  return s;
}
