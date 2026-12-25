// O que o Leaf instalado tem a mais que o navegador: os arquivos do Windows e a janela própria. Quem age é a casca (src-tauri).
import { invoke, isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import type { Arquivo } from './arquivos';
import type { AbaLevada } from './useDocumentos';

/** O aviso da casca de que há arquivos à espera, pedidos pelo Windows. */
const HA_PEDIDOS = 'ha-arquivos-pedidos';

export const instalado = isTauri;

const nomeNoCaminho = (caminho: string) => caminho.slice(caminho.lastIndexOf('\\') + 1);

/** Um arquivo do Windows, que se lê e se grava como o que o navegador entrega. */
export function arquivoNativo(caminho: string): Arquivo {
  return {
    name: nomeNoCaminho(caminho),
    caminho,
    getFile: async () => ({ arrayBuffer: () => invoke<ArrayBuffer>('ler_arquivo', { caminho }) }),
    createWritable: async () => {
      let conteudo = '';
      return {
        write: async parte => {
          conteudo += parte;
        },
        close: () => invoke('gravar_arquivo', { caminho, conteudo })
      };
    },
    // O Windows não distingue maiúsculas em nomes de arquivo.
    isSameEntry: async outro => (outro as FileSystemHandle & { caminho?: string }).caminho?.toLowerCase() === caminho.toLowerCase()
  };
}

async function escolher(comando: string, opcoes?: Record<string, unknown>): Promise<Arquivo> {
  const caminho = await invoke<string | null>(comando, opcoes);
  if (caminho === null) throw new DOMException('', 'AbortError');   // como o navegador diz que a pessoa desistiu
  return arquivoNativo(caminho);
}

/** Os seletores do Windows, com a mesma forma dos do navegador. */
export const seletoresNativos = {
  showOpenFilePicker: async () => [await escolher('escolher_para_abrir')],
  showSaveFilePicker: ({ suggestedName }: { suggestedName: string }) => escolher('escolher_para_salvar', { nome: suggestedName })
};

/** Entrega os arquivos que a pessoa abriu pelo Windows (dois cliques), agora e enquanto o Leaf estiver aberto. */
export function aoPedirArquivos(abrir: (arquivos: Arquivo[]) => void): () => void {
  const buscar = async () => abrir((await invoke<string[]>('arquivos_pedidos')).map(arquivoNativo));
  const ouvindo = getCurrentWindow().listen(HA_PEDIDOS, buscar);
  void ouvindo.then(buscar);   // só depois de ouvir, para nenhum pedido passar no intervalo
  return () => void ouvindo.then(parar => parar());
}

/** Como esta janela nasceu, posto pela casca antes de a tela carregar. Só as abertas pelo próprio Leaf têm. */
export const janelaNova = () => (window as { janelaNova?: { aba: AbaLevada | null } }).janelaNova;

/** Abre outra janela do Leaf, com a aba dada ou em branco. */
export const novaJanela = (aba: AbaLevada | null = null) => invoke<void>('nova_janela', { aba });

/** Conta à casca que arquivos esta janela tem abertos, para nenhum abrir em duas. */
export const informarAbertos = (caminhos: string[]) => invoke<void>('informar_abertos', { caminhos });

/** Se outra janela já tem o arquivo, traz ela para a frente, na aba dele. */
export const mostrarEmOutraJanela = (caminho: string) => invoke<boolean>('mostrar_em_outra_janela', { caminho });

export const mostrarNaPasta = (caminho: string) => invoke<void>('mostrar_na_pasta', { caminho });

/** O mesmo que o X da janela: pergunta antes, se houver mudanças. */
export const fecharEstaJanela = () => getCurrentWindow().close();

export const minimizar = () => getCurrentWindow().minimize();
export const maximizarOuRestaurar = () => getCurrentWindow().toggleMaximize();

/** De quanto em quanto tempo procurar uma versão nova, para quem deixa o Leaf aberto o dia todo: 4 horas. */
const ESPERA_DA_VERSAO = 4 * 60 * 60 * 1000;

/** Conta a versão nova quando a casca acaba de baixá-la. Sem internet, tenta de novo mais tarde, sem incomodar. */
export function aoBaixarVersaoNova(contar: (versao: string | null) => void): () => void {
  const procurar = () => void invoke<string | null>('versao_nova').then(contar, () => {});
  procurar();
  const relogio = setInterval(procurar, ESPERA_DA_VERSAO);
  return () => clearInterval(relogio);
}

/** Conta se a janela está maximizada, agora e a cada mudança. */
export function aoMaximizar(contar: (maximizada: boolean) => void): () => void {
  const janela = getCurrentWindow();
  const conferir = async () => contar(await janela.isMaximized());
  const ouvindo = janela.onResized(conferir);
  void ouvindo.then(conferir);
  return () => void ouvindo.then(parar => parar());
}

export async function telaCheia() {
  const janela = getCurrentWindow();
  await janela.setFullscreen(!(await janela.isFullscreen()));
}

/** Antes de a janela fechar, pergunta se pode. */
export function aoFecharJanela(podeFechar: () => Promise<boolean>): () => void {
  const janela = getCurrentWindow();
  const ouvindo = janela.onCloseRequested(async evento => {
    evento.preventDefault();
    if (await podeFechar()) await janela.destroy();
  });
  return () => void ouvindo.then(parar => parar());
}
