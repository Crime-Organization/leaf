// A única camada que fala com a casca sobre as cópias automáticas (src-tauri/src/copias.rs). Só o Leaf instalado as tem.
import { invoke } from '@tauri-apps/api/core';
import { arquivoDaCopia, lerCopia, type Copia, type CopiaLida } from '../regras/copias';

export interface Situacao {
  pasta: string;
  /** A pasta escolhida sumiu (o disco ou o Google Drive está fora do ar): as cópias ficam neste computador até ela voltar. */
  foraDoAr: boolean;
  chaveSalva: boolean;
  /** Quantas cópias da pasta precisam de outra chave. */
  ilegiveis: number;
}

export async function lerCopias(): Promise<{ situacao: Situacao; lidas: CopiaLida[] }> {
  const { copias, ...situacao } = await invoke<Situacao & { copias: { arquivo: string; conteudo: string }[] }>('copias_situacao');
  const lidas = copias.flatMap(({ arquivo, conteudo }) => {
    const copia = lerCopia(conteudo);
    return copia ? [{ arquivo, copia }] : [];
  });
  return { situacao, lidas };
}

export async function copiaNaPasta(id: string): Promise<Copia | null> {
  const conteudo = await invoke<string | null>('copia_ler', { id });
  return conteudo ? lerCopia(conteudo) : null;
}

/** Diz se foi para a pasta escolhida; se não, ficou neste computador. */
export const gravarCopia = (copia: Copia) => invoke<boolean>('copia_gravar', { id: copia.id, conteudo: JSON.stringify(copia) });

export const apagarArquivoDeCopia = (arquivo: string) => invoke<void>('copia_apagar', { arquivo });
export const apagarCopia = (id: string) => apagarArquivoDeCopia(arquivoDaCopia(id));

/** Cada uma diz se a pessoa escolheu onde. */
export const mudarPasta = () => invoke<boolean>('copias_mudar_pasta');
export const salvarChave = () => invoke<boolean>('chave_salvar');
export const usarChave = () => invoke<boolean>('chave_usar');
export const baixarTudo = (documentos: [nome: string, conteudo: string][]) => invoke<boolean>('copias_baixar', { documentos });
