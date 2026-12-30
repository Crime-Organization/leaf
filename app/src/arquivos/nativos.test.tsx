import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { emit } from '@tauri-apps/api/event';
import { clearMocks, mockIPC, mockWindows } from '@tauri-apps/api/mocks';
import App from '../App';
import { digitar, editorNaTela, textoDoEditor } from '../testes/editorNaTela';
import { simularJanelas } from '../testes/janelas';

const NOTA = 'C:\\Notas\\Notas\\nota.md';

/** O Windows de mentira: os arquivos, o que a pessoa responde nos seletores e o que ela abriu com dois cliques. */
let windows: {
  disco: Record<string, string>; escolha: string | null; pedidos: string[]; fechou: boolean;
  /** As janelas que o Leaf abriu, com a aba levada, e os arquivos que estão em outra. */
  janelas: unknown[]; versaoNova: () => string | null; emOutra: string[]; informados: string[];
  /** As outras janelas do Leaf (o nome e o título), as abas que elas mandaram e as que foram para elas. */
  zoom: number; presos: string[]; recentes: string[]; outras: [string, string][]; chegadas: unknown[]; levadas: { destino: string; aba: unknown }[];
};

beforeAll(simularJanelas);
beforeEach(() => {
  windows = { disco: { [NOTA]: 'texto' }, escolha: null, pedidos: [], fechou: false, janelas: [], versaoNova: () => null, emOutra: [], informados: [], outras: [], chegadas: [], levadas: [], zoom: 1, presos: [], recentes: [] };
  const mudarDeLugar = (de: string, para: string) => {
    if (para in windows.disco) throw new Error('ja-existe');
    windows.disco[para] = windows.disco[de];
    delete windows.disco[de];
    return para;
  };
  const comandos: Record<string, (dados: Record<string, string>) => unknown> = {
    escolher_para_abrir: () => windows.escolha,
    escolher_para_salvar: () => windows.escolha,
    gravar_pdf: ({ caminho }) => {
      if (windows.presos.includes(caminho)) throw new Error('preso');
      windows.disco[caminho] = document.querySelector('.folha')!.innerHTML;
    },
    arquivos_pedidos: () => windows.pedidos.splice(0),
    ler_arquivo: ({ caminho }) => {
      if (!(caminho in windows.disco)) throw new Error('sumiu');
      return new TextEncoder().encode(windows.disco[caminho]).buffer;
    },
    gravar_arquivo: ({ caminho, conteudo }) => { windows.disco[caminho] = conteudo; },
    arquivos_recentes: () => windows.recentes,
    esquecer_recentes: () => { windows.recentes = []; },
    renomear_arquivo: ({ caminho, nome }) => mudarDeLugar(caminho, caminho.slice(0, caminho.lastIndexOf('\\') + 1) + nome),
    mover_arquivo: ({ caminho }) => windows.escolha && mudarDeLugar(caminho, windows.escolha + caminho.slice(caminho.lastIndexOf('\\'))),
    versao_nova: () => windows.versaoNova(),
    nova_janela: ({ aba }) => { windows.janelas.push(aba); },
    outras_janelas: () => windows.outras,
    abas_chegadas: () => windows.chegadas.splice(0),
    levar_aba: ({ destino, aba }) => { windows.levadas.push({ destino, aba }); },
    mostrar_em_outra_janela: ({ caminho }) => windows.emOutra.includes(caminho),
    informar_abertos: ({ caminhos }) => { windows.informados = caminhos as unknown as string[]; },
    'plugin:webview|set_webview_zoom': ({ value }) => { windows.zoom = Number(value); },
    'plugin:window|is_maximized': () => false,
    'plugin:window|destroy': () => { windows.fechou = true; }
  };
  mockWindows('main');
  mockIPC((comando, dados) => comandos[comando]?.(dados as Record<string, string>), { shouldMockEvents: true });
  Object.assign(globalThis, { isTauri: true });
});
afterEach(async () => {
  cleanup();
  localStorage.clear();   // cada teste abre o Leaf pela primeira vez
  await new Promise(pronto => setTimeout(pronto));   // o Leaf para de ouvir a janela um instante depois de sair
  clearMocks();
  Reflect.deleteProperty(globalThis, 'isTauri');
  Reflect.deleteProperty(window, 'janelaNova');
});

