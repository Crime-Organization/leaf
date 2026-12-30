// O salvamento automático na tela, com uma pasta de cópias de mentira no lugar da casca.
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { emit } from '@tauri-apps/api/event';
import { clearMocks, mockIPC, mockWindows } from '@tauri-apps/api/mocks';
import App from '../App';
import type { Copia } from '../regras/copias';
import { digitar, editorNaTela, textoDoEditor } from '../testes/editorNaTela';
import { simularJanelas } from '../testes/janelas';

const NOTA = 'C:\\Notas\\nota.md';
/** Mais que a espera depois da última tecla. */
const ATE_GUARDAR = { timeout: 3000 };

let pasta: Record<string, string>;
let disco: Record<string, string>;
let pedidos: string[];
/** O que já havia na pasta que a pessoa escolhe. */
let naPastaNova: Record<string, string>;
let baixados: [string, string][];
let estado: { fechou: boolean; quebrada: boolean; chaveSalva: boolean; foraDoAr: boolean };

beforeAll(simularJanelas);
beforeEach(() => {
  pasta = {};
  disco = { [NOTA]: 'texto' };
  pedidos = [];
  naPastaNova = {};
  baixados = [];
  estado = { fechou: false, quebrada: false, chaveSalva: true, foraDoAr: false };
  const comandos: Record<string, (dados: Record<string, string>) => unknown> = {
    copias_situacao: () => {
      if (estado.quebrada) throw new Error('sem cofre');
      const copias = Object.entries(pasta).map(([arquivo, conteudo]) => ({ arquivo, conteudo }));
      return { pasta: 'G:\\Meu Drive\\Leaf', foraDoAr: estado.foraDoAr, chaveSalva: estado.chaveSalva, ilegiveis: 0, copias };
    },
    copia_ler: ({ id }) => pasta[`${id}.age`] ?? null,
    copia_gravar: ({ id, conteudo }) => { pasta[`${id}.age`] = conteudo; return !estado.foraDoAr; },
    copias_mudar_pasta: () => { Object.assign(pasta, naPastaNova); return true; },
    copia_apagar: ({ arquivo }) => { delete pasta[arquivo]; },
    chave_salvar: () => { throw 'na-pasta-das-copias'; },
    copias_baixar: ({ documentos }) => { baixados = documentos as unknown as [string, string][]; return true; },
    arquivos_pedidos: () => pedidos.splice(0),
    ler_arquivo: ({ caminho }) => {
      if (!(caminho in disco)) throw new Error('sumiu');
      return new TextEncoder().encode(disco[caminho]).buffer;
    },
    gravar_arquivo: ({ caminho, conteudo }) => { disco[caminho] = conteudo; },
    versao_nova: () => null,
    mostrar_em_outra_janela: () => false,
    outras_janelas: () => [],
    abas_chegadas: () => [],
    'plugin:window|is_maximized': () => false,
    'plugin:window|destroy': () => { estado.fechou = true; }
  };
  mockWindows('main');
  mockIPC((comando, dados) => comandos[comando]?.(dados as Record<string, string>), { shouldMockEvents: true });
  Object.assign(globalThis, { isTauri: true });
});

/** Fecha a tela de uma vez, como quando a luz acaba. */
async function desligar() {
  cleanup();
  await new Promise(pronto => setTimeout(pronto));
}
afterEach(async () => {
  await desligar();
  localStorage.clear();
  clearMocks();
  Reflect.deleteProperty(globalThis, 'isTauri');
});

const nomesDasAbas = () =>
  Array.from(screen.getByRole('navigation', { name: 'Documentos abertos' }).querySelectorAll('.aba-nome'), a => a.getAttribute('aria-label'));
const copias = () => Object.values(pasta).map(c => JSON.parse(c) as Copia);
const abertas = () => copias().filter(c => !c.descartada).map(c => c.aba.documento.texto);
const descartadas = () => copias().filter(c => c.descartada).map(c => c.aba.documento.texto);
const tecla = (key: string) => fireEvent.keyDown(editorNaTela().contentDOM, { key, ctrlKey: true });
const responder = async (nome: string) => fireEvent.click(await screen.findByRole('button', { name: nome }));
const voltarAoLeaf = () => act(async () => { window.dispatchEvent(new Event('focus')); });

