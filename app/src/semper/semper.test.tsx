import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { clearMocks, mockIPC, mockWindows } from '@tauri-apps/api/mocks';
import { version } from '../../package.json';
import App from '../App';
import type { Anotacao } from '../regras/anotacao';
import { digitar, editorNaTela, textoDoEditor } from '../testes/editorNaTela';
import { simularJanelas } from '../testes/janelas';

/** Um SEMPER de mentira: a conta e as anotações. */
const la = vi.hoisted(() => ({
  entrada: 'fora', avisar: () => {}, soLeitura: false, anotacoes: [] as Anotacao[], semInternet: false, relogio: 0
}));
vi.mock('./banco', () => {
  const responder = <T,>(valor: () => T) => async () => {
    if (la.semInternet) throw new Error('Sem conexão com o SEMPER. Confira a internet.');
    return valor();
  };
  const achar = (id: string) => la.anotacoes.find(a => a.id === id);
  const mudar = (id: string, mudanca: Partial<Anotacao>) => {
    if (la.soLeitura) return null;
    return { ...Object.assign(achar(id)!, mudanca, { atualizado_em: String(++la.relogio) }) };
  };
  return {
    conferirConta: async () => ({ entrada: la.entrada, email: la.entrada === 'dentro' ? 'ana@local.test' : '' }),
    aoMudarConta: (avisar: () => void) => {
      la.avisar = avisar;
      avisar();
      return () => {};
    },
    entrar: async (_: string, senha: string) => {
      if (senha !== 'certa') throw new Error('E-mail ou senha incorretos.');
      la.entrada = 'codigo';
    },
    confirmarCodigo: async () => { la.entrada = 'dentro'; },
    sair: async () => { la.entrada = 'fora'; },
    listar: responder(() => ({
      pastas: [{ id: 'p1', nome: 'Escritório', pasta_mae_id: null }, { id: 'p2', nome: 'Modelos', pasta_mae_id: 'p1' }],
      anotacoes: la.anotacoes.map(({ id, titulo, pasta_id }) => ({ id, titulo, pasta_id }))
    })),
    obter: (id: string) => responder(() => { const a = achar(id); return a ? { ...a } : null; })(),
    criar: (nova: Omit<Anotacao, 'atualizado_em'>) => responder(() => { la.anotacoes.push({ ...nova, atualizado_em: String(++la.relogio) }); return { ...la.anotacoes.at(-1)! }; })(),
    gravar: (id: string, mudanca: Partial<Anotacao>, lidaEm: string) => responder(() => (achar(id)?.atualizado_em === lidaEm ? mudar(id, mudanca) : null))(),
    porNaPasta: (id: string, pasta_id: string | null) => responder(() => mudar(id, { pasta_id }) !== null)()
  };
});

/** O que foi para as cópias automáticas deste computador, e se a janela fechou. */
let copias: string[];
let fechou: boolean;

beforeAll(simularJanelas);
beforeEach(() => {
  Object.assign(la, { entrada: 'dentro', soLeitura: false, semInternet: false, relogio: 1, anotacoes: [
    { id: 'a1', titulo: 'Contestação', texto: 'texto de lá', pasta_id: 'p2', atualizado_em: '1' },
    { id: 'a2', titulo: 'Solta', texto: '', pasta_id: null, atualizado_em: '1' }
  ] });
  copias = [];
  fechou = false;
  localStorage.setItem('leaf-versao-vista', version);   // sem as boas-vindas
  mockWindows('main');
  const comandos: Record<string, (dados: Record<string, string>) => unknown> = {
    arquivos_pedidos: () => [], outras_janelas: () => [], abas_chegadas: () => [], arquivos_recentes: () => [], versao_nova: () => null,
    copias_situacao: () => ({ pasta: 'C:\\copias', foraDoAr: false, chaveSalva: true, ilegiveis: 0, copias: [] }),
    copia_ler: () => null,
    copia_gravar: ({ conteudo }) => { copias.push(conteudo); return true; },
    'plugin:window|is_maximized': () => false,
    'plugin:window|destroy': () => { fechou = true; }
  };
  mockIPC((comando, dados) => comandos[comando]?.(dados as Record<string, string>), { shouldMockEvents: true });
  Object.assign(globalThis, { isTauri: true });
});
afterEach(async () => {
  cleanup();
  localStorage.clear();
  await new Promise(pronto => setTimeout(pronto));
  clearMocks();
  Reflect.deleteProperty(globalThis, 'isTauri');
});

