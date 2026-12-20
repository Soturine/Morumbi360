import * as THREE from 'three';
import type { BowlModel, Gate, VenueContext, VenueFeature, VenuePack, Vec2 } from '@m360/stadium-core';
import { arcAt, buildArcTable, evalCurve, outwardNormal, tAtArc, tAtPolarAngle, terrainHeight } from '@m360/stadium-core';

const GATE_POST_M = 5;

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

/**
 * Desenho próprio e simplificado do escudo (ADR-021): faixa preta com "SPFC" e triângulos vermelho/preto.
 * Feito em canvas a partir de formas geométricas; não é cópia de arquivo oficial.
 */
function emblemTexture(): THREE.CanvasTexture {
  const W = 512, Hh = 360;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = Hh;
  const x = c.getContext('2d');
  if (x) {
    // coordenadas: (0,0) no topo; a forma ocupa a tela inteira
    const shoulder = Hh * 0.22;
    const clip = () => { x.beginPath(); x.moveTo(0, 0); x.lineTo(W, 0); x.lineTo(W, shoulder); x.lineTo(W / 2, Hh); x.lineTo(0, shoulder); x.closePath(); };
    x.fillStyle = '#ffffff';
    clip(); x.fill();
    x.save(); clip(); x.clip();
    const m = W * 0.05;
    const band = Hh * 0.2;
    x.fillStyle = '#111111';
    x.fillRect(m, m * 0.8, W - 2 * m, band);
    x.fillStyle = '#ffffff';
    x.font = `900 ${Math.round(band * 0.82)}px Arial Black, Arial, sans-serif`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText('SPFC', W / 2, m * 0.8 + band / 2 + 2, W - 4 * m);
    const top = m * 0.8 + band + m * 0.6;
    const gap = W * 0.035;
    // triângulos (vermelho à esquerda, preto à direita) apontando para a ponta inferior
    x.fillStyle = '#c8102e';
    x.beginPath(); x.moveTo(m * 1.2, top); x.lineTo(W / 2 - gap, top); x.lineTo(W / 2 - gap, Hh - m * 2.6); x.closePath(); x.fill();
    x.fillStyle = '#111111';
    x.beginPath(); x.moveTo(W - m * 1.2, top); x.lineTo(W / 2 + gap, top); x.lineTo(W / 2 + gap, Hh - m * 2.6); x.closePath(); x.fill();
    x.restore();
    x.strokeStyle = '#111111';
    x.lineWidth = 6;
    clip(); x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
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
  const adMat = new THREE.MeshStandardMaterial({ color: 0x0b0d10, emissive: 0xffffff, emissiveMap: adBoardTexture(), emissiveIntensity: 0.8, roughness: 0.5, side: THREE.DoubleSide });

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
        // vala rebaixada (foto: bancos afundados junto à pista)
        const pit = new THREE.Mesh(new THREE.BoxGeometry(f.depthM, 0.1, f.lengthM), new THREE.MeshStandardMaterial({ color: 0x55585e, roughness: 0.9 }));
        pit.position.set(x, 0.02, z);
        grp.add(pit);
        // cobertura curva de vidro com nervuras vermelhas
        const canopy = new THREE.Mesh(
          // meio-tubo com eixo ao longo de Z: θ ∈ [π/2, 3π/2] após rotação em X fica acima do piso
          new THREE.CylinderGeometry(f.depthM / 2, f.depthM / 2, f.lengthM, 24, 1, true, Math.PI / 2, Math.PI),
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
          const arc = new THREE.Mesh(new THREE.TorusGeometry(f.depthM / 2, 0.05, 6, 16, Math.PI), ribMat);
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
        grp.add(body);
        if (f.artwork !== 'none') {
          // face superior com desenho próprio (ADR-021): UV normalizado pela caixa do escudo
          const top = new THREE.ShapeGeometry(shield);
          const uvA = top.getAttribute('uv') as THREE.BufferAttribute;
          const posA = top.getAttribute('position') as THREE.BufferAttribute;
          for (let i = 0; i < posA.count; i++) uvA.setXY(i, 1 - (posA.getX(i) + w / 2) / w, (posA.getY(i) + d / 2) / d); // u invertido: o grupo do campo é espelhado em Z (frame.ts)
          const face = new THREE.Mesh(top, new THREE.MeshStandardMaterial({ map: emblemTexture(), roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }));
          face.position.z = 0.41;
          grp.add(face);
        }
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
        m.name = f.id;
        g.add(m);
        break;
      }
      case 'track-decoration': {
        const color = new THREE.Color(f.colors[0] ?? '#ffffff');
        const m = ribbon(f.pathXZ, f.widthM, 0.03, new THREE.MeshStandardMaterial({ color, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2 }));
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
    residential: '#4d5649', park: '#55803f', wood: '#355f33', club: '#5f8552', parking: '#77766f', pitch: '#3f8a46', pool: '#3aa6d8',
  };
  const roadColor: Record<string, string> = { major: '#3a3c40', minor: '#494a4e', service: '#58595d', path: '#9a9488' };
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
      c.fillStyle = '#56624f';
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
  for (const l of ctx.labels) g.add(textSprite(l.text, l.atXZ, H(l.atXZ[0], l.atXZ[1]) + (l.kind === 'road' ? 10 : 18)));
  if (gates.some((x) => x.positionXZ)) g.add(buildGateMarkers(gates, H));
  return g;
}

/** Portões com posição documentada: poste com placa azul e rótulo. Sem posição, nada é desenhado no 3D. */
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
    const sub = gate.subGates?.length ? ` (${gate.subGates.join(', ')})` : '';
    g.add(textSprite(`${gate.label}${sub}`, [x, z], y + GATE_POST_M + 4, 0.5));
  }
  return g;
}

