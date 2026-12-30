import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../App';
import { digitar, editorNaTela, textoDoEditor } from '../testes/editorNaTela';
import { simularJanelas } from '../testes/janelas';
import type { Arquivo } from './arquivos';

beforeAll(simularJanelas);
afterEach(() => {
  cleanup();
  localStorage.clear();   // cada teste abre o Leaf pela primeira vez
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Um arquivo no disco de mentira, que se lê e se grava como o do navegador. */
function arquivoFalso(name: string, conteudo: string | Uint8Array<ArrayBuffer> = '') {
  const disco = { conteudo, falhar: false };
  const arquivo = {
    name,
    // O File do jsdom não tem arrayBuffer().
    getFile: async () => ({
      arrayBuffer: async () => (typeof disco.conteudo === 'string' ? new TextEncoder().encode(disco.conteudo) : disco.conteudo).buffer
    }),
    createWritable: async () => {
      if (disco.falhar) throw new DOMException('sumiu', 'NotFoundError');
      let novo = '';
      return { write: async (parte: string) => { novo += parte; }, close: async () => { disco.conteudo = novo; } };
    },
    isSameEntry: async (outro: unknown) => outro === arquivo
  } as unknown as Arquivo;
  return { arquivo, disco };
}

const botao = (nome: string) => fireEvent.click(screen.getByRole('button', { name: nome }));
/** Um item do menu do alto. O jsdom não abre o "popover": o item é apertado com o menu ainda fechado. */
const noMenu = (nome: string) => fireEvent.click(screen.getByRole('button', { name: nome, hidden: true }));
const titulo = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Título do documento' });
const abas = () => screen.getByRole('navigation', { name: 'Documentos abertos' });
/** O nome da aba à vista, com "não salvo" quando é o caso. */
const situacao = () => abas().querySelector('[aria-current]')!.getAttribute('aria-label');
const nomesDasAbas = () => Array.from(abas().querySelectorAll('.aba-nome'), a => a.getAttribute('aria-label'));
const janela = () => screen.queryByRole('dialog');

/** Espera a aba ficar à vista e o editor dela existir: ele é criado um instante depois de a aba aparecer. */
const esperarAba = (nome: string) =>
  waitFor(() => {
    expect(situacao()).toBe(nome);
    expect(editorNaTela()).toBeTruthy();
  });

/** Abre o Leaf e, nele, o arquivo dado. */
async function abrirNoLeaf(arquivo: Arquivo) {
  vi.stubGlobal('showOpenFilePicker', async () => [arquivo]);
  render(<App />);
  noMenu('Abrir arquivo (Ctrl+O)');
  await esperarAba(arquivo.name);
}

describe('abrir e salvar', () => {
  it('dado um arquivo aberto, quando escrevo e salvo, então só o texto muda no disco', async () => {
    const { arquivo, disco } = arquivoFalso('nota.md', '---\ncodigo: A1\n---\n\n# Título\n\ntexto');
    await abrirNoLeaf(arquivo);
    expect(titulo().value).toBe('Título');
    expect(textoDoEditor()).toBe('texto');

    act(() => editorNaTela().dispatch({ selection: { anchor: 5 } }));
    digitar('!');
    expect(situacao()).toBe('nota.md, não salvo');
    fireEvent.keyDown(window, { key: 's', ctrlKey: true });
    await esperarAba('nota.md');
    expect(disco.conteudo).toBe('---\ncodigo: A1\n---\n\n# Título\n\ntexto!');
  });

  it('dado um documento novo, quando salvo, então o Leaf pergunta onde, com o título como nome', async () => {
    const { arquivo, disco } = arquivoFalso('Minha nota.md');
    const escolher = vi.fn(async (_opcoes: object) => arquivo);
    vi.stubGlobal('showSaveFilePicker', escolher);
    render(<App />);
    botao('Novo documento');
    await waitFor(() => expect(titulo().value).toBe(''));
    fireEvent.change(titulo(), { target: { value: 'Minha nota' } });
    digitar('oi');
    noMenu('Salvar (Ctrl+S)');
    await esperarAba('Minha nota.md');
    expect(escolher.mock.calls[0][0]).toMatchObject({ suggestedName: 'Minha nota.md' });
    expect(disco.conteudo).toBe('# Minha nota\n\noi');
  });

  it('dado um documento recém-aberto, quando desfaço, então o texto do anterior não volta', async () => {
    await abrirNoLeaf(arquivoFalso('nota.md', 'texto').arquivo);
    fireEvent.keyDown(editorNaTela().contentDOM, { key: 'z', ctrlKey: true });
    expect(textoDoEditor()).toBe('texto');
  });

  it('dado um navegador que não grava em arquivos, quando salvo, então o arquivo é baixado', async () => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} }));
    let baixado = '';
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      baixado = this.download;
    });
    render(<App />);
    noMenu('Salvar (Ctrl+S)');
    await esperarAba('Bem-vindo ao Leaf.md');
    expect(baixado).toBe('Bem-vindo ao Leaf.md');
  });

  it('dado um arquivo aberto, quando aperto F12, então o Leaf pergunta onde salvar, grava lá e não toca no de antes', async () => {
    const antes = arquivoFalso('nota.md', 'texto');
    const depois = arquivoFalso('copia.md');
    await abrirNoLeaf(antes.arquivo);
    vi.stubGlobal('showSaveFilePicker', async () => depois.arquivo);
    act(() => editorNaTela().dispatch({ selection: { anchor: 5 } }));
    digitar('!');

    // fireEvent devolve false quando a tecla não segue para o navegador, que abriria as ferramentas dele.
    expect(fireEvent.keyDown(window, { key: 'F12' })).toBe(false);

    await esperarAba('copia.md');
    expect(depois.disco.conteudo).toBe('texto!');
    expect(antes.disco.conteudo).toBe('texto');
  });

  it('dado um navegador que não deixa escolher onde, quando uso Salvar como, então o Leaf explica antes de baixar', async () => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => {} }));
    const baixar = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    render(<App />);
    noMenu('Salvar como (F12)');
    await waitFor(() => expect(janela()?.textContent).toContain('pasta de downloads'));
    expect(baixar).not.toHaveBeenCalled();

    botao('Baixar uma cópia');
    await esperarAba('Bem-vindo ao Leaf.md');
    expect(baixar).toHaveBeenCalledTimes(1);
  });

  it('dado o seletor aberto, quando desisto, então nada muda', async () => {
    vi.stubGlobal('showOpenFilePicker', async () => { throw new DOMException('', 'AbortError'); });
    render(<App />);
    await act(async () => noMenu('Abrir arquivo (Ctrl+O)'));
    expect(titulo().value).toBe('Bem-vindo ao Leaf');
    expect(janela()).toBeNull();
  });
});

