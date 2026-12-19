import * as THREE from 'three';
import type { BowlModel, TriMesh } from '@m360/stadium-core';
import { evalCurve, outwardNormal, buildArcTable, tAtArc } from '@m360/stadium-core';

/** Concreto dos níveis: geometria idêntica à usada pela análise de oclusão (fonte única). */
export function buildTiers(mesh: TriMesh): THREE.Mesh {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(mesh.positions, 3));
  geo.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: 0xb9b5ad, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  m.name = 'tiers';
  return m;
}

/**
 * Fachada no partido de Vilanova Artigas, lido em fotos (Commons 2018/2022/2023):
 * parapeito de concreto no topo da envoltória, face inferior inclinada do anel superior em balanço com
 * vigas radiais aparentes, faixas horizontais do concourse com galeria escura e térreo envidraçado.
 * Envoltória: OSM. Alturas/recuos: ESTIMADOS (derivados do perfil H-PROF-1, sem planta pública).
 */
export function buildFacade(model: BowlModel, heightM: number, beamSpacingM = 9): THREE.Group {
  const g = new THREE.Group();
  g.name = 'facade';
  const outer = model.outer;
  const top = [...model.levels].sort((a, b) => b.order - a.order)[0]!;
  const pr = top.profile;
  const ref = model.curveFor(top.id);
  const backOff = pr.startOffsetM + pr.rows * pr.treadM;
  const slabAt = (off: number) => pr.startHeightM + Math.max(0, (off - pr.startOffsetM) / pr.treadM) * pr.riserM - 0.8;
  const recess = Math.min(16, Math.max(6, backOff - pr.startOffsetM - 6)); // concourse recuado sob o balanço
  const concOff = backOff - recess;
  const concTop = Math.max(4, slabAt(concOff) - 7.5);

  const band = (curveIsOuter: boolean, off: number, y0: number, y1: number, mat: THREE.Material, n = 256) => {
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const c = curveIsOuter ? outer : ref.curve;
      const p = evalCurve(c, t);
      const nn = outwardNormal(c, t);
      const k = curveIsOuter ? -off : off;
      const x = p[0] + nn[0] * k, z = p[1] + nn[1] * k;
      pos.push(x, y0, z, x, y1, z);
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

  // parapeito de concreto no topo (faixa do letreiro nas fotos; o letreiro/marca não é reproduzido)
  band(true, 0, heightM - 2.6, heightM, conc);
  // face inferior do balanço: a laje dos degraus (malha de oclusão) já existe; aqui só as vigas radiais
  const arc = buildArcTable(ref.curve);
  const count = Math.round(arc.length / beamSpacingM);
  const beamGeo = new THREE.BoxGeometry(0.7, 1.6, 1);
  const beams = new THREE.InstancedMesh(beamGeo, concDark, count * 2);
  const m4 = new THREE.Matrix4();
  let k = 0;
  for (let i = 0; i < count; i++) {
    const t = tAtArc(arc, (i / count) * arc.length);
    const p = evalCurve(ref.curve, t);
    const n = outwardNormal(ref.curve, t);
    const at = (off: number, y: number) => new THREE.Vector3(p[0] + n[0] * off, y, p[1] + n[1] * off);
    // viga inclinada sob a laje, do fundo do anel até o concourse
    const a = at(backOff, slabAt(backOff) - 0.8);
    const b = at(concOff, slabAt(concOff) - 0.8);
    // pilar inclinado (mão-francesa) do concourse ao topo da viga
    const c = at(concOff - 2, concTop);
    for (const [u, v] of [[a, b], [b, c]] as const) {
      const len = u.distanceTo(v);
      m4.lookAt(u, v, new THREE.Vector3(0, 1, 0));
      m4.scale(new THREE.Vector3(1, 1, len));
      m4.setPosition(u.clone().add(v).multiplyScalar(0.5));
      beams.setMatrixAt(k++, m4);
    }
  }
  beams.count = k;
  beams.castShadow = true;
  g.add(beams);
  // concourse: faixa superior, galeria escura recuada, faixa inferior e térreo envidraçado
  band(false, concOff, concTop - 2.4, concTop, conc);
  band(false, concOff - 1.5, concTop - 5.2, concTop - 2.4, gallery);
  band(false, concOff, concTop - 6.6, concTop - 5.2, conc);
  band(false, concOff - 0.8, 0, concTop - 6.6, glass);
  // fechamento lateral entre concourse e envoltória no nível do chão (embasamento)
  band(true, 0, 0, 1.2, concDark);
  return g;
}

/** Plataforma/piso do entorno até a envoltória (sem dados de terreno: plano horizontal). */
export function buildGround(model: BowlModel): THREE.Group {
  const g = new THREE.Group();
  const inside = new THREE.Shape(model.outerPolygon.map(([x, z]) => new THREE.Vector2(x, -z)));
  const floor = new THREE.Mesh(new THREE.ShapeGeometry(inside, 4), new THREE.MeshStandardMaterial({ color: 0x5f5f5b, roughness: 1 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.02;
  floor.receiveShadow = true;
  g.add(floor);
  const outside = new THREE.Mesh(new THREE.CircleGeometry(900, 64), new THREE.MeshStandardMaterial({ color: 0x3d4a3a, roughness: 1 }));
  outside.rotation.x = -Math.PI / 2;
  outside.position.y = -0.1;
  outside.receiveShadow = true;
  outside.name = 'ground-outside';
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
