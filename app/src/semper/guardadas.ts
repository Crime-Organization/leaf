// As anotações guardadas neste computador, para abrir sem internet. A única camada que fala disso com a casca (src-tauri/src/guardadas.rs),
// que é quem tem a chave, confere o PIN e recusa tudo enquanto a guarda está fechada.
import { invoke } from '@tauri-apps/api/core';
import type { Anotacao } from '../regras/anotacao';
import { comODeLa, oQueFalta, pendente, type Ficha, type Resumo } from '../regras/guardada';
import type { Pasta } from '../regras/pastas';
import { obterVarias, type AnotacaoDaLista } from './banco';

export interface Situacao {
  pasta: string;
  email: string;
  aberta: boolean;
  /** Se passou do prazo sem conectar. */
  vencida: boolean;
  /** Quantos PINs ainda se pode errar. */
  restantes: number;
  /** Até quando abre sem internet, em segundos. */
  ate: number;
}

/** Quantos textos vêm do SEMPER por vez. */
const POR_VEZ = 100;
/** As pastas ficam numa ficha própria, com este id. */
const PASTAS = 'lista-de-pastas';

/** O que dizer das recusas da casca que a pessoa pode resolver. */
const RECUSAS: Record<string, string> = {
  'pasta-com-coisas': 'Escolha uma pasta vazia ou uma que ainda não existe: tudo o que ficar nela será do Leaf.',
  'pasta-nao-serve': 'O Leaf não conseguiu gravar nessa pasta. Escolha outra.'
};
export const recadoDaRecusa = (erro: unknown) => RECUSAS[String(erro)] ?? 'Não deu certo. Tente de novo ou escolha outra pasta.';

export const situacao = () => invoke<Situacao | null>('guardadas_situacao');
export const pastaSugerida = () => invoke<string>('guardadas_pasta_sugerida');
export const escolherPasta = () => invoke<string | null>('guardadas_escolher_pasta');
export const comecar = (pasta: string, pin: string, dono: string, email: string) => invoke<void>('guardadas_comecar', { pasta, pin, dono, email });
export const desbloquear = (pin: string) => invoke<boolean>('guardadas_desbloquear', { pin });
export const trocarPin = (pin: string) => invoke<void>('guardadas_trocar_pin', { pin });
/** O SEMPER acabou de responder a esta conta. Diz se a pasta é dela. */
export const ligou = (dono: string) => invoke<boolean>('guardadas_ligou', { dono });
export const trancar = () => invoke<void>('guardadas_trancar');
export const esquecer = () => invoke<void>('guardadas_esquecer');
export const informarNasAbas = (ids: string[]) => invoke<void>('guardadas_nas_abas', { ids });

/** Só uma janela do Leaf de cada vez faz isto; as outras esperam ou, com `ouDesiste`, deixam para lá. */
async function comTrava<T>(nome: string, acao: () => Promise<T>, ouDesiste = false): Promise<T | null> {
  if (!('locks' in navigator)) return acao();
  return navigator.locks.request(`leaf-${nome}`, { ifAvailable: ouDesiste }, trava => (trava ? acao() : null));
}
export const umaJanelaSo = (nome: string, acao: () => Promise<void>) => comTrava(nome, acao, true);

export const lerFicha = (id: string) => invoke<Ficha | null>('guardada_ler', { id });

/** Se pode haver algo à espera de subir: evita ler a lista toda a cada tentativa. */
let talvezEspere = true;
export const podeHaverPendentes = () => talvezEspere;

/** O que há guardado e o que está nas abas de alguma janela. */
export async function daqui(): Promise<{ fichas: Resumo[]; nasAbas: string[] }> {
  const [todas, nasAbas] = await invoke<[Resumo[], string[]]>('guardadas_listar');
  const fichas = todas.filter(f => f.id !== PASTAS);
  talvezEspere = fichas.some(pendente);
  return { fichas, nasAbas };
}

/** Muda a ficha; com null, tira-a. Devolve como ela ficou. */
export const mudarFicha = (id: string, mudar: (antes: Ficha | null) => Ficha | null) =>
  comTrava(`ficha-${id}`, async () => {
    const antes = await lerFicha(id);
    const depois = mudar(antes);
    if (depois === antes) return antes;
    if (!depois) await invoke('guardada_tirar', { id });
    else await invoke('guardada_gravar', { ficha: depois });
    if (depois && pendente(depois)) talvezEspere = true;
    return depois;
  });

/** Guarda o que acabou de vir do SEMPER. Sem pasta neste computador, não faz nada. */
export const guardarDeLa = (la: Anotacao) => mudarFicha(la.id, antes => comODeLa(antes, la)).catch(() => null);

/** Guarda o que a pessoa escreveu, antes de tentar subir. Diz se ficou guardado. */
export async function guardarEscrito({ id, pasta, nova }: { id: string; pasta: string | null; nova?: boolean }, escrito: Pick<Anotacao, 'titulo' | 'texto'>): Promise<boolean> {
  const deNova: Ficha = { id, codigo: '', titulo: '', texto: '', pasta_id: pasta, atualizado_em: '', nova: true };
  try {
    return (await mudarFicha(id, antes => (antes || nova ? { ...(antes ?? deNova), escrito } : null))) !== null;
  } catch {
    return false;
  }
}

/** A pessoa abriu mão do que escreveu e não subiu. */
export const esquecerEscrito = (id: string) =>
  mudarFicha(id, antes => {
    if (!antes?.escrito) return antes;
    if (antes.nova) return null;
    const { escrito: _, ...resto } = antes;
    return resto;
  }).catch(() => null);

export const lerPastas = async (): Promise<Pasta[]> => ((await invoke<{ pastas: Pasta[] } | null>('guardada_ler', { id: PASTAS }))?.pastas ?? []);

/** Deixa a pasta deste computador igual ao SEMPER. `aoAndar` conta quantas faltam baixar. */
export const sincronizar = (pastas: Pasta[], deLa: AnotacaoDaLista[], aoAndar: (faltam: number) => void) =>
  umaJanelaSo('sincronia', async () => {
    await invoke('guardada_gravar', { ficha: { id: PASTAS, codigo: PASTAS, pastas } });
    const { baixar, tirar } = oQueFalta(deLa, (await daqui()).fichas);
    for (const id of tirar) await mudarFicha(id, antes => (antes && pendente(antes) ? antes : null));
    try {
      for (let i = 0; i < baixar.length; i += POR_VEZ) {
        aoAndar(baixar.length - i);
        for (const la of await obterVarias(baixar.slice(i, i + POR_VEZ))) await mudarFicha(la.id, antes => comODeLa(antes, la));
      }
    } finally {
      aoAndar(0);
    }
  });
