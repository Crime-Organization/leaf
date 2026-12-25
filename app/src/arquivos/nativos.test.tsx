import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { emit } from '@tauri-apps/api/event';
import { clearMocks, mockIPC, mockWindows } from '@tauri-apps/api/mocks';
import App from '../App';
import { digitar, editorNaTela, textoDoEditor } from '../testes/editorNaTela';
import { simularJanelas } from '../testes/janelas';

const NOTA = 'C:\\Notas\\Notas\\nota.md';

/** O Windows de mentira: os arquivos, o que a pessoa responde nos seletores e o que ela abriu com dois cliques. */
let windows: { disco: Record<string, string>; escolha: string | null; pedidos: string[]; fechou: boolean };

beforeAll(simularJanelas);
beforeEach(() => {
  windows = { disco: { [NOTA]: 'texto' }, escolha: null, pedidos: [], fechou: false };
  const comandos: Record<string, (dados: Record<string, string>) => unknown> = {
    escolher_para_abrir: () => windows.escolha,
    escolher_para_salvar: () => windows.escolha,
    arquivos_pedidos: () => windows.pedidos.splice(0),
    ler_arquivo: ({ caminho }) => {
      if (!(caminho in windows.disco)) throw new Error('sumiu');
      return new TextEncoder().encode(windows.disco[caminho]).buffer;
    },
    gravar_arquivo: ({ caminho, conteudo }) => { windows.disco[caminho] = conteudo; },
    'plugin:window|destroy': () => { windows.fechou = true; }
  };
  mockWindows('main');
  mockIPC((comando, dados) => comandos[comando]?.(dados as Record<string, string>), { shouldMockEvents: true });
  Object.assign(globalThis, { isTauri: true });
});
afterEach(async () => {
  cleanup();
  await new Promise(pronto => setTimeout(pronto));   // o Leaf para de ouvir a janela um instante depois de sair
  clearMocks();
  Reflect.deleteProperty(globalThis, 'isTauri');
});

const botao = (nome: string) => fireEvent.click(screen.getByRole('button', { name: nome }));
const noMenu = (nome: string) => fireEvent.click(screen.getByRole('button', { name: nome, hidden: true }));
const endereco = () => screen.getByRole('group', { name: 'Endereço do arquivo' }).textContent;
const esperarArquivo = (final: string) =>
  waitFor(() => {
    expect(endereco()).toBe(final);
    expect(editorNaTela()).toBeTruthy();
  });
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
    expect(screen.getAllByRole('button', { name: /^Fechar / })).toHaveLength(3);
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
