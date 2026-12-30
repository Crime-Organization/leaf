import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { clearMocks, mockIPC, mockWindows } from '@tauri-apps/api/mocks';
import { version } from '../../package.json';
import App from '../App';
import type { Anotacao } from '../regras/anotacao';
import type { Ficha } from '../regras/guardada';
import { digitar, editorNaTela, textoDoEditor } from '../testes/editorNaTela';
import { simularJanelas } from '../testes/janelas';

/** Um SEMPER de mentira: a conta e as anotações. */
const la = vi.hoisted(() => ({
  entrada: 'fora', avisar: () => {}, soLeitura: false, anotacoes: [] as Anotacao[], semInternet: false, perdeResposta: false, relogio: 0
}));
vi.mock('./banco', () => {
  class FalhaQuePassa extends Error {
    semConexao = true;
  }
  const semConexao = () => new FalhaQuePassa('Sem conexão com o SEMPER. Confira a internet.');
  const responder = <T,>(valor: () => T) => async () => {
    if (la.semInternet) throw semConexao();
    return valor();
  };
  /** Grava, mas a resposta pode se perder no caminho. */
  const gravando = <T,>(valor: () => T) => responder(() => {
    const feito = valor();
    if (la.perdeResposta) throw semConexao();
    return feito;
  });
  const achar = (id: string) => la.anotacoes.find(a => a.id === id);
  const mudar = (id: string, mudanca: Partial<Anotacao>) => {
    if (la.soLeitura) return null;
    return { ...Object.assign(achar(id)!, mudanca, { atualizado_em: String(++la.relogio) }) };
  };
  return {
    FalhaQuePassa,
    conferirConta: async () => ({ entrada: la.entrada, email: la.entrada === 'dentro' ? 'ana@local.test' : '', id: 'ana' }),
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
      anotacoes: la.anotacoes.map(({ id, titulo, pasta_id, atualizado_em }) => ({ id, titulo, pasta_id, atualizado_em }))
    })),
    obter: (id: string) => responder(() => { const a = achar(id); return a ? { ...a } : null; })(),
    obterVarias: (ids: string[]) => responder(() => la.anotacoes.filter(a => ids.includes(a.id)).map(a => ({ ...a })))(),
    criar: (nova: Omit<Anotacao, 'atualizado_em' | 'codigo'>) => gravando(() => { la.anotacoes.push({ ...nova, codigo: 'NOVA', atualizado_em: String(++la.relogio) }); return { ...la.anotacoes.at(-1)! }; })(),
    gravar: (id: string, mudanca: Partial<Anotacao>, lidaEm: string) => gravando(() => (achar(id)?.atualizado_em === lidaEm ? mudar(id, mudanca) : null))(),
    porNaPasta: (id: string, pasta_id: string | null) => responder(() => mudar(id, { pasta_id }) !== null)()
  };
});

/** A pasta deste computador, como a casca a guarda (src-tauri/src/guardadas.rs, que tem os próprios testes). */
interface Guarda { pasta: string; pin: string; dono: string; email: string; aberta: boolean; restantes: number; vencida: boolean; ate: number }
let guarda: Guarda | null;
let fichas: Map<string, Ficha>;
const abertas = () => {
  if (!guarda?.aberta) throw 'guarda-fechada';
  return fichas;
};
const daGuarda: Record<string, (dados: never) => unknown> = {
  guardadas_situacao: () => guarda && { ...guarda },
  guardadas_pasta_sugerida: () => 'C:\\SEMPER',
  guardadas_comecar: (dados: Pick<Guarda, 'pasta' | 'pin' | 'dono' | 'email'>) => { guarda = { ...dados, aberta: true, restantes: 5, vencida: false, ate: 1_800_000_000 }; },
  guardadas_desbloquear: ({ pin }: { pin: string }) => {
    guarda!.aberta = pin === guarda!.pin;
    guarda!.restantes = guarda!.aberta ? 5 : guarda!.restantes - 1;
    return guarda!.aberta;
  },
  guardadas_ligou: ({ dono }: { dono: string }) => (guarda!.aberta = dono === guarda!.dono),
  guardadas_trancar: () => { guarda!.aberta = false; },
  guardadas_esquecer: () => { guarda = null; fichas.clear(); },
  guardadas_listar: () => [[...abertas().values()].map(({ texto: _, escrito, ...f }) => ({ ...f, ...(escrito && { escrito: { titulo: escrito.titulo } }) })), []],
  guardada_ler: ({ id }: { id: string }) => abertas().get(id) ?? null,
  guardada_gravar: ({ ficha }: { ficha: Ficha }) => { abertas().set(ficha.id, structuredClone(ficha)); },
  guardada_tirar: ({ id }: { id: string }) => { abertas().delete(id); }
};

