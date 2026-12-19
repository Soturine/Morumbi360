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
 * Fachada estilizada: anel externo com pilares (pórticos) e vigas de anel.
 * A envoltória vem do OSM; o número/espaçamento de pilares e a forma são ESTIMADOS (sem planta pública).
 */
export function buildFacade(model: BowlModel, heightM: number, pillarSpacingM = 9): THREE.Group {
  const g = new THREE.Group();
  g.name = 'facade';
  const outer = model.outer;
  const arc = buildArcTable(outer);
  const count = Math.round(arc.length / pillarSpacingM);
  const mat = new THREE.MeshStandardMaterial({ color: 0xc7c2b8, roughness: 0.9 });
  const pillarGeo = new THREE.BoxGeometry(1.1, 1, 2.6);
  pillarGeo.translate(0, 0.5, 0);
  const pillars = new THREE.InstancedMesh(pillarGeo, mat, count);
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const t = tAtArc(arc, (i / count) * arc.length);
    const pt = evalCurve(outer, t);
    const n = outwardNormal(outer, t);
    // inclinação leve para dentro no topo (pórtico); valor estimado
    const yaw = Math.atan2(n[0], n[1]);
    q.setFromEuler(new THREE.Euler(-0.08, yaw, 0, 'YXZ'));
    p.set(pt[0] - n[0] * 1.3, 0, pt[1] - n[1] * 1.3);
    s.set(1, heightM, 1);
    m4.compose(p, q, s);
    pillars.setMatrixAt(i, m4);
  }
  pillars.castShadow = true;
  pillars.receiveShadow = true;
  g.add(pillars);
  // vigas de anel (faixas horizontais) e parapeito superior
  const ring = (y: number, h: number, inset: number, color: number) => {
    const n = 256;
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const pt = evalCurve(outer, t);
      const nn = outwardNormal(outer, t);
      const x = pt[0] - nn[0] * inset, z = pt[1] - nn[1] * inset;
      pos.push(x, y, z, x, y + h, z);
      const j = (i + 1) % n;
      idx.push(i * 2, j * 2, i * 2 + 1, j * 2, j * 2 + 1, i * 2 + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide }));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
  };
  ring(heightM - 1.6, 1.6, 0.4, 0xd2cdc3);
  for (const lvl of model.levels) {
    if (lvl.profile.startHeightM > 3) ring(lvl.profile.startHeightM - 1.2, 0.9, 0.6, 0xb5b0a6);
  }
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
