// O que o Leaf instalado tem a mais que o navegador: os arquivos do Windows e a janela própria. Quem age é a casca (src-tauri).
import { invoke, isTauri } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import type { Arquivo } from './arquivos';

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

/** Antes de a janela fechar, pergunta se pode. */
export function aoFecharJanela(podeFechar: () => Promise<boolean>): () => void {
  const janela = getCurrentWindow();
  const ouvindo = janela.onCloseRequested(async evento => {
    evento.preventDefault();
    if (await podeFechar()) await janela.destroy();
  });
  return () => void ouvindo.then(parar => parar());
}
