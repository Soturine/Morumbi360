import { Fragment, createElement, type ReactNode } from 'react';
import { EN } from './en.ts';

/**
 * Idioma da interface. O texto em português é a chave: o código continua legível e, se faltar uma tradução, aparece
 * o original em vez de um código. Um teste confere que toda frase usada tem par em inglês com os mesmos campos.
 * Os textos dos dados (método das evidências, notas, nomes de setores) ficam no idioma da fonte.
 */
export type Lang = 'pt' | 'en';
let lang: Lang = 'pt';

export const getLang = () => lang;
export function setLang(l: Lang) {
  lang = l;
  if (typeof document !== 'undefined') document.documentElement.lang = l === 'pt' ? 'pt-BR' : 'en';
}
export const detectLang = (): Lang => (typeof navigator !== 'undefined' && !/^pt\b/i.test(navigator.language || 'pt') ? 'en' : 'pt');
export const locale = () => (lang === 'pt' ? 'pt-BR' : 'en-GB');

const pick = (pt: string) => (lang === 'en' && Object.hasOwn(EN, pt) ? EN[pt]! : pt);

/** Traduz e preenche `{campo}`. */
export function t(pt: string, vars?: Record<string, string | number>): string {
  const s = pick(pt);
  return vars ? s.replace(/\{(\w+)\}/g, (m, k: string) => (Object.hasOwn(vars, k) ? String(vars[k]) : m)) : s;
}

/** Como `t`, mas os campos podem ser elementos (links, etiquetas, negrito). */
export function tx(pt: string, nodes: Record<string, ReactNode>): ReactNode {
  return pick(pt).split(/(\{\w+\})/).map((part, i) => {
    const k = /^\{(\w+)\}$/.exec(part)?.[1];
    return createElement(Fragment, { key: i }, k !== undefined && Object.hasOwn(nodes, k) ? nodes[k] : part);
  });
}

export const num = (n: number, digits = 0) => n.toLocaleString(locale(), { maximumFractionDigits: digits });

/** Nome curto do nível ("Térreo", "Upper"), para botões estreitos e para o corte. */
export function levelShort(name: string): string {
  const x = t(name).replace(/^Nível | \(.*\)$| (tier|level)$/g, '');
  return x.charAt(0).toUpperCase() + x.slice(1);
}