const botao = (nome: string | RegExp) => fireEvent.click(screen.getByRole('button', { name: nome }));
const noMenu = async (nome: string | RegExp) => fireEvent.click(await screen.findByRole('button', { name: nome, hidden: true }));
const abas = () => Array.from(document.querySelectorAll('.aba-nome'), a => a.getAttribute('aria-label'));
const arvore = () => screen.findByRole('navigation', { name: 'Pastas do SEMPER' });
const endereco = () => screen.getByRole('group', { name: 'Endereço do arquivo' }).textContent;
const salvar = () => fireEvent.keyDown(window, { key: 's', ctrlKey: true });
const escrever = (texto: string) => {
  act(() => editorNaTela().dispatch({ selection: { anchor: 0 } }));
  digitar(texto);
};
const janela = (nome: string) => screen.findByRole('dialog', { name: nome });
/** Abre o Leaf já com a conta ligada e a anotação "Contestação" numa aba. */
async function comAContestacao() {
  render(<App />);
  await arvore();
  fireEvent.click(await screen.findByRole('button', { name: 'Escritório' }));
  botao('Modelos');
  botao('Contestação');
  await waitFor(() => expect(endereco()).toBe('SEMPER / Escritório / Modelos / Contestação'));
  await waitFor(() => expect(textoDoEditor()).toBe('texto de lá'));   // o editor aparece um instante depois
}

describe('a conta do SEMPER', () => {
  it('dado o Leaf sem conta, quando entro com a senha e o código, então as pastas aparecem, e a senha errada é explicada', async () => {
    la.entrada = 'fora';
    render(<App />);
    await noMenu('Entrar no SEMPER');
    expect(screen.queryByRole('navigation', { name: 'Pastas do SEMPER' })).toBeNull();
    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'ana@local.test' } });
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'errada' } });
    botao('Entrar');
    await screen.findByText('E-mail ou senha incorretos.');
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'certa' } });
    botao('Entrar');
    fireEvent.change(await screen.findByLabelText('Código do aplicativo autenticador'), { target: { value: '123456' } });
    botao('Confirmar');
    expect(within(await arvore()).getByText('SEMPER')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('dada uma anotação aberta, quando saio da conta, então ela sai da tela junto com as pastas e não volta com o reabrir', async () => {
    await comAContestacao();
    await noMenu('Sair do SEMPER (ana@local.test)');
    await waitFor(() => expect(screen.queryByRole('navigation', { name: 'Pastas do SEMPER' })).toBeNull());
    expect(abas()).toEqual(['Documento sem título']);
    fireEvent.keyDown(window, { key: 't', ctrlKey: true, shiftKey: true });
    expect(abas()).toEqual(['Documento sem título']);
  });

  it('dada a conta que caiu sozinha, então some o que estava salvo e fica o que ainda não foi', async () => {
    await comAContestacao();
    escrever('meu ');
    botao('Solta');
    await waitFor(() => expect(abas()).toContain('Solta'));
    la.entrada = 'fora';
    act(() => la.avisar());
    await waitFor(() => expect(abas()).toEqual(['Contestação, não salvo']));
  });
});

