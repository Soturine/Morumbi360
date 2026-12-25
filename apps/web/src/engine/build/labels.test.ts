import { describe, expect, it } from 'vitest';
import { declutter, insideScreen } from './labels.ts';

const box = (x: number, y: number) => ({ x, y, w: 100, h: 20 });

describe('rótulos do entorno', () => {
  it('mantém o primeiro e descarta quem se sobrepõe', () => {
    expect([...declutter([box(0, 0), box(50, 5), box(300, 0)], 8)]).toEqual([0, 2]);
  });
  it('ignora rótulos fora da tela ou tapados e respeita o máximo', () => {
    expect([...declutter([null, box(0, 0), box(200, 0), box(400, 0)], 2)]).toEqual([1, 2]);
  });
  it('não aceita nome cortado pela borda da tela', () => {
    expect(insideScreen(box(200, 100), 400, 300)).toBe(true);
    expect(insideScreen(box(40, 100), 400, 300)).toBe(false);
    expect(insideScreen(box(370, 100), 400, 300)).toBe(false);
    expect(insideScreen(box(200, 295), 400, 300)).toBe(false);
  });
});
