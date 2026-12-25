import * as THREE from 'three';
import type { BowlModel, TriMesh } from '@m360/stadium-core';
import { OCC_TAG, distanceToCurve, evalCurve, outwardNormal, buildArcTable, tAtArc } from '@m360/stadium-core';
import { mergeStatic } from './merge.ts';

/**
 * Concreto dos níveis: a mesma malha da análise de oclusão, menos a parede que fecha o balanço por fora
 * (tag `facade`). Ela só existe no cálculo; no estádio real se veem as vigas (ver buildFacade).
 */
export function buildTiers(mesh: TriMesh): THREE.Mesh {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3));
  const visible: number[] = [];
  mesh.triTags.forEach((tag, i) => { if (tag !== OCC_TAG.facade) visible.push(mesh.indices[i * 3]!, mesh.indices[i * 3 + 1]!, mesh.indices[i * 3 + 2]!); });
  geo.setIndex(visible);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: 0xbdb8af, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  m.name = 'tiers';
  m.renderOrder = 0.5; // depois das cadeiras e da torcida, que o cobrem quase todo
  return m;
}

/** Recuo e alturas do concourse: lidos nas proporções da foto de 2023, sem planta pública (ESTIMATED). */
const CONCOURSE = { recessBehindRimM: 17, topM: 15, baseM: 3 } as const;

/** Afastamento (m) da face do concourse em relação à borda interna do anel superior. */
export function concourseOffset(model: BowlModel): number {
  const pr = [...model.levels].sort((a, b) => b.order - a.order)[0]!.profile;
  const rim = pr.startOffsetM + pr.rows * pr.treadM + (model.pack.bowl.rimWalkway?.widthM ?? 0);
  // nunca invade o fundo dos níveis de baixo
  const lower = Math.max(0, ...model.levels.filter((l) => l.profile !== pr).map((l) => l.profile.startOffsetM + l.profile.rows * l.profile.treadM));
  return Math.max(rim - CONCOURSE.recessBehindRimM, lower + 1.2);
}

/**
 * Fachada no partido de Vilanova Artigas, lido em fotos (Commons 2018/2022/2023):
 * parapeito de concreto no topo, face inferior inclinada do anel superior em balanço com vigas radiais aparentes
 * e, recuados, os anéis do concourse: laje, galeria escura, laje, faixa de janelas e embasamento.
 * Parapeito e passeio: LiDAR. Recuo e alturas do concourse: ESTIMADOS.
 */
export function buildFacade(model: BowlModel, heightM: number, beamSpacingM = 6): THREE.Group {
  const g = new THREE.Group();
  g.name = 'facade';
  const top = [...model.levels].sort((a, b) => b.order - a.order)[0]!;
  const pr = top.profile;
  const ref = model.curveFor(top.id);
  const rimOff = pr.startOffsetM + pr.rows * pr.treadM + (model.pack.bowl.rimWalkway?.widthM ?? 0);
  const topY = pr.startHeightM + (pr.rows - 1) * pr.riserM;
  const concOff = concourseOffset(model);
  const concTop = Math.min(CONCOURSE.topM, topY - 6);

  const band = (off: number, y0: number, y1: number, mat: THREE.Material, off1 = off, n = 256) => {
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const p = evalCurve(ref.curve, t);
      const nn = outwardNormal(ref.curve, t);
      pos.push(p[0] + nn[0] * off, y0, p[1] + nn[1] * off, p[0] + nn[0] * off1, y1, p[1] + nn[1] * off1);
      const j = (i + 1) % n;
      idx.push(i * 2, j * 2, i * 2 + 1, j * 2, j * 2 + 1, i * 2 + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
  };
  const conc = new THREE.MeshStandardMaterial({ color: 0xcdc7bc, roughness: 0.92, side: THREE.DoubleSide });
  const concDark = new THREE.MeshStandardMaterial({ color: 0x8d887f, roughness: 0.95, side: THREE.DoubleSide });
  const gallery = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.9, side: THREE.DoubleSide });
  const glass = new THREE.MeshStandardMaterial({ color: 0x3a4652, roughness: 0.2, metalness: 0.5, side: THREE.DoubleSide });

  // parapeito: do fundo do passeio ao topo medido (as marcas da fachada não são reproduzidas)
  band(rimOff, topY - 1.6, heightM, conc);
  // vigas radiais aparentes sob o balanço, do parapeito ao topo do concourse
  const arc = buildArcTable(ref.curve);
  const count = Math.round(arc.length / beamSpacingM);
  const beams = new THREE.InstancedMesh(new THREE.BoxGeometry(0.55, 1.5, 1), conc, count);
  const m4 = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < count; i++) {
    const t = tAtArc(arc, (i / count) * arc.length);
    const p = evalCurve(ref.curve, t);
    const n = outwardNormal(ref.curve, t);
    const at = (off: number, y: number) => new THREE.Vector3(p[0] + n[0] * off, y, p[1] + n[1] * off);
    const a = at(rimOff - 0.6, topY - 1.4), b = at(concOff - 0.5, concTop - 0.3);
    m4.lookAt(a, b, up);
    m4.scale(new THREE.Vector3(1, 1, a.distanceTo(b)));
    m4.setPosition(a.clone().add(b).multiplyScalar(0.5));
    beams.setMatrixAt(i, m4);
  }
  beams.castShadow = true;
  beams.receiveShadow = true;
  g.add(beams);
  // concourse, de cima para baixo
  band(concOff, concTop - 3, concTop, conc);
  band(concOff - 2.5, concTop, concTop, conc, concOff); // piso do anel
  band(concOff - 1.8, concTop - 5.2, concTop - 3, gallery);
  band(concOff + 0.6, concTop - 8, concTop - 5.2, conc);
  band(concOff - 1.8, concTop - 5.2, concTop - 5.2, concDark, concOff + 0.6);
  band(concOff - 0.4, CONCOURSE.baseM, concTop - 8, glass);
  band(concOff + 0.3, -5, CONCOURSE.baseM, concDark);
  return mergeStatic(g);
}