/**
 * Todas as edificações numa malha só, com cor por vértice: paredes neutras, telhado na cor média medida no
 * LiDAR quando houver. A base acompanha o ponto mais baixo do terreno sob o contorno.
 */
function buildBuildings(ctx: VenueContext, H: (x: number, z: number) => number): THREE.Mesh {
  const wall = new THREE.Color('#c9c2b5');
  const defaultRoof = new THREE.Color('#a9a297');
  const parts: THREE.BufferGeometry[] = [];
  for (const a of ctx.areas) {
    if (a.kind !== 'building') continue;
    const hs = a.polygonXZ.map(([x, z]) => H(x, z));
    const base = Math.min(...hs), top = Math.max(...hs);
    const ex = new THREE.ExtrudeGeometry(shapeFromXZ(a.polygonXZ), { depth: (a.heightM ?? 6) + (top - base), bevelEnabled: false });
    ex.rotateX(-Math.PI / 2);
    ex.translate(0, base - 0.1, 0);
    const geo = ex.toNonIndexed();
    ex.dispose();
    // cor medida (aérea, lavada): devolve um pouco de saturação (telhas cerâmicas saem acinzentadas)
    const roof = a.roofColor ? new THREE.Color(a.roofColor).offsetHSL(0, 0.12, -0.03) : defaultRoof;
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
  return m;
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

/** Árvores medidas no LiDAR: tronco e copa instanciados; copa com o raio e a cor medidos. */
function buildTrees(trees: NonNullable<VenueContext['trees']>, H: (x: number, z: number) => number): THREE.Group {
  const g = new THREE.Group();
  g.name = 'trees';
  const crownGeo = new THREE.IcosahedronGeometry(1, 1);
  const trunkGeo = new THREE.CylinderGeometry(0.12, 0.18, 1, 6);
  trunkGeo.translate(0, 0.5, 0);
  const crowns = new THREE.InstancedMesh(crownGeo, new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), trees.length);
  const trunks = new THREE.InstancedMesh(trunkGeo, new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 1 }), trees.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), sc = new THREE.Vector3();
  const c = new THREE.Color(), fallback = new THREE.Color('#3f6b35');
  trees.forEach((t, i) => {
    const y0 = H(t.atXZ[0], t.atXZ[1]);
    const r = t.crownRadiusM;
    // copa: elipsoide com raio medido; altura vertical até o topo medido (mín. 1,2 m de tronco)
    const crownH = Math.max(1.2, Math.min(t.heightM - 1.2, r * 1.6)) / 2;
    pos.set(t.atXZ[0], y0 + t.heightM - crownH, t.atXZ[1]);
    m.compose(pos, q, sc.set(r, crownH, r));
    crowns.setMatrixAt(i, m);
    // cor medida (aérea, lavada): escurece e satura um pouco para não parecer cinza
    if (t.color) c.set(t.color).offsetHSL(0, 0.15, -0.08); else c.copy(fallback);
    crowns.setColorAt(i, c);
    pos.set(t.atXZ[0], y0, t.atXZ[1]);
    m.compose(pos, q, sc.set(1, Math.max(0.5, t.heightM - 2 * crownH + 0.3), 1));
    trunks.setMatrixAt(i, m);
  });
  crowns.castShadow = true;
  crowns.receiveShadow = true;
  trunks.castShadow = true;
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

function textSprite(text: string, [x, z]: Vec2, y: number, scale = 1): THREE.Sprite {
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
  s.scale.set(96 * scale, 12 * scale, 1);
  s.position.set(x, y, z);
  s.name = `label:${text}`;
  return s;
}
