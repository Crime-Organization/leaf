// Como o que se escreveu sobe para o SEMPER, sem passar por cima do que outra pessoa mudou. Vale para as abas e para o que ficou à espera
// neste computador.
import { conteudoDaAnotacao, problemaNaAnotacao, type Anotacao } from '../regras/anotacao';
import { criar, FalhaQuePassa, gravar, obter, porNaPasta } from './banco';
import { guardarDeLa, lerFicha, mudarFicha } from './guardadas';

export const NAO_ACHEI = 'Ela pode ter sido excluída no SEMPER, ou você deixou de ter acesso a ela.';

interface ParaSubir {
  id: string;
  nova?: boolean;
  pasta: string | null;
  escrito: Pick<Anotacao, 'titulo' | 'texto'>;
  /** Os conteúdos que podem estar lá sem que outra pessoa tenha mexido: o que se leu e o que já se mandou. */
  conhecidos: Iterable<string>;
}
export type Subida = { tipo: 'salva'; la: Anotacao; mudouALista: boolean } | { tipo: 'mudou'; la: Anotacao } | { tipo: 'soLeitura' };

/** Sobe o escrito. A recusa e a falta de conexão vêm como erro, em palavras da pessoa. */
export async function subir({ id, nova, pasta, escrito, conhecidos }: ParaSubir): Promise<Subida> {
  const problema = problemaNaAnotacao(escrito);
  if (problema) throw new Error(problema);
  const meus = new Set([...conhecidos, conteudoDaAnotacao(escrito)]);
  for (;;) {
    const la = await obter(id);
    if (!la && !nova) throw new Error(NAO_ACHEI);
    if (!la) return { tipo: 'salva', la: await criar({ id, pasta_id: pasta, ...escrito }), mudouALista: true };
    if (!meus.has(conteudoDaAnotacao(la))) return { tipo: 'mudou', la };
    const gravada = await gravar(id, escrito, la.atualizado_em);
    if (gravada) return { tipo: 'salva', la: gravada, mudouALista: !!nova || gravada.titulo !== la.titulo };
    if ((await obter(id))?.atualizado_em === la.atualizado_em) return { tipo: 'soLeitura' };
    // Mudou no meio do caminho: confere de novo.
  }
}

/** Leva a anotação para a pasta que se escolheu sem internet. Se o SEMPER recusa, ela fica onde está lá. Diz se havia o que levar. */
export async function enviarPasta(id: string): Promise<boolean> {
  const ficha = await lerFicha(id);
  const vai = ficha?.pastaNova;
  if (!vai || ficha.nova) return false;
  const foi = await porNaPasta(id, vai.id).catch(erro => {
    if (erro instanceof FalhaQuePassa) throw erro;
    return false;
  });
  await mudarFicha(id, antes => {
    if (!antes || antes.pastaNova?.id !== vai.id) return antes;   // a pessoa já escolheu outra
    const { pastaNova: _, ...resto } = antes;
    return { ...resto, pasta_id: foi ? vai.id : antes.pasta_id };
  });
  return true;
}

/** Sobe o que ficou à espera de uma anotação que não está em nenhuma aba. "Perguntar": só a pessoa resolve. */
export async function enviarFicha(id: string): Promise<'subiu' | 'esperar' | 'perguntar'> {
  try {
    const ficha = await lerFicha(id);
    if (ficha?.escrito) {
      const { nova, pasta_id: pasta, escrito } = ficha;
      const subida = await subir({ id, nova, pasta, escrito, conhecidos: [conteudoDaAnotacao(ficha)] });
      if (subida.tipo !== 'salva') return 'perguntar';
      await guardarDeLa(subida.la);
    }
    await enviarPasta(id);
    return 'subiu';
  } catch (erro) {
    return erro instanceof FalhaQuePassa ? 'esperar' : 'perguntar';
  }
}