describe('as boas-vindas', () => {
  /** Abre o Leaf, vê as abas e fecha. */
  function abrirEFechar() {
    render(<App />);
    const nomes = nomesDasAbas();
    cleanup();
    return nomes;
  }

  it('dado o Leaf aberto pela segunda vez, então ele começa num documento em branco', () => {
    expect(abrirEFechar()).toEqual(['Bem-vindo ao Leaf']);
    expect(abrirEFechar()).toEqual(['Documento sem título']);
  });

  it('dado o Leaf atualizado desde a última vez, então as boas-vindas voltam, uma vez só', () => {
    localStorage.setItem('leaf-versao-vista', '0.0.1');
    expect(abrirEFechar()).toEqual(['Bem-vindo ao Leaf']);
    expect(abrirEFechar()).toEqual(['Documento sem título']);
  });
});

describe('o endereço', () => {
  const endereco = () => screen.getByRole('group', { name: 'Endereço do arquivo' }).textContent;

  it('dado um arquivo solto, então o Leaf mostra o nome e diz que a pasta não foi informada', async () => {
    await abrirNoLeaf(arquivoFalso('nota.md', 'texto').arquivo);
    expect(endereco()).toBe('Pasta não informada / nota.md');
  });

  it('dado um documento que nunca foi salvo, então o endereço diz que ainda não há arquivo', async () => {
    render(<App />);
    expect(endereco()).toBe('Leaf / Bem-vindo ao Leaf');
    botao('Novo documento');
    await waitFor(() => expect(endereco()).toBe('Ainda sem arquivo / Documento sem título'));
    fireEvent.change(titulo(), { target: { value: 'Ata' } });
    expect(endereco()).toBe('Ainda sem arquivo / Ata');
  });
});

