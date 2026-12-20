import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { validateVenuePack, type VenuePack } from '../src/index.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export function loadRaw(id: string): unknown {
  return JSON.parse(readFileSync(join(root, 'venues', id, 'venue.json'), 'utf8'));
}
export function loadPack(id: string): VenuePack {
  const { pack, issues } = validateVenuePack(loadRaw(id));
  if (!pack) throw new Error(JSON.stringify(issues));
  return pack;
}
export const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
