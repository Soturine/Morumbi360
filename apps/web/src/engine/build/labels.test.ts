import { describe, expect, it } from 'vitest';
import { declutter } from './labels.ts';

const box = (x: number, y: number) => ({ x, y, w: 100, h: 20 });

describe('rótulos do entorno', () => {
  it('mantém o primeiro e descarta quem se sobrepõe', () => {
    expect([...declutter([box(0, 0), box(50, 5), box(300, 0)], 8)]).toEqual([0, 2]);
  });
  it('ignora rótulos fora da tela ou tapados e respeita o máximo', () => {
    expect([...declutter([null, box(0, 0), box(200, 0), box(400, 0)], 2)]).toEqual([1, 2]);
  });
});
