// A única camada que fala com os arquivos do aparelho. Onde o navegador deixa (Chrome e Edge), grava no próprio arquivo; onde
// não deixa (Firefox, Safari, boa parte dos celulares), abre pelo seletor de arquivos e salva baixando uma cópia.
// No Leaf instalado, os arquivos são os do Windows (nativos.ts).
import { instalado, seletoresNativos } from './nativos';

/** O arquivo que a pessoa escolheu, para gravar nele de novo. */
export interface Arquivo {
  name: string;
  /** O endereço completo no aparelho. Só o Leaf instalado o conhece. */
  caminho?: string;
  getFile: () => Promise<Pick<Blob, 'arrayBuffer'>>;
  createWritable: () => Promise<{ write: (parte: string) => Promise<void>; close: () => Promise<void> }>;
  isSameEntry: (outro: FileSystemHandle) => Promise<boolean>;
}

export interface ArquivoAberto {
  nome: string;
  conteudo: string;
  /** Null quando o navegador não deixa gravar no próprio arquivo. */
  arquivo: Arquivo | null;
}

/** O que falta nos tipos do TypeScript: os seletores só existem em alguns navegadores. */
interface Seletores {
  showOpenFilePicker?: (opcoes: object) => Promise<Arquivo[]>;
  showSaveFilePicker?: (opcoes: { suggestedName: string; types: object[] }) => Promise<Arquivo>;
}
const seletores = (): Seletores => (instalado() ? seletoresNativos : (window as unknown as Seletores));

const TIPOS = [{ description: 'Documento Markdown', accept: { 'text/markdown': ['.md', '.markdown'], 'text/plain': ['.txt'] } }];
const TIPOS_PARA_SALVAR = [
  { description: 'Documento Markdown', accept: { 'text/markdown': ['.md'] } },
  { description: 'Documento de texto', accept: { 'text/plain': ['.txt'] } }
];
const TIPOS_DA_PAGINA = [{ description: 'Página da internet', accept: { 'text/html': ['.html'] } }];
const ehPagina = (nome: string) => nome.endsWith('.html');
/** O mesmo, para o seletor comum. */
const EXTENSOES = '.md,.markdown,.txt,text/markdown,text/plain';
/** Quanto esperar para soltar da memória a cópia baixada: o navegador precisa ter começado a baixá-la. */
const ESPERA_DO_DOWNLOAD = 10_000;

/** O arquivo não está em UTF-8. Lê-lo assim mesmo trocaria os acentos, e salvar estragaria o original. */
export class NaoEhTexto extends Error {}

/** A pessoa fechou o seletor sem escolher, ou ele já estava aberto. */
const desistiu = (erro: unknown) => erro instanceof DOMException && ['AbortError', 'NotAllowedError'].includes(erro.name);

async function lerTexto(arquivo: Pick<Blob, 'arrayBuffer'>): Promise<string> {
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(await arquivo.arrayBuffer());
  } catch (erro) {
    if (erro instanceof TypeError) throw new NaoEhTexto();
    throw erro;
  }
}

/** O que está gravado no arquivo agora. */
export const conteudoNoDisco = async (arquivo: Arquivo) => lerTexto(await arquivo.getFile());

/** O seletor de arquivos comum, que todo navegador tem. */
const escolherPeloCampo = () =>
  new Promise<File | null>(pronto => {
    const campo = document.createElement('input');
    campo.type = 'file';
    campo.accept = EXTENSOES;
    campo.addEventListener('change', () => pronto(campo.files?.[0] ?? null));
    campo.addEventListener('cancel', () => pronto(null));
    campo.click();
  });

/** Pede um arquivo e o lê. Null se a pessoa desistiu. */
export async function abrirArquivo(): Promise<ArquivoAberto | null> {
  const { showOpenFilePicker } = seletores();
  if (!showOpenFilePicker) {
    const escolhido = await escolherPeloCampo();
    return escolhido && { nome: escolhido.name, conteudo: await lerTexto(escolhido), arquivo: null };
  }
  let arquivo: Arquivo;
  try {
    [arquivo] = await showOpenFilePicker.call(window, { types: TIPOS });
  } catch (erro) {
    if (desistiu(erro)) return null;
    throw erro;
  }
  return { nome: arquivo.name, conteudo: await conteudoNoDisco(arquivo), arquivo };
}

/** Grava no arquivo. O navegador só troca o original quando a gravação termina: uma falha no meio não o estraga. */
export async function gravar(arquivo: Arquivo, conteudo: string) {
  const escrita = await arquivo.createWritable();
  await escrita.write(conteudo);
  await escrita.close();
}

function baixar(nome: string, conteudo: string) {
  const endereco = URL.createObjectURL(new Blob([conteudo], { type: `${ehPagina(nome) ? 'text/html' : 'text/markdown'};charset=utf-8` }));
  const link = document.createElement('a');
  link.href = endereco;
  link.download = nome;
  link.click();
  setTimeout(() => URL.revokeObjectURL(endereco), ESPERA_DO_DOWNLOAD);
}

/** Se o navegador deixa a pessoa escolher onde salvar. */
export const deixaEscolherOnde = () => !!seletores().showSaveFilePicker;

/** Pergunta onde salvar e grava ali; onde o navegador não deixa, baixa o arquivo. Null se a pessoa desistiu. */
export async function salvarComo(nome: string, conteudo: string): Promise<Omit<ArquivoAberto, 'conteudo'> | null> {
  const { showSaveFilePicker } = seletores();
  if (!showSaveFilePicker) {
    baixar(nome, conteudo);
    return { nome, arquivo: null };
  }
  let arquivo: Arquivo;
  try {
    arquivo = await showSaveFilePicker.call(window, { suggestedName: nome, types: ehPagina(nome) ? TIPOS_DA_PAGINA : TIPOS_PARA_SALVAR });
  } catch (erro) {
    if (desistiu(erro)) return null;
    throw erro;
  }
  await gravar(arquivo, conteudo);
  return { nome: arquivo.name, arquivo };
}
