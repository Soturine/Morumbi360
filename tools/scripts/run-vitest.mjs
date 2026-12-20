// Inicia o vitest com o diretório atual normalizado (letra de unidade maiúscula no Windows).
// Causa raiz do GAP-06: com cwd `c:\...` o vitest carrega o próprio módulo por dois caminhos (`c:/` e `C:/`)
// e todo arquivo falha com "Cannot read properties of undefined (reading 'config')". Ver BUILD_LEDGER, ciclo 6.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const fix = (p) => (process.platform === 'win32' && /^[a-z]:/.test(p) ? p[0].toUpperCase() + p.slice(1) : p);
const root = fix(join(dirname(fileURLToPath(import.meta.url)), '..', '..'));
const bin = join(root, 'node_modules', 'vitest', 'vitest.mjs');
const r = spawnSync(process.execPath, [bin, ...process.argv.slice(2)], { cwd: root, stdio: 'inherit' });
process.exit(r.status ?? 1);