/** Abre o Leaf, já sem as boas-vindas, e espera a aba dada. */
async function abrir(aba = 'Documento sem título') {
  localStorage.setItem('leaf-versao-vista', (await import('../../package.json')).version);
  render(<App />);
  await waitFor(() => {
    expect(nomesDasAbas()).toContain(aba);
    expect(editorNaTela()).toBeTruthy();
  });
  await act(async () => {});
}
/** Abre, escreve e espera a cópia. */
async function escrever(texto: string) {
  await abrir();
  digitar(texto);
  await waitFor(() => expect(abertas()).toEqual([texto]), ATE_GUARDAR);
}
/** O que o outro computador faz com a única cópia da pasta. */
function noOutroComputador(texto: string, mais: Partial<Copia> = {}) {
  const [arquivo, conteudo] = Object.entries(pasta)[0];
  const copia = JSON.parse(conteudo) as Copia;
  copia.aba.documento.texto = texto;
  pasta[arquivo] = JSON.stringify({ ...copia, revisao: 'do-outro', base: copia.revisao, ...mais });
}

describe('guardar e reabrir', () => {
  it('dado o que escrevi sem salvar, quando o computador desliga, então tudo volta na próxima vez', async () => {
    await escrever('rascunho');
    await desligar();
    await abrir('Documento sem título, não salvo');
    expect(textoDoEditor()).toBe('rascunho');
    expect(nomesDasAbas()).toHaveLength(1);
  });

  it('dadas mudanças não salvas, quando fecho o Leaf, então ele guarda e fecha sem perguntar, e o arquivo fica como estava', async () => {
    pedidos = [NOTA];
    await abrir('nota.md');
    digitar('x');
    await act(() => emit('tauri://close-requested'));
    await waitFor(() => expect(estado.fechou).toBe(true));
    expect(abertas()).toEqual(['xtexto']);
    expect(disco[NOTA]).toBe('texto');

    await desligar();
    pedidos = [NOTA];   // a casca pede de novo o que estava aberto
    await abrir('nota.md, não salvo');
    expect(nomesDasAbas()).toEqual(['nota.md, não salvo']);
    expect(textoDoEditor()).toBe('xtexto');
    tecla('s');
    await waitFor(() => expect(disco[NOTA]).toBe('xtexto'));
    await waitFor(() => expect(descartadas()).toEqual(['xtexto']), ATE_GUARDAR);
    expect(abertas()).toEqual([]);
  });

  it('dado um arquivo que não existe neste computador, então o texto volta como documento ainda sem arquivo', async () => {
    pedidos = [NOTA];
    await abrir('nota.md');
    digitar('x');
    await waitFor(() => expect(abertas()).toEqual(['xtexto']), ATE_GUARDAR);
    await desligar();
    disco = {};
    await abrir('nota, não salvo');
    expect(textoDoEditor()).toBe('xtexto');
  });

  it('dado que as cópias não funcionam, quando fecho com mudanças, então o Leaf pergunta, como antes', async () => {
    estado.quebrada = true;
    await abrir();
    digitar('x');
    expect(await screen.findByRole('button', { name: 'O salvamento automático parou' })).toBeTruthy();
    await act(() => emit('tauri://close-requested'));
    expect(await screen.findByRole('dialog', { name: 'Salvar antes de fechar?' })).toBeTruthy();
    expect(estado.fechou).toBe(false);
  });
});

