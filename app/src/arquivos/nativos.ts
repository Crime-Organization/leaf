// O que o Leaf instalado tem a mais que o navegador: os arquivos do Windows e a janela própria. Quem age é a casca (src-tauri).
import { invoke, isTauri } from '@tauri-apps/api/core';
import { emitTo } from '@tauri-apps/api/event';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { getCurrentWindow } from '@tauri-apps/api/window';
import type { Arquivo } from './arquivos';
import type { AbaLevada } from './useDocumentos';

/** O aviso da casca de que há arquivos à espera, pedidos pelo Windows. */
const HA_PEDIDOS = 'ha-arquivos-pedidos';
/** O pedido de uma janela à outra: a aba que foi solta nela. */
const PEDIR_ABA = 'pedir-aba';

export const instalado = isTauri;

export function partesDoCaminho(caminho: string): { pasta: string; nome: string } {
  const barra = caminho.lastIndexOf('\\');
  return { pasta: caminho.slice(0, barra), nome: caminho.slice(barra + 1) };
}

/** Um arquivo do Windows, que se lê e se grava como o que o navegador entrega. */
export function arquivoNativo(caminho: string): Arquivo {
  return {
    name: partesDoCaminho(caminho).nome,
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

/** Pergunta, com o seletor do Windows, onde salvar o que se exporta. Null se a pessoa desistiu. */
export const escolherOndeSalvar = (nome: string) => invoke<string | null>('escolher_para_salvar', { nome });
/** Grava em PDF o que está na folha de impressão. */
export const gravarPdf = (caminho: string) => invoke<void>('gravar_pdf', { caminho });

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
  return aoHaverPedidos(async () => abrir((await invoke<string[]>('arquivos_pedidos')).map(arquivoNativo)));
}

function aoHaverPedidos(buscar: () => Promise<void>): () => void {
  const ouvindo = getCurrentWindow().listen(HA_PEDIDOS, buscar);
  void ouvindo.then(buscar);   // só depois de ouvir, para nenhum pedido passar no intervalo
  return () => void ouvindo.then(parar => parar());
}

/** Uma aba desta janela ou de outra, durante o arrasto. */
export interface AbaArrastada { janela: string; numero: number }

export const estaJanela = () => (instalado() ? getCurrentWindow().label : '');
/** As outras janelas do Leaf, com o nome do documento que cada uma mostra. */
export const outrasJanelas = async () => (await invoke<[string, string][]>('outras_janelas')).map(([janela, nome]) => ({ janela, nome }));
export const darNomeAJanela = (nome: string) => getCurrentWindow().setTitle(nome);

/** Entrega a aba a outra janela, que a mostra. */
export const levarAba = (destino: string, aba: AbaLevada) => invoke<void>('levar_aba', { destino, aba });
/** Recebe as abas que vêm de outras janelas. */
export const aoChegarAbas = (receber: (abas: AbaLevada[]) => Promise<void>) =>
  aoHaverPedidos(async () => receber(await invoke<AbaLevada[]>('abas_chegadas')));

/** Pede à janela de origem a aba que foi solta nesta. */
export const pedirAba = ({ janela, numero }: AbaArrastada) => emitTo(janela, PEDIR_ABA, { numero, destino: estaJanela() });
export function aoPediremAba(levar: (numero: number, destino: string) => void): () => void {
  const ouvindo = getCurrentWindow().listen<{ numero: number; destino: string }>(PEDIR_ABA, ({ payload }) => levar(payload.numero, payload.destino));
  return () => void ouvindo.then(parar => parar());
}

/** Fecha esta janela sem perguntar: o que havia nela foi para outra. */
export const sumirComEstaJanela = () => getCurrentWindow().destroy();

/** Como esta janela nasceu, posto pela casca antes de a tela carregar. Só as abertas pelo próprio Leaf têm. */
export const janelaNova = () => (window as { janelaNova?: { aba: AbaLevada | null } }).janelaNova;

/** Abre outra janela do Leaf, com a aba dada ou em branco. */
export const novaJanela = (aba: AbaLevada | null = null) => invoke<void>('nova_janela', { aba });

/** Conta à casca que arquivos esta janela tem abertos, para nenhum abrir em duas. */
export const informarAbertos = (caminhos: string[]) => invoke<void>('informar_abertos', { caminhos });

/** Se outra janela já tem o arquivo, traz ela para a frente, na aba dele. */
export const mostrarEmOutraJanela = (caminho: string) => invoke<boolean>('mostrar_em_outra_janela', { caminho });

export const mostrarNaPasta = (caminho: string) => invoke<void>('mostrar_na_pasta', { caminho });

/** Os últimos arquivos abertos que ainda existem, do mais novo para o mais antigo. */
export const arquivosRecentes = () => invoke<string[]>('arquivos_recentes');
export const esquecerRecentes = () => invoke<void>('esquecer_recentes');

/** O que a casca responde quando já há um arquivo com o nome novo. */
export const JA_EXISTE = 'ja-existe';
/** Troca o nome do arquivo, na mesma pasta, e diz o endereço novo. */
export const renomearArquivo = (caminho: string, nome: string) => invoke<string>('renomear_arquivo', { caminho, nome });
/** Pergunta uma pasta e leva o arquivo para ela. Diz o endereço novo, ou null se a pessoa desistiu. */
export const moverArquivo = (caminho: string) => invoke<string | null>('mover_arquivo', { caminho });

/** A sessão da conta do SEMPER, que a casca guarda criptografada. */
export const lerConta = () => invoke<string | null>('conta_ler');
/** Guarda a sessão ou, com null, apaga a que havia. */
export const gravarConta = (sessao: string | null) => invoke<void>('conta_gravar', { sessao });

/** O mesmo que o X da janela: pergunta antes, se houver mudanças. */
export const fecharEstaJanela = () => getCurrentWindow().close();

/** O tamanho da tela inteira: 1 é o normal. */
export const darZoom = (vezes: number) => getCurrentWebview().setZoom(vezes);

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