/** O que foi para as cópias automáticas deste computador, e se a janela fechou. */
let copias: string[];
let fechou: boolean;

beforeAll(simularJanelas);
beforeEach(() => {
  Object.assign(la, { entrada: 'dentro', soLeitura: false, semInternet: false, perdeResposta: false, relogio: 1, anotacoes: [
    { id: 'a1', titulo: 'Contestação', codigo: 'AAA', texto: 'texto de lá', pasta_id: 'p2', atualizado_em: '1' },
    { id: 'a2', titulo: 'Solta', codigo: 'BBB', texto: '', pasta_id: null, atualizado_em: '1' }
  ] });
  guarda = null;
  fichas = new Map();
  copias = [];
  fechou = false;
  localStorage.setItem('leaf-versao-vista', version);   // sem as boas-vindas
  mockWindows('main');
  const comandos: Record<string, (dados: Record<string, string>) => unknown> = {
    ...(daGuarda as object),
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
/** O Leaf salva sozinho depois de uma pausa ou, sem esperar por ela, quando a pessoa sai da janela. */
const sairDaJanela = () => act(async () => { window.dispatchEvent(new Event('blur')); });
const estado = () => document.querySelector('.pe')!.textContent;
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
    await janela('SEMPER sem internet');   // quem entra é convidado a guardar os documentos
    botao('Agora não');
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

  it('dada uma pasta, quando crio nela, então a anotação só existe no SEMPER depois que escrevo algo, e uma vez só', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Nova anotação em Escritório' }));
    await sairDaJanela();
    expect(la.anotacoes).toHaveLength(2);
    escrever('corpo');
    await sairDaJanela();
    await waitFor(() => expect(la.anotacoes[2]).toMatchObject({ titulo: 'Sem título', texto: 'corpo' }));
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
  it('dada uma mudança minha, quando paro de escrever, então ela vai sozinha para o SEMPER', async () => {
    await comAContestacao();
    expect(estado()).toContain('Salvo no SEMPER');
    escrever('meu ');
    expect(la.anotacoes[0].texto).toBe('texto de lá');
    expect(estado()).toContain('Salvando no SEMPER');
    await waitFor(() => expect(la.anotacoes[0].texto).toBe('meu texto de lá'), { timeout: 4000 });
    await waitFor(() => expect(estado()).toContain('Salvo no SEMPER'));
  });

  it('dada a internet que caiu, quando ela volta, então o que faltava sobe sozinho e nenhuma pergunta aparece', async () => {
    await comAContestacao();
    la.semInternet = true;
    escrever('meu ');
    await sairDaJanela();
    await waitFor(() => expect(estado()).toContain('Não salvo: Sem conexão'));
    expect(screen.queryByRole('dialog')).toBeNull();
    la.semInternet = false;
    act(() => { window.dispatchEvent(new Event('online')); });
    await waitFor(() => expect(la.anotacoes[0].texto).toBe('meu texto de lá'));
  });

  it('dada a gravação que chegou lá sem a resposta voltar, quando escrevo mais, então não vira conflito comigo', async () => {
    await comAContestacao();
    la.perdeResposta = true;
    escrever('meu ');
    await sairDaJanela();
    await waitFor(() => expect(estado()).toContain('Não salvo'));
    la.perdeResposta = false;
    escrever('e mais ');
    await sairDaJanela();
    await waitFor(() => expect(la.anotacoes[0].texto).toBe('e mais meu texto de lá'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('dado o conflito que cancelei, quando continuo a escrever, então a pergunta não se repete até eu mandar salvar', async () => {
    await comAContestacao();
    Object.assign(la.anotacoes[0], { texto: 'de outra pessoa', atualizado_em: '9' });
    escrever('meu ');
    await sairDaJanela();
    await janela('A anotação mudou no SEMPER');
    botao('Cancelar');
    escrever('e mais ');
    await sairDaJanela();
    await sairDaJanela();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(estado()).toContain('Aperte Ctrl+S para escolher');
    expect(la.anotacoes[0].texto).toBe('de outra pessoa');
    salvar();
    await janela('A anotação mudou no SEMPER');
  });

  it('dada uma mudança minha, quando salvo, então ela vai para o SEMPER e nada vai para as cópias deste computador', async () => {
    await comAContestacao();
    escrever('meu ');
    salvar();
    await sairDaJanela();   // é quando as cópias se guardam
    await waitFor(() => expect(la.anotacoes[0].texto).toBe('meu texto de lá'));
    await waitFor(() => expect(abas()).toEqual(['Contestação']));
    la.semInternet = true;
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

  it('dada uma anotação que só posso ler, então diz isso uma vez e o texto continua na tela', async () => {
    await comAContestacao();
    la.soLeitura = true;
    escrever('meu ');
    await sairDaJanela();
    within(await janela('Não foi possível salvar')).getByText(/pode ler esta anotação, mas não alterar/);
    botao('Cancelar');
    await sairDaJanela();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(estado()).toContain('Só leitura');
    expect(textoDoEditor()).toBe('meu texto de lá');
  });

  it('dada uma mudança por salvar no SEMPER, quando fecho o Leaf, então ela sobe antes, e só pergunta se não conseguir', async () => {
    await comAContestacao();
    escrever('meu ');
    const { emit } = await import('@tauri-apps/api/event');
    la.semInternet = true;
    await act(() => emit('tauri://close-requested'));
    await janela('Salvar antes de fechar?');
    expect(fechou).toBe(false);
    botao('Cancelar');
    la.semInternet = false;
    await sairDaJanela();
    await waitFor(() => expect(la.anotacoes[0].texto).toBe('meu texto de lá'));
    escrever('e mais ');
    await act(() => emit('tauri://close-requested'));
    await waitFor(() => expect(fechou).toBe(true));
    expect(la.anotacoes[0].texto).toBe('e mais meu texto de lá');
  });
});

describe('o SEMPER sem internet', () => {
  /** O Leaf aberto sem internet, neste computador que já guardava tudo. */
  async function semInternet() {
    guarda = { pasta: 'C:\\SEMPER', pin: '1234', dono: 'ana', email: 'ana@local.test', aberta: false, restantes: 5, vencida: false, ate: 1_800_000_000 };
    fichas = new Map(la.anotacoes.map(a => [a.id, { ...a }]));
    fichas.set('lista-de-pastas', { id: 'lista-de-pastas', pastas: [{ id: 'p1', nome: 'Escritório', pasta_mae_id: null }, { id: 'p2', nome: 'Modelos', pasta_mae_id: 'p1' }] } as never);
    la.semInternet = true;
    render(<App />);
    await arvore();
  }
  const pin = async (numeros: string) => fireEvent.change(await screen.findByLabelText('PIN'), { target: { value: numeros } });
  async function comAContestacaoDaqui() {
    await semInternet();
    await pin('1234');
    fireEvent.click(await screen.findByRole('button', { name: 'Escritório' }));
    botao('Modelos');
    botao('Contestação');
    await waitFor(() => expect(textoDoEditor()).toBe('texto de lá'));
  }
  const voltarAInternet = () => {
    la.semInternet = false;
    act(() => { window.dispatchEvent(new Event('online')); });
  };
  const fecharAba = async () => {
    botao(/^Fechar Contestação/);
    await waitFor(() => expect(abas()).toEqual(['Documento sem título']));
  };

  it('dada a conta ligada, quando escolho guardar, então pede o PIN duas vezes e baixa tudo', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /^Usar também sem internet/ }));
    const nela = within(await janela('SEMPER sem internet'));
    await nela.findByText('C:\\SEMPER');
    fireEvent.change(nela.getByLabelText('PIN de quatro números'), { target: { value: '1234' } });
    fireEvent.change(nela.getByLabelText('Repita o PIN'), { target: { value: '1235' } });
    botao('Guardar neste computador');
    nela.getByText('Os dois PINs não são iguais.');
    fireEvent.change(nela.getByLabelText('Repita o PIN'), { target: { value: '1234' } });
    botao('Guardar neste computador');
    await waitFor(() => expect([...fichas.keys()].sort()).toEqual(['a1', 'a2', 'lista-de-pastas']));
    expect(guarda).toMatchObject({ pasta: 'C:\\SEMPER', pin: '1234', dono: 'ana' });
  });

  it('dado o Leaf aberto sem internet, então só mostra os documentos depois do PIN certo', async () => {
    await semInternet();
    await pin('0000');
    await screen.findByText('PIN incorreto. Restam 4 tentativas.');
    expect(screen.queryByRole('button', { name: 'Escritório' })).toBeNull();
    await pin('1234');
    fireEvent.click(await screen.findByRole('button', { name: 'Escritório' }));
    expect(screen.queryByLabelText('PIN')).toBeNull();
  });

  it.each([[{ vencida: true }, /mais de 15 dias/], [{ restantes: 0 }, /errado cinco vezes/]])('dada a guarda travada (%o), então explica e não pede o PIN', async (trava, motivo) => {
    await semInternet();
    Object.assign(guarda!, trava);
    botao('Ler de novo as pastas');
    await screen.findByText(motivo);
    expect(screen.queryByLabelText('PIN')).toBeNull();
  });

  it('dado um texto escrito sem internet, quando fecho o Leaf, então não pergunta nada, e ele sobe quando a internet volta', async () => {
    await comAContestacaoDaqui();
    escrever('meu ');
    await sairDaJanela();
    await waitFor(() => expect(estado()).toContain('Guardado neste computador'));
    escrever('e mais ');
    const { emit } = await import('@tauri-apps/api/event');
    await act(() => emit('tauri://close-requested'));
    await waitFor(() => expect(fechou).toBe(true));
    expect(fichas.get('a1')).toMatchObject({ texto: 'texto de lá', escrito: { texto: 'e mais meu texto de lá' } });
    expect(copias).toEqual([]);
    await fecharAba();
    voltarAInternet();
    await waitFor(() => expect(la.anotacoes[0].texto).toBe('e mais meu texto de lá'));
    await waitFor(() => expect(fichas.get('a1')).toEqual(la.anotacoes[0]));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('dado que outra pessoa mudou o mesmo texto enquanto eu estava sem internet, quando ela volta, então abre a minha e pergunta', async () => {
    await comAContestacaoDaqui();
    escrever('meu ');
    await fecharAba();
    Object.assign(la.anotacoes[0], { texto: 'de outra pessoa', atualizado_em: '9' });
    voltarAInternet();
    await waitFor(() => expect(abas()).toEqual(['Contestação, não salvo']));
    await sairDaJanela();
    await janela('A anotação mudou no SEMPER');
    expect(la.anotacoes[0].texto).toBe('de outra pessoa');
    botao('Usar a minha');
    await waitFor(() => expect(la.anotacoes[0].texto).toBe('meu texto de lá'));
    await waitFor(() => expect(fichas.get('a1')?.escrito).toBeUndefined());
  });

  it('dado o que escrevi e desfiz sem internet, então nada fica à espera', async () => {
    await comAContestacaoDaqui();
    escrever('meu ');
    await sairDaJanela();
    await waitFor(() => expect(fichas.get('a1')?.escrito).toBeTruthy());
    act(() => editorNaTela().dispatch({ changes: { from: 0, to: 4, insert: '' } }));
    await fecharAba();
    expect(fichas.get('a1')?.escrito).toBeUndefined();
  });

  it('dada uma anotação criada e outra movida sem internet, então a lista já as mostra, e as duas sobem depois', async () => {
    await comAContestacaoDaqui();
    fireEvent.contextMenu(document.querySelector('.aba.ativa')!);
    await noMenu('Mover para outra pasta');
    fireEvent.change(screen.getByLabelText('Pasta do SEMPER'), { target: { value: 'p1' } });
    botao('Mover');
    await waitFor(() => expect(endereco()).toBe('SEMPER / Escritório / Contestação'));
    botao('Nova anotação em Escritório');
    escrever('corpo');
    await sairDaJanela();
    await within(await arvore()).findByRole('button', { name: 'Sem título' });
    expect(la.anotacoes).toHaveLength(2);
    voltarAInternet();
    await waitFor(() => expect(la.anotacoes[2]).toMatchObject({ texto: 'corpo', pasta_id: 'p1' }));
    await waitFor(() => expect(la.anotacoes[0].pasta_id).toBe('p1'));
    expect(la.anotacoes).toHaveLength(3);
    await waitFor(() => expect(fichas.get('a1')?.pastaNova).toBeUndefined());
  });

  it('dado algo que não subiu, quando saio da conta, então pergunta antes de apagar', async () => {
    await comAContestacaoDaqui();
    escrever('meu ');
    await sairDaJanela();
    await waitFor(() => expect(fichas.get('a1')?.escrito).toBeTruthy());
    await noMenu('Sair do SEMPER (ana@local.test)');
    await janela('Apagar o que não subiu?');
    botao('Cancelar');
    expect(guarda).not.toBeNull();
    await noMenu('Sair do SEMPER (ana@local.test)');
    await janela('Apagar o que não subiu?');
    botao('Apagar mesmo assim');
    await waitFor(() => expect(guarda).toBeNull());
    expect(fichas.size).toBe(0);
  });

  it('dada a guarda ainda fechada, quando saio da conta, então também pergunta antes de apagar', async () => {
    await semInternet();
    await screen.findByLabelText('PIN');
    await noMenu('Sair do SEMPER (ana@local.test)');
    within(await janela('Apagar o que não subiu?')).getByText(/Sem o PIN/);
    botao('Cancelar');
    expect(fichas.size).toBe(3);
  });

  it('dado que deixei de ver uma anotação, quando conecto, então ela sai deste computador', async () => {
    await comAContestacaoDaqui();
    await fecharAba();
    la.anotacoes.shift();
    voltarAInternet();
    await waitFor(() => expect([...fichas.keys()].sort()).toEqual(['a2', 'lista-de-pastas']));
  });

  it('dada a pasta de outra conta, quando entro com a minha, então ela não abre e ofereço apagá-la', async () => {
    guarda = { pasta: 'C:\\SEMPER', pin: '1234', dono: 'bia', email: 'bia@local.test', aberta: false, restantes: 5, vencida: false, ate: 1_800_000_000 };
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /^Usar também sem internet/ }));
    within(await janela('SEMPER sem internet')).getByText(/outra conta \(bia@local.test\)/);
    expect(guarda.aberta).toBe(false);
    botao('Apagar os da outra conta');
    await screen.findByLabelText('PIN de quatro números');
    expect(guarda).toBeNull();
  });
});