const botao = (nome: string) => fireEvent.click(screen.getByRole('button', { name: nome }));
const noMenu = (nome: string) => fireEvent.click(screen.getByRole('button', { name: nome, hidden: true }));
const endereco = () => screen.getByRole('group', { name: 'Endereço do arquivo' }).textContent;
const esperarArquivo = (final: string) =>
  waitFor(() => {
    expect(endereco()).toBe(final);
    expect(editorNaTela()).toBeTruthy();
  });
const abas = () => within(screen.getByRole('navigation', { name: 'Documentos abertos' }));
const nomesDasAbas = () => abas().getAllByRole('button').map(b => b.getAttribute('aria-label')!).filter(n => !n.startsWith('Fechar '));
const aVista = () => abas().getAllByRole('button').find(b => b.hasAttribute('aria-current'))!.getAttribute('aria-label');
/** Aperta uma tecla com o cursor no texto. Diz se ela seguiria para o navegador. */
const tecla = (key: string, mais: object = {}) => fireEvent.keyDown(editorNaTela().contentDOM, { key, ctrlKey: true, ...mais });
const SHIFT = { shiftKey: true };
const escreverTitulo = (value: string) =>
  fireEvent.change(screen.getByRole('textbox', { name: 'Título do documento' }), { target: { value } });
/** Escolhe uma opção do botão direito numa aba. */
function noMenuDaAba(aba: string, opcao: string | RegExp) {
  fireEvent.contextMenu(abas().getByRole('button', { name: aba }));
  fireEvent.click(within(screen.getByLabelText('Opções da aba')).getByRole('button', { name: opcao, hidden: true }));
}
const fecharJanela = () => act(() => emit('tauri://close-requested'));

/** Abre o Leaf com a nota pedida pelo Windows. */
async function abrirComANota() {
  windows.pedidos = [NOTA];
  render(<App />);
  await esperarArquivo('C: / Notas / Notas / nota.md');
}

describe('o Leaf instalado', () => {
  it('dado um .md aberto com dois cliques, então ele aparece com o endereço completo, e salvar grava nele', async () => {
    await abrirComANota();
    expect(textoDoEditor()).toBe('texto');
    digitar('x');
    noMenu('Salvar (Ctrl+S)');
    await waitFor(() => expect(windows.disco[NOTA]).toBe('xtexto'));
  });

  it('dado um .txt aberto com dois cliques, então ele abre com o nome inteiro, e salvar só muda o que escrevi', async () => {
    windows.disco['C:\\lista.txt'] = 'pão\r\nleite';
    windows.pedidos = ['C:\\lista.txt'];
    render(<App />);
    await esperarArquivo('C: / lista.txt');
    expect(nomesDasAbas()).toContain('lista.txt');
    digitar('- ');
    tecla('s');
    await waitFor(() => expect(windows.disco['C:\\lista.txt']).toBe('- pão\r\nleite'));
  });

  it('dado o Leaf já aberto, quando abro outro arquivo e depois o mesmo de novo, então há uma aba só para cada', async () => {
    await abrirComANota();
    windows.disco['C:\\outra.md'] = 'outro';
    windows.pedidos = ['C:\\outra.md'];
    await act(() => emit('ha-arquivos-pedidos'));
    await esperarArquivo('C: / outra.md');
    windows.pedidos = [NOTA.toUpperCase()];
    windows.disco[NOTA.toUpperCase()] = 'texto';
    await act(() => emit('ha-arquivos-pedidos'));
    await esperarArquivo('C: / Notas / Notas / nota.md');
    expect(nomesDasAbas()).toEqual(['Bem-vindo ao Leaf', 'nota.md', 'outra.md']);
  });

  it('dado o seletor do Windows, quando escolho, então abre; quando desisto, então nada muda', async () => {
    render(<App />);
    await act(async () => noMenu('Abrir arquivo (Ctrl+O)'));
    expect(endereco()).toBe('Leaf / Bem-vindo ao Leaf');
    expect(screen.queryByRole('dialog')).toBeNull();
    windows.escolha = NOTA;
    noMenu('Abrir arquivo (Ctrl+O)');
    await esperarArquivo('C: / Notas / Notas / nota.md');
  });

  it('dado um arquivo que sumiu, quando o Windows o pede, então o Leaf avisa', async () => {
    windows.pedidos = ['C:\\sumiu.md'];
    render(<App />);
    await waitFor(() => expect(screen.getByRole('dialog').textContent).toContain('Não foi possível abrir'));
  });

  it('dado nada por salvar, quando fecho a janela, então ela fecha sem perguntar', async () => {
    await abrirComANota();
    await fecharJanela();
    await waitFor(() => expect(windows.fechou).toBe(true));
  });

  it('dadas duas abas com mudanças, quando fecho a janela e cancelo na segunda, então nada fecha nem se perde', async () => {
    await abrirComANota();
    digitar('x');
    botao('Novo documento');
    await waitFor(() => expect(endereco()).toBe('Ainda sem arquivo / Documento sem título'));
    fireEvent.change(screen.getByRole('textbox', { name: 'Título do documento' }), { target: { value: 'Ata' } });

    await fecharJanela();
    await waitFor(() => expect(screen.getByRole('dialog').textContent).toContain('"nota.md"'));
    botao('Não salvar');
    await waitFor(() => expect(screen.getByRole('dialog').textContent).toContain('"Ata"'));
    botao('Cancelar');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(windows.fechou).toBe(false);
    expect(screen.getByRole('button', { name: 'nota.md, não salvo' })).toBeTruthy();
    expect(windows.disco[NOTA]).toBe('texto');
  });

  it('dada uma aba com mudanças, quando fecho a janela e mando salvar, então grava e fecha', async () => {
    await abrirComANota();
    digitar('x');
    await fecharJanela();
    await waitFor(() => expect(screen.getByRole('dialog')).toBeTruthy());
    botao('Salvar');
    await waitFor(() => expect(windows.fechou).toBe(true));
    expect(windows.disco[NOTA]).toBe('xtexto');
  });
});