describe('sem perder o que foi escrito', () => {
  it('dadas mudanças não salvas, quando fecho a aba, então o Leaf pergunta; cancelar mantém tudo', async () => {
    render(<App />);
    fireEvent.change(titulo(), { target: { value: 'Rascunho meu' } });
    botao('Fechar Rascunho meu');
    await waitFor(() => expect(janela()?.textContent).toContain('"Rascunho meu"'));
    botao('Cancelar');
    await waitFor(() => expect(janela()).toBeNull());
    expect(titulo().value).toBe('Rascunho meu');

    botao('Fechar Rascunho meu');
    await waitFor(() => expect(janela()).not.toBeNull());
    botao('Não salvar');
    await waitFor(() => expect(nomesDasAbas()).toEqual(['Documento sem título']));
  });

  it('dadas mudanças não salvas, quando fecho a aba e mando salvar, então grava e fecha', async () => {
    const { arquivo, disco } = arquivoFalso('nota.md', 'texto');
    await abrirNoLeaf(arquivo);
    digitar('x');
    botao('Fechar nota.md');
    await waitFor(() => expect(janela()).not.toBeNull());
    botao('Salvar');
    await waitFor(() => expect(nomesDasAbas()).toEqual(['Bem-vindo ao Leaf']));
    expect(disco.conteudo).toBe('xtexto');
  });

  it('dado que outro programa mudou o arquivo, quando salvo, então o Leaf pergunta antes de gravar por cima', async () => {
    const { arquivo, disco } = arquivoFalso('nota.md', 'texto');
    await abrirNoLeaf(arquivo);
    disco.conteudo = 'mudou por fora';
    digitar('x');
    noMenu('Salvar (Ctrl+S)');
    await waitFor(() => expect(janela()).not.toBeNull());
    expect(disco.conteudo).toBe('mudou por fora');
    botao('Gravar por cima');
    await esperarAba('nota.md');
    expect(disco.conteudo).toBe('xtexto');
  });

  it('dado um arquivo que não se consegue gravar, então o Leaf avisa e oferece outro arquivo', async () => {
    const { arquivo, disco } = arquivoFalso('nota.md', 'texto');
    await abrirNoLeaf(arquivo);
    disco.falhar = true;
    digitar('x');
    noMenu('Salvar (Ctrl+S)');
    await waitFor(() => expect(janela()).not.toBeNull());
    const outro = arquivoFalso('outra.md');
    vi.stubGlobal('showSaveFilePicker', async () => outro.arquivo);
    botao('Salvar em outro arquivo');
    await esperarAba('outra.md');
    expect(outro.disco.conteudo).toBe('xtexto');
  });

  it('dado um texto num formato antigo, quando abro, então os acentos saem certos, o pé avisa, e salvar o passa a UTF-8', async () => {
    const { arquivo, disco } = arquivoFalso('velho.txt', new Uint8Array([0x61, 0xe7, 0xe3, 0x6f]));
    vi.stubGlobal('showOpenFilePicker', async () => [arquivo]);
    render(<App />);
    noMenu('Abrir arquivo (Ctrl+O)');
    await esperarAba('velho.txt');
    expect(textoDoEditor()).toBe('ação');
    expect(screen.getByText(/^Formato antigo/)).toBeTruthy();
    noMenu('Salvar (Ctrl+S)');
    await waitFor(() => expect(disco.conteudo).toBe('ação'));
    await waitFor(() => expect(screen.queryByText(/^Formato antigo/)).toBeNull());
  });

  it('dado um arquivo que não é texto, quando abro, então o Leaf o recusa', async () => {
    const { arquivo } = arquivoFalso('foto.txt', new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0]));
    vi.stubGlobal('showOpenFilePicker', async () => [arquivo]);
    render(<App />);
    noMenu('Abrir arquivo (Ctrl+O)');
    await waitFor(() => expect(janela()?.textContent).toContain('O arquivo não é um texto'));
    expect(titulo().value).toBe('Bem-vindo ao Leaf');
  });

  it('dadas mudanças não salvas, quando fecho a página, então o navegador pergunta; sem mudanças, não', () => {
    const fechar = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
    render(<App />);
    expect(fechar()).toBe(false);
    fireEvent.change(titulo(), { target: { value: 'x' } });
    expect(fechar()).toBe(true);
  });
});

