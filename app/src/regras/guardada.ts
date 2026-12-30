// A anotação do SEMPER guardada neste computador: o que o SEMPER tinha da última vez e o que a pessoa mudou e ainda não subiu.
import { conteudoDaAnotacao, type Anotacao } from './anotacao';

export interface Ficha extends Anotacao {
  /** Se ainda não existe no SEMPER. O código também não: vai vazio. */
  nova?: true;
  /** O que espera para subir. Sem isto, o texto daqui é o de lá. */
  escrito?: Pick<Anotacao, 'titulo' | 'texto'>;
  /** A pasta para onde ela vai quando houver conexão. */
  pastaNova?: { id: string | null };
}

/** A ficha sem os textos, que é o que a lista precisa. */
export type Resumo = Omit<Ficha, 'texto' | 'escrito'> & { escrito?: Pick<Anotacao, 'titulo'> };
type NaLista = Pick<Anotacao, 'id' | 'titulo' | 'pasta_id' | 'atualizado_em'>;

export const pendente = (f: Pick<Resumo, 'escrito' | 'pastaNova'>) => !!(f.escrito || f.pastaNova);

/** A pasta em que ela está para a pessoa, mesmo que lá ainda não. */
export const pastaDaFicha = (f: Pick<Resumo, 'pasta_id' | 'pastaNova'>) => (f.pastaNova ? f.pastaNova.id : f.pasta_id);

/** A ficha com o que o SEMPER tem agora. O que a pessoa mudou continua à espera, se já não for o que está lá. */
export function comODeLa(antes: Ficha | null, la: Anotacao): Ficha {
  const escrito = antes?.escrito && conteudoDaAnotacao(antes.escrito) !== conteudoDaAnotacao(la) ? antes.escrito : null;
  const pastaNova = antes?.pastaNova && antes.pastaNova.id !== la.pasta_id ? antes.pastaNova : null;
  return { ...la, ...(escrito && { escrito }), ...(pastaNova && { pastaNova }) };
}

/**
 * O que baixar e o que tirar daqui para ficar igual ao SEMPER. A que tem algo à espera fica como está: é pela versão guardada que se
 * sabe se outra pessoa mudou o texto, e tirá-la perderia o que foi escrito.
 */
export function oQueFalta(deLa: Pick<Anotacao, 'id' | 'atualizado_em'>[], daqui: Resumo[]): { baixar: string[]; tirar: string[] } {
  const guardadas = new Map(daqui.map(f => [f.id, f]));
  const existem = new Set(deLa.map(a => a.id));
  return {
    baixar: deLa.filter(a => {
      const f = guardadas.get(a.id);
      return !f || (!pendente(f) && f.atualizado_em !== a.atualizado_em);
    }).map(a => a.id),
    tirar: daqui.filter(f => !existem.has(f.id) && !pendente(f)).map(f => f.id)
  };
}

/** A lista como a pessoa a deixou, com o que ainda não subiu. */
export function comOsPendentes(lista: NaLista[], daqui: Resumo[]): NaLista[] {
  const esperam = new Map(daqui.filter(pendente).map(f => [f.id, f]));
  const conhecidas = new Set(lista.map(a => a.id));
  return [...lista, ...daqui.filter(f => f.nova && !conhecidas.has(f.id))].map(a => {
    const f = esperam.get(a.id);
    return f ? { ...a, titulo: f.escrito?.titulo ?? a.titulo, pasta_id: pastaDaFicha({ ...f, pasta_id: a.pasta_id }) } : a;
  });
}
