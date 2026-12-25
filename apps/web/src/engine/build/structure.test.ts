import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildBowlModel, buildTierMesh, type VenuePack } from '@m360/stadium-core';
import { buildApron, buildFacade, buildTiers, concourseOffset } from './structure.ts';

const pack = JSON.parse(readFileSync(new URL('../../../../../venues/morumbi/venue.json', import.meta.url), 'utf8')) as VenuePack;
const model = buildBowlModel(pack);

const finite = (o: THREE.Object3D) => o.traverse((m) => {
  if (m instanceof THREE.Mesh) {
    for (const v of m.geometry.getAttribute('position').array) if (!Number.isFinite(v)) throw new Error(`posição inválida em ${m.name}`);
  }
});

describe('fachada e arquibancadas desenhadas', () => {
  it('a parede de fechamento do cálculo não é desenhada: esconderia as vigas do balanço', () => {
    const mesh = buildTierMesh(model);
    const drawn = buildTiers(mesh).geometry.index!.count;
    expect(drawn).toBeLessThan(mesh.indices.length);
    expect(drawn).toBeGreaterThan(mesh.indices.length * 0.9);
  });
  it('o concourse fica atrás dos níveis de baixo e dentro do parapeito; tudo tem posição válida', () => {
    const top = model.levels.find((l) => l.id === 'superior')!.profile;
    const off = concourseOffset(model);
    for (const l of model.levels) if (l.id !== 'superior') expect(off).toBeGreaterThan(l.profile.startOffsetM + l.profile.rows * l.profile.treadM);
    expect(off).toBeLessThan(top.startOffsetM + top.rows * top.treadM);
    finite(buildFacade(model, pack.bowl.facadeHeightM.value));
    finite(buildApron(model, () => 2));
  });
});
