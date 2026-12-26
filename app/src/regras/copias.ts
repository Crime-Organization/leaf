// As cópias automáticas: qual vale quando o mesmo documento aparece em mais de uma, e até quando ficam as descartadas.
import { escreverDocumento, type Documento } from './arquivoMarkdown';

/** Por quantos dias uma cópia descartada ainda pode ser recuperada. */
export const DIAS_PARA_RECUPERAR = 30;
const UM_DIA = 24 * 60 * 60 * 1000;

/** O que se guarda de uma aba. */
export interface AbaGuardada {
  documento: Documento;
  nome: string | null;
  doLeaf: boolean;
  salvo: string;
  noDisco: string;
  /** O endereço do arquivo dela no computador em que foi escrita. */
  caminho: string | null;
}

export interface Copia {
  id: string;
  /** Muda a cada gravação. */
  revisao: string;
  /** A revisão que estava na pasta antes desta: é como se sabe que uma veio da outra, e que ninguém mexeu no meio. */
  base: string | null;
  /** Quando foi gravada, em ISO. */
  quando: string;
  /** Se o documento foi salvo no arquivo ou fechado sem salvar: não reabre, mas dá para recuperar. */
  descartada: boolean;
  aba: AbaGuardada;
}

/** Uma cópia e o nome do arquivo em que ela está. */
export interface CopiaLida {
  arquivo: string;
  copia: Copia;
}

export const arquivoDaCopia = (id: string) => `${id}.age`;

/** A cópia escrita no arquivo, ou null se não for uma. */
export function lerCopia(conteudo: string): Copia | null {
  try {
    const copia = JSON.parse(conteudo) as Partial<Copia>;
    return copia.id && copia.revisao && typeof copia.aba?.documento?.texto === 'string' ? (copia as Copia) : null;
  } catch {
    return null;
  }
}

const mesmoTexto = (a: Copia, b: Copia) => escreverDocumento(a.aba.documento) === escreverDocumento(b.aba.documento);

/** Entre duas cópias do mesmo documento, a que vale; ou null, se só a pessoa pode dizer. */
export function aQueVale(a: Copia, b: Copia): Copia | null {
  if (b.base === a.revisao) return b;
  if (a.base === b.revisao || a.revisao === b.revisao) return a;
  if (a.descartada !== b.descartada) return a.descartada ? b : a;
  if (a.descartada || mesmoTexto(a, b)) return a.quando >= b.quando ? a : b;
  return null;
}

/** As cópias juntadas por documento. O Google Drive, no conflito, deixa as duas na pasta, com nomes diferentes. */
export function porDocumento(lidas: CopiaLida[]): CopiaLida[][] {
  const grupos = new Map<string, CopiaLida[]>();
  for (const lida of lidas) grupos.set(lida.copia.id, [...(grupos.get(lida.copia.id) ?? []), lida]);
  return [...grupos.values()];
}

export const venceu = (copia: Copia, agora: number) =>
  copia.descartada && agora - Date.parse(copia.quando) > DIAS_PARA_RECUPERAR * UM_DIA;

/** As que dá para recuperar, da mais nova para a mais antiga. */
export const recuperaveis = (copias: Copia[]) =>
  copias.filter(c => c.descartada).sort((a, b) => b.quando.localeCompare(a.quando));
