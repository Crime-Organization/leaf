// O sublinhado, o sobrescrito e o subscrito. O Markdown não tem sinal para eles: vão no arquivo como etiquetas do HTML
// ("<u>assim</u>"), que o GitHub e o Obsidian também mostram.
import type { Intervalo } from './formatacao';

export type Etiqueta = 'sublinhado' | 'sobrescrito' | 'subscrito';
export const NO_HTML: Record<Etiqueta, string> = { sublinhado: 'u', sobrescrito: 'sup', subscrito: 'sub' };
const DO_HTML = Object.fromEntries(Object.entries(NO_HTML).map(([marca, nome]) => [nome, marca])) as Record<string, Etiqueta>;
export const ehEtiqueta = (marca: string): marca is Etiqueta => marca in NO_HTML;

/** Um trecho entre duas etiquetas: "inicio" e "fim" são os do texto de dentro. */
export interface TrechoComEtiqueta extends Intervalo {
  marca: Etiqueta;
  abre: Intervalo;
  fecha: Intervalo;
}

const ETIQUETA = /<(\/?)(u|sup|sub)>/g;

/** As etiquetas da linha que têm par, menos as que estão nos trechos literais dados (o código). */
export function lerEtiquetas(linha: string, literais: Intervalo[] = []): TrechoComEtiqueta[] {
  const abertas: { marca: Etiqueta; onde: Intervalo }[] = [];
  const trechos: TrechoComEtiqueta[] = [];
  for (const m of linha.matchAll(ETIQUETA)) {
    const onde = { inicio: m.index, fim: m.index + m[0].length };
    if (literais.some(l => onde.inicio < l.fim && l.inicio < onde.fim)) continue;
    const marca = DO_HTML[m[2]];
    if (!m[1]) {
      abertas.push({ marca, onde });
      continue;
    }
    const i = abertas.findLastIndex(a => a.marca === marca);
    if (i < 0) continue;
    const [{ onde: abre }] = abertas.splice(i, 1);
    trechos.push({ marca, inicio: abre.fim, fim: onde.inicio, abre, fecha: onde });
  }
  return trechos.sort((a, b) => a.abre.inicio - b.abre.inicio);
}

/** O texto entre as etiquetas; sem texto, nada. */
export const comEtiqueta = (texto: string, marca: Etiqueta) => (texto ? `<${NO_HTML[marca]}>${texto}</${NO_HTML[marca]}>` : '');