describe('recuperar', () => {
  const abrirSalvamento = () => fireEvent.click(screen.getByRole('button', { name: 'Salvamento automático', hidden: true }));

  it('dada uma aba fechada sem salvar, quando a recupero, então ela abre de novo com o texto', async () => {
    await abrir();
    digitar('perdido');
    tecla('w');
    await responder('Não salvar');
    await waitFor(() => expect(descartadas()).toEqual(['perdido']));
    abrirSalvamento();
    await responder('Abrir Documento sem título');
    await waitFor(() => expect(textoDoEditor()).toBe('perdido'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('dada uma cópia descartada há mais de 30 dias, quando o Leaf abre, então ela some; a recente fica', async () => {
    await escrever('velho');
    await desligar();
    const [copia] = copias();
    pasta = {
      'v.age': JSON.stringify({ ...copia, id: 'v', descartada: true, quando: '2020-01-01T00:00:00.000Z' }),
      'n.age': JSON.stringify({ ...copia, id: 'n', descartada: true })
    };
    await abrir();
    await waitFor(() => expect(Object.keys(pasta)).toEqual(['n.age']));
  });

  it('dado o "Baixar tudo", então os textos saem em .md, também o que está aberto', async () => {
    await abrir();
    digitar('aberto');
    abrirSalvamento();
    const botao = await screen.findByRole('button', { name: 'Baixar tudo em .md' });
    await waitFor(() => expect(botao).toHaveProperty('disabled', false));
    fireEvent.click(botao);
    await waitFor(() => expect(baixados).toEqual([['Documento sem título.md', 'aberto']]));
  });

  it('dada a chave ainda não salva, então o pé da tela pede, e salvar na pasta das cópias é recusado com o motivo', async () => {
    estado.chaveSalva = false;
    await abrir();
    await responder('Salve a chave das cópias automáticas');
    const janela = within(screen.getByRole('dialog', { name: 'Salvamento automático' }));
    const botao = janela.getByRole('button', { name: 'Salvar a chave' });
    await waitFor(() => expect(botao).toHaveProperty('disabled', false));
    fireEvent.click(botao);
    await waitFor(() => expect(janela.getByRole('status').textContent).toContain('Escolha outro lugar'));
  });
});

describe('dois computadores', () => {
  it('dado que só o outro mudou, quando volto ao Leaf, então o texto de lá aparece, sem pergunta', async () => {
    await escrever('um');
    noOutroComputador('dois');
    await voltarAoLeaf();
    await waitFor(() => expect(textoDoEditor()).toBe('dois'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(copias()).toHaveLength(1);
  });

  it.each([
    ['Usar o deste computador', 'um!', 'dois'],
    ['Usar o do outro computador', 'dois', 'um!']
  ])('dado que os dois mudaram, quando respondo "%s", então fica o escolhido, e o outro dá para recuperar', async (resposta, fica, vai) => {
    await escrever('um');
    noOutroComputador('dois');
    digitar('!');
    expect(await screen.findByRole('dialog', { name: 'O texto mudou em outro computador' }, ATE_GUARDAR)).toBeTruthy();
    await responder(resposta);
    await waitFor(() => expect(textoDoEditor()).toBe(fica));
    await waitFor(() => expect(abertas()).toEqual([fica]), ATE_GUARDAR);
    expect(descartadas()).toEqual([vai]);
  });

  it('dadas as duas versões que o Google Drive deixou na pasta, quando o Leaf abre, então pergunta qual fica', async () => {
    await escrever('um');
    await desligar();
    const [arquivo] = Object.keys(pasta);
    const daqui = pasta[arquivo];
    noOutroComputador('dois', { base: null, quando: '2030-01-01T00:00:00.000Z' });
    pasta[arquivo.replace('.age', ' (1).age')] = daqui;
    const abrindo = abrir('Documento sem título, não salvo');
    await responder('Usar a mais antiga');
    await abrindo;
    expect(textoDoEditor()).toBe('um');
    expect(abertas()).toEqual(['um']);
    expect(descartadas()).toEqual(['dois']);
    expect(Object.keys(pasta)).toContain(arquivo);
    expect(Object.keys(pasta)).toHaveLength(2);
  });

  it('dada outra pasta, com cópias de lá, então elas abrem aqui; as que estão abertas em outra janela, não', async () => {
    await escrever('um');
    const [arquivo] = Object.keys(pasta);
    const outra = (id: string, texto: string) => {
      const copia = JSON.parse(pasta[arquivo]) as Copia;
      copia.aba.documento.texto = texto;
      return JSON.stringify({ ...copia, id, revisao: id });
    };
    pasta['janela.age'] = outra('janela', 'da outra janela');
    naPastaNova = { 'la.age': outra('la', 'de lá') };
    fireEvent.click(screen.getByRole('button', { name: 'Salvamento automático', hidden: true }));
    const botao = await screen.findByRole('button', { name: 'Escolher outra pasta' });
    await waitFor(() => expect(botao).toHaveProperty('disabled', false));
    fireEvent.click(botao);
    await waitFor(() => expect(nomesDasAbas()).toHaveLength(2));
    expect(textoDoEditor()).toBe('de lá');
  });

  it('dado que o outro salvou e fechou, quando volto ao Leaf, então a cópia continua descartada', async () => {
    await escrever('um');
    noOutroComputador('um', { descartada: true });
    await voltarAoLeaf();
    await act(async () => { window.dispatchEvent(new Event('blur')); });
    expect(descartadas()).toEqual(['um']);
    expect(abertas()).toEqual([]);
  });

  it('dada a pasta fora do ar, então o pé da tela avisa, e quando ela volta não há pergunta nenhuma', async () => {
    await escrever('um');
    const antes = { ...pasta };
    estado.foraDoAr = true;
    digitar('!');
    expect(await screen.findByRole('button', { name: 'A pasta das cópias sumiu' }, ATE_GUARDAR)).toBeTruthy();
    estado.foraDoAr = false;
    pasta = antes;   // o que estava lá antes de cair
    digitar('?');
    await waitFor(() => expect(abertas()).toEqual(['um!?']), ATE_GUARDAR);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: 'A pasta das cópias sumiu' })).toBeNull();
  });
});