describe('os atalhos das abas', () => {
  /** Três abas: as boas-vindas, "Um" e "Dois", com a última à vista. */
  async function abrirTres() {
    render(<App />);
    for (const titulo of ['Um', 'Dois']) {
      tecla('t');
      await waitFor(() => expect(aVista()).toBe('Documento sem título'));
      escreverTitulo(titulo);
      await waitFor(() => expect(editorNaTela()).toBeTruthy());
    }
    expect(nomesDasAbas()).toEqual(['Bem-vindo ao Leaf', 'Um, não salvo', 'Dois, não salvo']);
  }

  it('dadas três abas, então Ctrl+Tab e os números trocam de aba, dando a volta', async () => {
    await abrirTres();
    const depoisDe = async (key: string, mais?: object) => { tecla(key, mais); await waitFor(() => expect(editorNaTela()).toBeTruthy()); return aVista(); };
    expect(await depoisDe('Tab')).toBe('Bem-vindo ao Leaf');
    expect(await depoisDe('Tab', SHIFT)).toBe('Dois, não salvo');
    expect(await depoisDe('2')).toBe('Um, não salvo');
    expect(await depoisDe('9')).toBe('Dois, não salvo');
    expect(await depoisDe('7')).toBe('Dois, não salvo');
  });

  it('dada uma aba fechada sem salvar, quando aperto Ctrl+Shift+T, então ela volta com o que tinha', async () => {
    await abrirTres();
    tecla('w');
    await waitFor(() => expect(screen.getByRole('dialog')).toBeTruthy());
    tecla('Tab');
    expect(aVista()).toBe('Dois, não salvo');   // com a pergunta na tela, os atalhos esperam
    botao('Não salvar');
    await waitFor(() => expect(nomesDasAbas()).toEqual(['Bem-vindo ao Leaf', 'Um, não salvo']));
    await waitFor(() => expect(editorNaTela()).toBeTruthy());
    tecla('T', SHIFT);
    await waitFor(() => expect(nomesDasAbas()).toEqual(['Bem-vindo ao Leaf', 'Um, não salvo', 'Dois, não salvo']));
  });

  it('dado um arquivo salvo e fechado, quando o reabro, então vem como está no disco agora', async () => {
    await abrirComANota();
    tecla('w');
    await waitFor(() => expect(nomesDasAbas()).toEqual(['Bem-vindo ao Leaf']));
    windows.disco[NOTA] = 'mudou';
    await waitFor(() => expect(editorNaTela()).toBeTruthy());
    tecla('T', SHIFT);
    await esperarArquivo('C: / Notas / Notas / nota.md');
    expect(textoDoEditor()).toBe('mudou');
  });

  it('dada uma aba, quando a mudo de lugar pelo teclado ou arrastando, então a ordem muda', async () => {
    await abrirTres();
    tecla('PageUp', SHIFT);
    expect(nomesDasAbas()).toEqual(['Bem-vindo ao Leaf', 'Dois, não salvo', 'Um, não salvo']);
    const caixa = (nome: string) => abas().getByRole('button', { name: nome }).parentElement!;
    const dataTransfer = { setData: () => {} };
    fireEvent.dragStart(caixa('Bem-vindo ao Leaf'), { dataTransfer });
    const sobre = new MouseEvent('dragover', { bubbles: true, cancelable: true, clientX: 1 });   // depois do meio: no jsdom, tudo mede zero
    fireEvent(caixa('Um, não salvo'), sobre);
    expect(nomesDasAbas()).toEqual(['Dois, não salvo', 'Um, não salvo', 'Bem-vindo ao Leaf']);
  });

  it('dado o botão direito numa aba, quando fecho as outras e cancelo no meio, então nenhuma fecha', async () => {
    await abrirTres();
    noMenuDaAba('Bem-vindo ao Leaf', 'Fechar as outras');
    await waitFor(() => expect(screen.getByRole('dialog').textContent).toContain('"Um"'));
    botao('Não salvar');
    await waitFor(() => expect(screen.getByRole('dialog').textContent).toContain('"Dois"'));
    botao('Cancelar');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(nomesDasAbas()).toHaveLength(3);
  });

  it('dada a setinha, então ela lista os documentos, e escolher um o mostra', async () => {
    await abrirTres();
    const lista = document.getElementById(screen.getByRole('button', { name: 'Ver os documentos abertos' }).getAttribute('popovertarget')!)!;
    const itens = within(lista).getAllByRole('button', { hidden: true });
    expect(itens.map(i => i.textContent)).toEqual(['Bem-vindo ao Leaf', 'Um (não salvo)', 'Dois (não salvo)']);
    fireEvent.click(itens[1]);
    expect(aVista()).toBe('Um, não salvo');
  });

  it('dadas as teclas de recarregar, então elas não chegam ao navegador', () => {
    render(<App />);
    expect(tecla('F5', { ctrlKey: false })).toBe(false);
    expect(tecla('r')).toBe(false);
  });
});