describe('as pastas do SEMPER', () => {
  it('dada a anotação já aberta, quando a escolho de novo, então vai à mesma aba e traz o que mudou lá', async () => {
    await comAContestacao();
    expect(within(await arvore()).getByRole('button', { name: 'Contestação', current: 'page' })).toBeTruthy();
    Object.assign(la.anotacoes[0], { texto: 'mudado lá', atualizado_em: '9' });
    fireEvent.click(within(await arvore()).getByRole('button', { name: 'Contestação' }));
    await waitFor(() => expect(textoDoEditor()).toBe('mudado lá'));
    expect(abas()).toEqual(['Contestação']);
  });

  it('dada uma pasta, quando crio nela, então a anotação só existe no SEMPER depois de salvar, e com título', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Nova anotação em Escritório' }));
    escrever('corpo');
    salvar();
    within(await janela('Não foi possível salvar')).getByText(/toda anotação tem um título/);
    await act(async () => botao('Cancelar'));
    expect(la.anotacoes).toHaveLength(2);
    const titulos = screen.getAllByLabelText('Título do documento');
    fireEvent.change(titulos.at(-1)!, { target: { value: 'Nova peça ' } });
    salvar();
    await waitFor(() => expect(la.anotacoes[2]).toMatchObject({ titulo: 'Nova peça', texto: 'corpo', pasta_id: 'p1' }));
    escrever('mais ');
    salvar();
    await waitFor(() => expect(la.anotacoes[2].texto).toBe('mais corpo'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(la.anotacoes).toHaveLength(3);
  });

  it('dada uma anotação, quando a movo, então ela muda de pasta lá e no endereço', async () => {
    await comAContestacao();
    fireEvent.contextMenu(document.querySelector('.aba.ativa')!);
    await noMenu('Mover para outra pasta');
    fireEvent.change(screen.getByLabelText('Pasta do SEMPER'), { target: { value: 'p1' } });
    botao('Mover');
    await waitFor(() => expect(endereco()).toBe('SEMPER / Escritório / Contestação'));
    expect(la.anotacoes[0].pasta_id).toBe('p1');
  });

  it('dado o Leaf sem internet, então a barra explica, e o que se escreve não se perde ao salvar', async () => {
    await comAContestacao();
    la.semInternet = true;
    escrever('meu ');
    salvar();
    within(await janela('Não foi possível salvar')).getByText(/Sem conexão com o SEMPER.*continua aqui/);
    botao('Cancelar');
    expect(abas()).toEqual(['Contestação, não salvo']);
    botao('Ler de novo as pastas');
    expect((await within(await arvore()).findByRole('alert')).textContent).toContain('Sem conexão');
  });
});

describe('salvar no SEMPER', () => {
  it('dada uma mudança minha, quando salvo, então ela vai para o SEMPER e nada vai para as cópias deste computador', async () => {
    await comAContestacao();
    escrever('meu ');
    act(() => { window.dispatchEvent(new Event('blur')); });   // é quando as cópias se guardam
    salvar();
    await waitFor(() => expect(la.anotacoes[0].texto).toBe('meu texto de lá'));
    await waitFor(() => expect(abas()).toEqual(['Contestação']));
    escrever('e mais ');
    botao(/^Fechar Contestação/);
    expect((await janela('Salvar antes de fechar?')).textContent).not.toContain('recuperar');
    botao('Não salvar');
    await waitFor(() => expect(abas()).toEqual(['Documento sem título']));
    expect(copias).toEqual([]);
  });

  it.each([
    ['Usar a minha', 'meu texto de lá', 'meu texto de lá'],
    ['Usar a do SEMPER', 'de outra pessoa', 'de outra pessoa']
  ])('dado que outra pessoa mudou o mesmo texto, quando respondo "%s", então é a que fica', async (resposta, noSemper, naTela) => {
    await comAContestacao();
    escrever('meu ');
    Object.assign(la.anotacoes[0], { texto: 'de outra pessoa', atualizado_em: '9' });
    salvar();
    await janela('A anotação mudou no SEMPER');
    expect(la.anotacoes[0].texto).toBe('de outra pessoa');
    botao(resposta);
    await waitFor(() => expect(abas()).toEqual(['Contestação']));
    expect([la.anotacoes[0].texto, textoDoEditor()]).toEqual([noSemper, naTela]);
  });

  it('dado que lá só mudou a etiqueta, quando salvo, então não pergunta nada', async () => {
    await comAContestacao();
    escrever('meu ');
    la.anotacoes[0].atualizado_em = '9';
    salvar();
    await waitFor(() => expect(la.anotacoes[0].texto).toBe('meu texto de lá'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('dada uma anotação que só posso ler, quando salvo, então diz isso e o texto continua na tela', async () => {
    await comAContestacao();
    la.soLeitura = true;
    escrever('meu ');
    salvar();
    within(await janela('Não foi possível salvar')).getByText(/pode ler esta anotação, mas não alterar/);
    expect(textoDoEditor()).toBe('meu texto de lá');
  });

  it('dada uma mudança por salvar no SEMPER, quando fecho o Leaf, então pergunta por ela antes', async () => {
    await comAContestacao();
    escrever('meu ');
    const { emit } = await import('@tauri-apps/api/event');
    await act(() => emit('tauri://close-requested'));
    await janela('Salvar antes de fechar?');
    expect(fechou).toBe(false);
    botao('Salvar');
    await waitFor(() => expect(fechou).toBe(true));
    expect(la.anotacoes[0].texto).toBe('meu texto de lá');
  });
});
