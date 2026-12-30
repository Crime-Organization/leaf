// A anotação do SEMPER como documento do Leaf, e o que o banco de lá não aceita. Os limites são os de
// Crime-Organization/semper @ 6599b3ef, app/src/dados/limites.ts (TAMANHO_ANOTACAO).
import { documentoNovo, escreverDocumento, type Documento } from './arquivoMarkdown';

export const TAMANHO_DO_TITULO = 300;
export const TAMANHO_DO_TEXTO = 200_000;
/** O título de lá enquanto a pessoa não escreve um: na tela, o campo fica vazio, como no site (regras/anotacao.ts do SEMPER). */
const TITULO_PROVISORIO = 'Sem título';

export interface Anotacao {
  id: string;
  /** O código curto que o SEMPER lhe dá. */
  codigo: string;
  titulo: string;
  texto: string;
  pasta_id: string | null;
  /** Muda a cada gravação, de quem quer que seja. */
  atualizado_em: string;
}

export const documentoDaAnotacao = ({ titulo, texto }: Pick<Anotacao, 'titulo' | 'texto'>): Documento => documentoNovo(titulo === TITULO_PROVISORIO ? '' : titulo, texto.replace(/\r\n?/g, '\n'));

/** O documento como o SEMPER o guarda. */
export const paraOSemper = ({ titulo, texto }: Documento) => ({ titulo: titulo.trim() || TITULO_PROVISORIO, texto });

/** O que está escrito nela, para saber se mudou. O resto (etiquetas, participantes) não conta. */
export const conteudoDaAnotacao = (a: Pick<Anotacao, 'titulo' | 'texto'>) => escreverDocumento(documentoDaAnotacao(a));

/** Quantas letras o banco conta: um emoji é uma só. */
const letras = (texto: string) => Array.from(texto).length;

/** Por que o SEMPER não aceitaria o documento, ou null se aceita. */
export function problemaNaAnotacao({ titulo, texto }: Pick<Documento, 'titulo' | 'texto'>): string | null {
  if (letras(titulo.trim()) > TAMANHO_DO_TITULO) return `O título pode ter até ${TAMANHO_DO_TITULO} letras.`;
  const tamanho = letras(texto);
  if (tamanho <= TAMANHO_DO_TEXTO) return null;
  const numero = (n: number) => n.toLocaleString('pt-BR');
  return `O SEMPER aceita até ${numero(TAMANHO_DO_TEXTO)} letras por anotação, e esta tem ${numero(tamanho)}. Divida o texto em duas.`;
}