describe('as janelas', () => {
  it('dado Ctrl+N, então abre outra janela, em branco', () => {
    render(<App />);
    tecla('n');
    expect(windows.janelas).toEqual([null]);
  });

  it('dada uma aba com mudanças, quando a levo para outra janela, então vai inteira e sai desta', async () => {
    await abrirComANota();
    digitar('x');
    noMenuDaAba('nota.md, não salvo', 'Levar para uma nova janela');
    await waitFor(() => expect(nomesDasAbas()).toEqual(['Bem-vindo ao Leaf']));
    cleanup();

    Object.assign(window, { janelaNova: { aba: JSON.parse(JSON.stringify(windows.janelas[0])) } });
    render(<App />);
    await esperarArquivo('C: / Notas / Notas / nota.md');
    expect(nomesDasAbas()).toEqual(['nota.md, não salvo']);
    expect(textoDoEditor()).toBe('xtexto');
    tecla('s');
    await waitFor(() => expect(windows.disco[NOTA]).toBe('xtexto'));
  });

  it('dada outra janela já aberta, quando levo uma aba para ela pelo menu, então vai com o que não foi salvo e sai desta', async () => {
    windows.outras = [['janela-0', 'Ata - Leaf']];
    await abrirComANota();
    digitar('x');
    noMenuDaAba('nota.md, não salvo', 'Levar para a janela "Ata"');
    await waitFor(() => expect(nomesDasAbas()).toEqual(['Bem-vindo ao Leaf']));
    expect(windows.levadas).toMatchObject([{ destino: 'janela-0', aba: { nome: 'nota.md', caminho: NOTA, documento: { texto: 'xtexto' } } }]);
    expect(windows.fechou).toBe(false);
  });

  it('dada a única aba da janela, quando a levo para outra já aberta, então esta janela se fecha', async () => {
    windows.outras = [['janela-0', 'Ata - Leaf']];
    render(<App />);
    await act(async () => {});
    noMenuDaAba('Bem-vindo ao Leaf', 'Levar para a janela "Ata"');
    await waitFor(() => expect(windows.fechou).toBe(true));
    expect(windows.levadas).toHaveLength(1);
  });

  it('dada uma aba solta aqui por outra janela, então ela aparece à vista, com o que não foi salvo', async () => {
    await abrirComANota();
    digitar('x');
    noMenuDaAba('nota.md, não salvo', 'Levar para uma nova janela');
    await waitFor(() => expect(windows.janelas).toHaveLength(1));
    windows.chegadas = JSON.parse(JSON.stringify(windows.janelas));
    await act(() => emit('ha-arquivos-pedidos'));
    await esperarArquivo('C: / Notas / Notas / nota.md');
    expect(nomesDasAbas()).toEqual(['Bem-vindo ao Leaf', 'nota.md, não salvo']);
    expect(textoDoEditor()).toBe('xtexto');
  });

  it('dado o pedido de outra janela, quando ela quer uma aba daqui, então a aba vai', async () => {
    await abrirComANota();
    await act(() => emit('pedir-aba', { numero: 1, destino: 'janela-0' }));
    await waitFor(() => expect(windows.levadas).toHaveLength(1));
    expect(nomesDasAbas()).toEqual(['Bem-vindo ao Leaf']);
  });

  it('dado um arquivo aberto em outra janela, quando o abro, então ele não abre de novo aqui', async () => {
    windows.emOutra = [NOTA];
    windows.escolha = NOTA;
    render(<App />);
    await act(async () => noMenu('Abrir arquivo (Ctrl+O)'));
    await act(async () => {});
    expect(nomesDasAbas()).toEqual(['Bem-vindo ao Leaf']);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('dado um arquivo aberto e depois fechado, então a casca fica sabendo das duas coisas', async () => {
    await abrirComANota();
    expect(windows.informados).toEqual([NOTA]);
    tecla('w');
    await waitFor(() => expect(windows.informados).toEqual([]));
  });

  it('dado um tema escolhido em outra janela, então esta muda junto', () => {
    render(<App />);
    localStorage.setItem('leaf-tema', 'escuro');
    act(() => { window.dispatchEvent(new Event('storage')); });
    expect(document.documentElement.dataset.tema).toBe('escuro');
    localStorage.clear();
  });
});

describe('o zoom', () => {
  it('dadas as teclas e a roda com Ctrl, então a tela inteira cresce e diminui, e fica assim na próxima vez', async () => {
    render(<App />);
    tecla('=');
    tecla('+', SHIFT);
    await waitFor(() => expect(windows.zoom).toBe(1.25));
    fireEvent.wheel(document.body, { ctrlKey: true, deltaY: 100 });
    await waitFor(() => expect(windows.zoom).toBe(1.1));
    cleanup();
    windows.zoom = 1;
    render(<App />);
    await waitFor(() => expect(windows.zoom).toBe(1.1));
    botao('Zoom de 110%');
    await waitFor(() => expect(windows.zoom).toBe(1));
    expect(screen.queryByRole('button', { name: /^Zoom/ })).toBeNull();
  });
});

describe('renomear, mover e os recentes', () => {
  const renomearPara = (value: string) => {
    fireEvent.change(screen.getByRole('textbox', { name: 'Nome do arquivo' }), { target: { value } });
    botao('Renomear');
  };

  it('dado o arquivo aberto, quando o renomeio com F2, então a aba e o endereço mudam e salvar grava no nome novo', async () => {
    await abrirComANota();
    tecla('F2', { ctrlKey: false });
    expect(screen.getByRole<HTMLInputElement>('textbox', { name: 'Nome do arquivo' }).value).toBe('nota');
    renomearPara('ata');
    await esperarArquivo('C: / Notas / Notas / ata.md');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(NOTA in windows.disco).toBe(false);
    digitar('x');
    tecla('s');
    await waitFor(() => expect(windows.disco['C:\\Notas\\Notas\\ata.md']).toBe('xtexto'));
  });

  it('dado um nome que não vale ou já existe, quando renomeio, então a janela diz por quê e nada muda', async () => {
    windows.disco['C:\\Notas\\Notas\\outra.md'] = 'outra';
    await abrirComANota();
    noMenuDaAba('nota.md', 'Renomear (F2)');
    renomearPara('a?b');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('não pode ter'));
    renomearPara('outra');
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Já há um arquivo'));
    botao('Cancelar');
    expect(windows.disco['C:\\Notas\\Notas\\outra.md']).toBe('outra');
    expect(endereco()).toContain('nota.md');
  });

  it('quando movo para outra pasta, então o arquivo vai e a aba acompanha; se lá já há um, avisa', async () => {
    await abrirComANota();
    windows.escolha = 'D:\\Guardados';
    noMenuDaAba('nota.md', 'Mover para outra pasta');
    await esperarArquivo('D: / Guardados / nota.md');
    windows.disco[NOTA] = 'outra';
    windows.escolha = NOTA.slice(0, NOTA.lastIndexOf('\\'));
    noMenuDaAba('nota.md', 'Mover para outra pasta');
    expect((await screen.findByRole('dialog')).textContent).toContain('Já há um arquivo');
    expect(windows.disco[NOTA]).toBe('outra');
  });

  it('dados arquivos recentes, quando escolho um, então ele abre; e dá para limpar a lista', async () => {
    windows.recentes = [NOTA];
    render(<App />);
    tecla('O', SHIFT);
    fireEvent.click(await screen.findByRole('button', { name: /nota\.md/ }));
    await esperarArquivo('C: / Notas / Notas / nota.md');
    noMenu('Arquivos recentes (Ctrl+Shift+O)');
    fireEvent.click(await screen.findByRole('button', { name: 'Limpar a lista' }));
    await screen.findByText(/aparecem aqui/);
    expect(windows.recentes).toEqual([]);
  });
});

describe('exportar e imprimir', () => {
  it('dado o documento, quando exporto em PDF, então vai a folha dele, e ela sai da página depois', async () => {
    await abrirComANota();
    windows.escolha = 'C:\\nota.pdf';
    noMenu('Exportar em PDF');
    await waitFor(() => expect(windows.disco['C:\\nota.pdf']).toContain('<p>texto</p>'));
    await waitFor(() => expect(document.querySelector('.folha')).toBeNull());
    expect(endereco()).toContain('nota.md');
  });

  it('dado um PDF aberto em outro programa, quando exporto por cima dele, então o Leaf avisa', async () => {
    await abrirComANota();
    windows.escolha = 'C:\\preso.pdf';
    windows.presos = ['C:\\preso.pdf'];
    noMenu('Exportar em PDF');
    expect((await screen.findByRole('dialog')).textContent).toContain('Não foi possível exportar');
    expect(document.querySelector('.folha')).toBeNull();
  });

  it('quando exporto em HTML, então o arquivo é uma página completa, com o estilo', async () => {
    await abrirComANota();
    windows.escolha = 'C:\\nota.html';
    noMenu('Exportar em HTML');
    await waitFor(() => expect(windows.disco['C:\\nota.html']).toMatch(/^<!DOCTYPE html>[\s\S]*<p>texto<\/p>/));
  });

  it('quando aperto Ctrl+P, então a folha vai para a impressora e some depois', async () => {
    await abrirComANota();
    let impressa = '';
    window.print = () => { impressa = document.querySelector('.folha')!.innerHTML; };
    tecla('p');
    expect(impressa).toContain('<p>texto</p>');
    window.dispatchEvent(new Event('afterprint'));
    expect(document.querySelector('.folha')).toBeNull();
  });
});

describe('a versão nova', () => {
  it('dada uma versão nova já baixada, então o pé da tela avisa que ela se instala ao fechar', async () => {
    windows.versaoNova = () => '9.9.9';
    render(<App />);
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Leaf 9.9.9 pronto'));
  });

  it('dado que não há internet, então nada aparece', async () => {
    windows.versaoNova = () => { throw new Error('sem internet'); };
    render(<App />);
    await act(async () => {});
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('o Leaf no navegador', () => {
  it('dado que as teclas das abas são do navegador, então o Leaf não as pega nem mostra os botões da janela', () => {
    Reflect.deleteProperty(globalThis, 'isTauri');
    render(<App />);
    expect(tecla('t')).toBe(true);
    expect(tecla('F5', { ctrlKey: false })).toBe(true);
    expect(screen.queryByRole('group', { name: 'Janela' })).toBeNull();
  });
});
