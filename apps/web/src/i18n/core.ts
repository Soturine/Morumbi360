import { CORE_EN, CORE_PATTERNS } from './en.ts';
import { getLang } from './index.ts';

/** Mensagens que o núcleo devolve prontas em português (motivos, avisos, rótulos de obstáculos). */
export function coreText(pt: string): string {
  if (getLang() === 'pt') return pt;
  if (Object.hasOwn(CORE_EN, pt)) return CORE_EN[pt]!;
  for (const [re, en] of CORE_PATTERNS) if (re.test(pt)) return pt.replace(re, en).replace(/^(.+?): unknown$/, (_, k: string) => `${CORE_EN[k] ?? k}: unknown`);
  return pt;
}