describe('as abas', () => {
  it('dados dois arquivos abertos, quando troco de aba, então cada uma guarda o seu texto e o que dá para desfazer', async () => {
    await abrirNoLeaf(arquivoFalso('um.md', 'primeiro').arquivo);
    digitar('x');
    const { arquivo } = arquivoFalso('dois.md', 'segundo');
    vi.stubGlobal('showOpenFilePicker', async () => [arquivo]);
    noMenu('Abrir arquivo (Ctrl+O)');
    await esperarAba('dois.md');
    expect(nomesDasAbas()).toEqual(['Bem-vindo ao Leaf', 'um.md, não salvo', 'dois.md']);
    expect(textoDoEditor()).toBe('segundo');

    botao('um.md, não salvo');
    expect(textoDoEditor()).toBe('xprimeiro');
    fireEvent.keyDown(editorNaTela().contentDOM, { key: 'z', ctrlKey: true });
    expect(textoDoEditor()).toBe('primeiro');
    expect(situacao()).toBe('um.md');
  });

  it.each([
    ['Ctrl+Y', { key: 'y' }],
    ['Ctrl+Shift+Z', { key: 'Z', shiftKey: true }]
  ])('dado algo desfeito, quando aperto %s, então ele volta', async (_nome, tecla) => {
    await abrirNoLeaf(arquivoFalso('um.md', 'primeiro').arquivo);
    digitar('x');
    fireEvent.keyDown(editorNaTela().contentDOM, { key: 'z', ctrlKey: true });
    expect(textoDoEditor()).toBe('primeiro');
    fireEvent.keyDown(editorNaTela().contentDOM, { ...tecla, keyCode: tecla.key.toUpperCase().charCodeAt(0), ctrlKey: true });
    expect(textoDoEditor()).toBe('xprimeiro');
  });

  it('dado um arquivo já aberto, quando o abro de novo, então vou para a aba dele', async () => {
    await abrirNoLeaf(arquivoFalso('nota.md', 'texto').arquivo);
    botao('Bem-vindo ao Leaf');
    noMenu('Abrir arquivo (Ctrl+O)');
    await esperarAba('nota.md');
    expect(nomesDasAbas()).toHaveLength(2);
  });

  describe('o botão do scroll do mouse', () => {
    const SCROLL = { button: 1 };
    /** Clica com o botão do scroll. Diz se a rolagem automática do navegador ficou livre para ligar. */
    const clicarComScroll = (elemento: Element) => {
      const livre = fireEvent.mouseDown(elemento, SCROLL);
      fireEvent(elemento, new MouseEvent('auxclick', { ...SCROLL, bubbles: true }));
      return livre;
    };
    const aba = (nome: string) => screen.getByRole('button', { name: nome });

    it('dada uma aba que não está na frente, quando clico nela com o scroll, então ela fecha e a da frente fica', async () => {
      render(<App />);
      botao('Novo documento');
      expect(clicarComScroll(aba('Bem-vindo ao Leaf'))).toBe(false);
      await waitFor(() => expect(nomesDasAbas()).toEqual(['Documento sem título']));
    });

    it('dadas mudanças não salvas, quando clico na aba com o scroll, então o Leaf pergunta antes', async () => {
      render(<App />);
      fireEvent.change(titulo(), { target: { value: 'Rascunho' } });
      clicarComScroll(aba('Rascunho, não salvo'));
      await waitFor(() => expect(janela()?.textContent).toContain('"Rascunho"'));
      botao('Cancelar');
      await waitFor(() => expect(janela()).toBeNull());
      expect(nomesDasAbas()).toEqual(['Rascunho, não salvo']);
    });

    it('dado um clique do scroll fora das abas, ou do botão direito numa aba, então nada fecha', async () => {
      render(<App />);
      botao('Novo documento');
      for (const fora of [aba('Novo documento'), screen.getByRole('img', { name: 'Leaf' }), editorNaTela().contentDOM]) await act(async () => { clicarComScroll(fora); });
      await act(async () => { fireEvent(aba('Bem-vindo ao Leaf'), new MouseEvent('auxclick', { button: 2, bubbles: true })); });
      expect(nomesDasAbas()).toEqual(['Bem-vindo ao Leaf', 'Documento sem título']);
    });
  });

  it('dado um documento novo em branco, quando abro um arquivo, então ele ocupa o lugar dessa aba', async () => {
    const { arquivo } = arquivoFalso('nota.md', 'texto');
    vi.stubGlobal('showOpenFilePicker', async () => [arquivo]);
    render(<App />);
    botao('Novo documento');
    expect(nomesDasAbas()).toEqual(['Bem-vindo ao Leaf', 'Documento sem título']);
    noMenu('Abrir arquivo (Ctrl+O)');
    await waitFor(() => expect(nomesDasAbas()).toEqual(['Bem-vindo ao Leaf', 'nota.md']));
  });
});