/**
 * Piso do entorno que entra por baixo do balanço até o concourse, na altura do terreno junto ao estádio.
 * Sem ele, com a face inferior aberta, o terreno acabaria num degrau na projeção do parapeito.
 */
export function buildApron(model: BowlModel, H: (x: number, z: number) => number): THREE.Mesh {
  const ref = model.curveFor([...model.levels].sort((a, b) => b.order - a.order)[0]!.id).curve;
  const inOff = concourseOffset(model) + 0.3;
  const pos: number[] = [], idx: number[] = [], n = 256;
  for (let i = 0; i < n; i++) {
    const p = evalCurve(ref, i / n), nn = outwardNormal(ref, i / n);
    // o ponto da envoltória nesta direção, um pouco para fora, onde o terreno já está na cota medida
    const { distance } = distanceToCurve(model.outer, [p[0] + nn[0] * inOff, p[1] + nn[1] * inOff], 256);
    const outOff = inOff + Math.abs(distance) + 4;
    const at = (o: number): [number, number] => [p[0] + nn[0] * o, p[1] + nn[1] * o];
    const [ox, oz] = at(outOff), [ix, iz] = at(inOff);
    const y = H(ox, oz) - 0.05;
    pos.push(ix, y, iz, ox, y, oz);
    const j = (i + 1) % n;
    idx.push(i * 2, j * 2, i * 2 + 1, j * 2, j * 2 + 1, i * 2 + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x9a978f, roughness: 1, side: THREE.DoubleSide }));
  m.receiveShadow = true;
  m.name = 'apron';
  return m;
}

/** Plataforma/piso do entorno até a envoltória (sem dados de terreno: plano horizontal). */
export function buildGround(model: BowlModel): THREE.Group {
  const g = new THREE.Group();
  const inside = new THREE.Shape(model.outerPolygon.map(([x, z]) => new THREE.Vector2(x, -z)));
  const floor = new THREE.Mesh(new THREE.ShapeGeometry(inside, 4), new THREE.MeshStandardMaterial({ color: 0x85837c, roughness: 1 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.02;
  floor.receiveShadow = true;
  g.add(floor);
  const outside = new THREE.Mesh(new THREE.CircleGeometry(2600, 64), new THREE.MeshStandardMaterial({ color: 0x6f7568, roughness: 1 }));
  outside.rotation.x = -Math.PI / 2;
  outside.position.y = -0.1;
  outside.receiveShadow = true;
  outside.name = 'ground-outside';
  outside.renderOrder = 1.5; // depois do terreno, que o cobre quase todo
  g.add(outside);
  return g;
}

/** Destaque de setor como faixa sobre a borda frontal (para hover/seleção no 3D). */
export function sectorOutline(model: BowlModel, levelId: string, tRange: [number, number], color: number): THREE.Line {
  const level = model.levelById(levelId)!;
  const ref = model.curveFor(levelId).curve;
  const pts: THREE.Vector3[] = [];
  const pr = level.profile;
  const backOff = pr.startOffsetM + pr.rows * pr.treadM;
  const topY = pr.startHeightM + (pr.rows - 1) * pr.riserM;
  const steps = 64;
  const at = (t: number, off: number, y: number) => {
    const p = evalCurve(ref, t);
    const n = outwardNormal(ref, t);
    return new THREE.Vector3(p[0] + n[0] * off, y + 0.15, p[1] + n[1] * off);
  };
  for (let i = 0; i <= steps; i++) pts.push(at(tRange[0] + ((tRange[1] - tRange[0]) * i) / steps, pr.startOffsetM, pr.startHeightM + pr.frontWallM));
  for (let i = steps; i >= 0; i--) pts.push(at(tRange[0] + ((tRange[1] - tRange[0]) * i) / steps, backOff, topY));
  pts.push(pts[0]!.clone());
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true }));
  line.renderOrder = 10;
  return line;
}
