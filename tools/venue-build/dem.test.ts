import { describe, expect, it } from 'vitest';
import { axisFrac, mergeDems, sampleDem, type DemGrid } from './dem.ts';

// plano z = 100 + 10·iLon − 5·iLat numa grade 3×3 (lats decrescentes)
const coarse: DemGrid = {
  lats: [1, 0, -1],
  lons: [0, 1, 2],
  elevM: [0, 1, 2].map((iy) => [0, 1, 2].map((ix) => 100 + 10 * ix - 5 * iy)),
};

describe('DEM', () => {
  it('índice fracionário em eixos crescentes e decrescentes; NaN fora', () => {
    expect(axisFrac([0, 1, 2], 1.5)).toBeCloseTo(1.5);
    expect(axisFrac([1, 0, -1], 0.25)).toBeCloseTo(0.75);
    expect(axisFrac([0, 1, 2], 2.1)).toBeNaN();
  });

  it('bilinear reproduz um plano; clamp só quando pedido', () => {
    expect(sampleDem(coarse, 0.5, 0.5)).toBeCloseTo(100 + 5 - 2.5);
    expect(sampleDem(coarse, 5, 0)).toBeNaN();
    expect(sampleDem(coarse, 5, 0, true)).toBeCloseTo(100);
  });

  it('null em qualquer vizinho invalida a amostra', () => {
    const g: DemGrid = { ...coarse, elevM: coarse.elevM.map((r) => [...r]) };
    g.elevM[1]![1] = null;
    expect(sampleDem(g, 0.5, 0.5)).toBeNaN();
    expect(sampleDem(g, -1, 2)).toBeCloseTo(100 + 20 - 10); // canto longe do buraco
  });

  it('merge usa a fina onde há dado e desloca a grossa pela mediana da diferença', () => {
    // fina cobre só o quadrado lat∈[0,1], lon∈[0,1], 3 m acima da grossa
    const fine: DemGrid = {
      lats: [1, 0.5, 0],
      lons: [0, 0.5, 1],
      elevM: [1, 0.5, 0].map((la) => [0, 0.5, 1].map((lo) => sampleDem(coarse, la, lo) + 3)),
    };
    const probe: [number, number][] = [[0.9, 0.1], [0.5, 0.5], [0.2, 0.8], [-0.5, 1.5]];
    const m = mergeDems(fine, coarse, probe);
    expect(m.offsetM).toBeCloseTo(3);
    expect(m.overlap).toBeCloseTo(0.75);
    expect(m.at(0.5, 0.5)).toBeCloseTo(sampleDem(coarse, 0.5, 0.5) + 3);
    // fora da fina: grossa + deslocamento (sem degrau)
    expect(m.at(-0.5, 1.5)).toBeCloseTo(sampleDem(coarse, -0.5, 1.5) + 3);
  });

  it('sem grade fina, comporta-se como a grossa com clamp', () => {
    const m = mergeDems(null, coarse, []);
    expect(m.offsetM).toBe(0);
    expect(m.at(9, 9)).toBeCloseTo(100 + 20); // clamp na linha 0, coluna 2
  });
});
