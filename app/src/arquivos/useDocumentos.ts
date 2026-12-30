// Os documentos abertos, um por aba: o que está escrito, em que arquivo fica e se já foi salvo. Quem fala com o disco é arquivos.ts.
import { useEffect, useMemo, useRef, useState } from 'react';
import { documentoNovo, escreverDocumento, lerDocumento, nomeDoArquivo, partesDoNome, problemaNoNome, type Documento } from '../regras/arquivoMarkdown';
import { conteudoDaAnotacao, documentoDaAnotacao, paraOSemper, problemaNaAnotacao, type Anotacao } from '../regras/anotacao';
import { DIAS_PARA_RECUPERAR, type AbaGuardada, type Copia } from '../regras/copias';
import { NaoEhTexto } from '../regras/letras';
import { criar, gravar as gravarAnotacao, obter, porNaPasta } from '../semper/banco';
import type { Pergunta } from '../ui/JanelaDePergunta';
import { abrirArquivo, conteudoNoDisco, deixaEscolherOnde, gravar, lerArquivo, salvarComo as gravarEmOutro, type Arquivo, type ArquivoAberto } from './arquivos';
import {
  aoChegarAbas, aoFecharJanela, aoPediremAba, aoPedirArquivos, arquivoNativo, informarAbertos, instalado, JA_EXISTE, janelaNova, levarAba, mostrarEmOutraJanela,
  moverArquivo, novaJanela, renomearArquivo, sumirComEstaJanela
} from './nativos';
import { EXPORTAR, imprimir, type Formato } from './saida';
import { useCopias } from './useCopias';

export interface Aberto {
  documento: Documento;
  /** O número da aba, que não se repete. */
  numero: number;
  /** O nome do arquivo, ou null enquanto não há um. */
  nome: string | null;
  arquivo: Arquivo | null;
  /** Se veio com o Leaf, como as boas-vindas. */
  doLeaf: boolean;
  /** O que o Leaf escreveria se a pessoa não tivesse mudado nada. */
  salvo: string;
  /** O que o Leaf viu no arquivo por último: se estiver diferente, outro programa mexeu nele. */
  noDisco: string;
  /** Se o arquivo estava num formato antigo de texto, que ao salvar passa a UTF-8. */
  antigo?: boolean;
  /** A anotação do SEMPER que a aba mostra. Ela não tem arquivo, e o texto nunca vai para as cópias automáticas (D36). */
  semper?: { id: string; pasta: string | null; /** Se ainda não foi salva lá. */ nova?: boolean };
  /** O nome da cópia automática desta aba. */
  copia: string;
}

/** Uma aba a caminho de outra janela, com o que ainda não foi salvo. O arquivo vai pelo endereço. */
export type AbaLevada = Omit<Aberto, 'numero' | 'arquivo'> & { caminho: string | null };

const NAO_SALVAR = 'Não salvar';
const SALVAR = 'Salvar';
const POR_CIMA = 'Gravar por cima';
const OUTRO_ARQUIVO = 'Salvar em outro arquivo';

const FALHA_AO_ABRIR: Pergunta = {
  titulo: 'Não foi possível abrir',
  texto: 'O arquivo não pôde ser lido. Confira se ele ainda existe e se você tem acesso a ele.',
  opcoes: [],
  cancelar: 'Entendi'
};
const NAO_EH_TEXTO: Pergunta = {
  ...FALHA_AO_ABRIR,
  texto: 'O arquivo não é um texto. O Leaf abre .md e .txt; documentos do Word, PDFs e imagens, não.'
};
const FALHA_AO_SALVAR: Pergunta = {
  titulo: 'Não foi possível salvar',
  texto: 'O arquivo não pôde ser gravado: ele pode ter sido apagado, movido ou estar sem permissão. O que você escreveu continua aqui.',
  opcoes: [OUTRO_ARQUIVO],
  cancelar: 'Cancelar'
};
const FALHA_AO_EXPORTAR: Pergunta = {
  titulo: 'Não foi possível exportar',
  texto: 'O arquivo não pôde ser gravado. Confira se ele não está aberto em outro programa e se você tem acesso à pasta.',
  opcoes: [],
  cancelar: 'Entendi'
};
const A_DO_SEMPER = 'Usar a do SEMPER';
const A_MINHA = 'Usar a minha';
const MUDOU_NO_SEMPER: Pergunta = {
  titulo: 'A anotação mudou no SEMPER',
  texto: 'Alguém mexeu nela depois que você a abriu. A que não for usada se perde: para ficar com as duas, salve antes a sua em um arquivo.',
  opcoes: [OUTRO_ARQUIVO, A_DO_SEMPER, A_MINHA],
  cancelar: 'Cancelar'
};
const NAO_ACHEI = 'Ela pode ter sido excluída no SEMPER, ou você deixou de ter acesso a ela.';
const SO_LEITURA = 'Você pode ler esta anotação, mas não alterar.';
/** Quanto esperar depois da última tecla para salvar no SEMPER: 1,5 segundo, como no site. */
const ESPERA_PARA_SALVAR = 1500;
/** De quanto em quanto tempo tentar de novo o que não subiu: 15 segundos. */
const ESPERA_PARA_TENTAR = 15_000;

/** Como está a gravação de uma anotação no SEMPER. "Mudou" e "só leitura" esperam a pessoa. */
export type EstadoNoSemper = { tipo: 'salva' | 'mudou' | 'soLeitura' } | { tipo: 'falha'; texto: string };
type Tentativa = { tipo: 'salva' } | { tipo: 'soLeitura' } | { tipo: 'mudou'; la: Anotacao } | { tipo: 'falha'; texto: string };

/** A recusa do SEMPER, que já vem em palavras da pessoa. */
const recusaDoSemper = (titulo: string, erro: unknown): Pergunta => ({ titulo, texto: (erro as Error).message, opcoes: [], cancelar: 'Entendi' });
const NOME_REPETIDO = 'Já há um arquivo com esse nome na pasta.';
const SEM_ACESSO = 'O Windows não deixou. Confira se o arquivo não está aberto em outro programa e se você tem acesso à pasta.';
const naoMoveu = (texto: string): Pergunta => ({ titulo: 'Não foi possível mover', texto, opcoes: [], cancelar: 'Entendi' });
/** O que contar à pessoa quando a casca recusa um nome ou uma pasta. */
const porQue = (erro: unknown) => (String(erro).includes(JA_EXISTE) ? NOME_REPETIDO : SEM_ACESSO);

const MUDOU_POR_FORA: Pergunta = {
  titulo: 'O arquivo mudou',
  texto: 'Outro programa mexeu neste arquivo depois que você o abriu. Gravar por cima apaga o que foi mudado lá.',
  opcoes: [POR_CIMA, OUTRO_ARQUIVO],
  cancelar: 'Cancelar'
};
const SEM_ESCOLHER_ONDE: Pergunta = {
  titulo: 'Salvar como',
  texto: 'Este navegador não deixa o Leaf perguntar onde salvar. Uma cópia em .md vai para a pasta de downloads, e de lá você a leva para onde quiser. No Chrome e no Edge do computador dá para escolher a pasta.',
  opcoes: ['Baixar uma cópia'],
  cancelar: 'Cancelar'
};
const HA_MUDANCAS: Pergunta = {
  titulo: 'Salvar antes de fechar?',
  texto: 'Sem salvar, elas se perdem.',
  opcoes: [NAO_SALVAR, SALVAR],
  cancelar: 'Cancelar'
};

type Onde = Pick<Aberto, 'nome' | 'arquivo' | 'doLeaf'>;
const SEM_ARQUIVO: Onde = { nome: null, arquivo: null, doLeaf: false };
const DO_LEAF: Onde = { ...SEM_ARQUIVO, doLeaf: true };

const abaCom = (numero: number, documento: Documento, onde: Onde, noDisco = ''): Aberto => ({
  documento, numero, ...onde, salvo: escreverDocumento(documento), noDisco, copia: crypto.randomUUID()
});

/** Se a aba tem mudanças que ainda não foram para o arquivo. */
export const naoSalvo = (a: Aberto) => escreverDocumento(a.documento) !== a.salvo;
/** O nome da aba: o do arquivo ou, enquanto não há um, o título. */
export const nomeDaAba = (a: Pick<Aberto, 'nome' | 'documento'>) => a.nome ?? (a.documento.titulo.trim() || 'Documento sem título');
/** Onde o documento está, da pasta de fora para a de dentro. O navegador só conta ao Leaf o nome do arquivo, nunca a pasta. */
export function enderecoDe(a: Aberto, pastasDoSemper: string[] = []): { pastas: string[]; nome: string; explicacao?: string } {
  const caminho = a.arquivo?.caminho;
  if (a.semper) return { pastas: ['SEMPER', ...pastasDoSemper], nome: nomeDaAba(a) };
  if (a.nome && caminho) return { pastas: caminho.split('\\').filter(Boolean).slice(0, -1), nome: a.nome, explicacao: caminho };
  if (a.nome) return { pastas: ['Pasta não informada'], nome: a.nome, explicacao: 'O navegador só conta ao Leaf o nome do arquivo, e não a pasta em que ele está.' };
  return { pastas: [a.doLeaf ? 'Leaf' : 'Ainda sem arquivo'], nome: nomeDaAba(a) };
}
/** Uma aba nova em que nada se escreveu: abrir um arquivo a aproveita, em vez de deixá-la sobrando. */
export const emBranco = (a: Aberto) => !a.nome && !a.semper && escreverDocumento(a.documento) === '';

const abaVinda = ({ caminho, ...resto }: AbaLevada, numero: number): Aberto => ({ ...resto, numero, arquivo: caminho ? arquivoNativo(caminho) : null });

/** A aba com que a janela começa: a que veio de outra, uma em branco (nova janela) ou a que o Leaf mostra ao abrir. */
function primeiraAba(aoAbrir: Documento | null): Aberto {
  const nova = janelaNova();
  if (!nova && aoAbrir) return abaCom(0, aoAbrir, DO_LEAF);
  if (!nova?.aba) return abaCom(0, documentoNovo(), SEM_ARQUIVO);
  return abaVinda(nova.aba, 0);
}

/** As abas e a que está à vista. Há sempre pelo menos uma. */
interface Abas {
  abas: Aberto[];
  ativa: number;
}

/** `inicial` é o que o Leaf mostra ao abrir; sem ele, abre um documento em branco. `aoMudarNoSemper`: algo da lista de lá mudou. */
export function useDocumentos(inicial: Documento | null, aoMudarNoSemper: () => void = () => {}) {
  const [estado, setEstado] = useState<Abas>(() => ({ abas: [primeiraAba(inicial)], ativa: 0 }));
  const ultimoNumero = useRef(0);
  const [pergunta, setPergunta] = useState<(Pergunta & { numero: number; responder: (opcao: string | null) => void }) | null>(null);
  /** Quantas perguntas já houve: cada uma é uma janela nova, mesmo que o texto se repita. */
  const perguntas = useRef(0);
  /** O estado de agora, para as ações que esperam o disco ou a resposta da pessoa. */
  const atual = useRef(estado);
  atual.current = estado;
  /** Uma ação de cada vez: dois Ctrl+S seguidos não gravam um por cima do outro. */
  const ocupado = useRef(false);
  /** As abas fechadas, da mais antiga para a mais nova, como estavam. */
  const fechadas = useRef<Aberto[]>([]);

  const algumaMudanca = useMemo(() => estado.abas.some(naoSalvo), [estado.abas]);

  const aba = (numero: number) => atual.current.abas.find(a => a.numero === numero);
  function mudarAba(numero: number, mudanca: (a: Aberto) => Aberto) {
    const mudada = (e: Abas): Abas => ({ ...e, abas: e.abas.map(a => (a.numero === numero ? mudanca(a) : a)) });
    atual.current = mudada(atual.current);   // já: a próxima gravação pode começar antes de a tela se desenhar
    setEstado(mudada);
  }

  const mudar = (numero: number, mudanca: Partial<Pick<Documento, 'titulo' | 'texto'>>) =>
    mudarAba(numero, a => ({ ...a, documento: { ...a.documento, ...mudanca } }));

  const mostrar = (numero: number) => setEstado(e => ({ ...e, ativa: numero }));

  /** A aba `passo` posições depois da que está à vista. Da última se volta à primeira. */
  const andar = (passo: number) =>
    setEstado(e => {
      const { length } = e.abas;
      return { ...e, ativa: e.abas[(e.abas.findIndex(a => a.numero === e.ativa) + passo + length) % length].numero };
    });

  /** A aba dessa posição, contada do zero; -1 é a última. */
  const mostrarPosicao = (posicao: number) => setEstado(e => ({ ...e, ativa: e.abas.at(posicao)?.numero ?? e.ativa }));

  /** Põe a aba no lugar em que está a outra. */
  const mover = (numero: number, lugarDe: number) =>
    setEstado(e => {
      const para = e.abas.findIndex(a => a.numero === lugarDe);
      const movida = e.abas.find(a => a.numero === numero);
      return movida && para >= 0 ? { ...e, abas: e.abas.filter(a => a !== movida).toSpliced(para, 0, movida) } : e;
    });

  function moverDeLado(passo: number) {
    const { abas, ativa } = atual.current;
    const vizinha = abas[abas.findIndex(a => a.numero === ativa) + passo];
    if (vizinha) mover(ativa, vizinha.numero);
  }

  const acrescentar = (nova: Aberto, noLugarDaEmBranco = nova.nome !== null) =>
    setEstado(e => ({ abas: [...e.abas.filter(a => !(noLugarDaEmBranco && emBranco(a))), nova], ativa: nova.numero }));

  const porAba = (documento: Documento, onde: Onde, noDisco?: string, antigo = false) =>
    acrescentar({ ...abaCom(++ultimoNumero.current, documento, onde, noDisco), antigo });

  function tirarAba(numero: number) {
    // Fechar a última deixa um documento novo no lugar.
    const reserva = abaCom(++ultimoNumero.current, documentoNovo(), SEM_ARQUIVO);
    setEstado(e => {
      const onde = e.abas.findIndex(a => a.numero === numero);
      const abas = e.abas.filter(a => a.numero !== numero);
      if (!abas.length) return { abas: [reserva], ativa: reserva.numero };
      return { abas, ativa: e.ativa === numero ? abas[Math.min(onde, abas.length - 1)].numero : e.ativa };
    });
  }

  const perguntar = (p: Pergunta) =>
    new Promise<string | null>(pronto => {
      setPergunta({
        ...p,
        numero: ++perguntas.current,
        responder: opcao => {
          setPergunta(null);
          pronto(opcao);
        }
      });
    });

  /** Abre o que as cópias automáticas guardaram. Um arquivo que não está neste computador vira um documento ainda sem arquivo. */
  async function retomar(guardadas: { copia: string; aba: AbaGuardada }[]) {
    for (const { copia, aba: { caminho, ...resto } } of guardadas) {
      const arquivo = caminho ? arquivoNativo(caminho) : null;
      const existe = !!arquivo && (await conteudoNoDisco(arquivo).then(() => true, () => false));
      acrescentar({ ...resto, ...(!existe && { nome: null }), arquivo: existe ? arquivo : null, copia, numero: ++ultimoNumero.current }, true);
    }
  }

  const copias = useCopias({
    abas: estado.abas,
    abasDeAgora: () => atual.current.abas,
    perguntar: async p => {
      let resposta: { resposta: string | null } | null = null;
      await umaDeCadaVez(async () => { resposta = { resposta: await perguntar(p) }; });
      return resposta;
    },
    trocarTexto: (numero, { documento }) => mudarAba(numero, a => ({ ...a, documento })),
    retomar
  });

  /** Abre o texto de uma cópia descartada como um documento novo: o arquivo, se havia, pode estar mais adiante. */
  const recuperar = ({ aba: { documento } }: Copia) =>
    acrescentar({ ...abaCom(++ultimoNumero.current, documento, SEM_ARQUIVO), salvo: '' }, true);

  /** Grava o documento da aba, no arquivo dela ou em outro. Diz se ficou salvo. */
  async function gravarDocumento(numero: number, outro = false): Promise<boolean> {
    const { documento, nome, arquivo, noDisco, semper } = aba(numero)!;
    if (semper && !outro) return gravarNoSemper(numero);
    const conteudo = escreverDocumento(documento);
    const marcarSalvo = (onde: { nome: string; arquivo: Arquivo | null }) =>
      mudarAba(numero, a => ({ ...a, ...onde, salvo: conteudo, noDisco: conteudo, antigo: false }));

    async function emOutroArquivo() {
      const onde = await gravarEmOutro(nome ?? nomeDoArquivo(documento.titulo), conteudo);
      if (onde && !semper) marcarSalvo(onde);   // a anotação do SEMPER continua sendo a de lá: o arquivo é só uma cópia
      return onde !== null;
    }

    try {
      if (outro || !arquivo || !nome) return await emOutroArquivo();
      if ((await conteudoNoDisco(arquivo)) !== noDisco) {
        const resposta = await perguntar(MUDOU_POR_FORA);
        if (resposta === null) return false;
        if (resposta === OUTRO_ARQUIVO) return await emOutroArquivo();
      }
      await gravar(arquivo, conteudo);
      marcarSalvo({ nome, arquivo });
      return true;
    } catch {
      if ((await perguntar(FALHA_AO_SALVAR)) === null) return false;
      try {
        return await emOutroArquivo();
      } catch {
        await perguntar({ ...FALHA_AO_SALVAR, opcoes: [], cancelar: 'Entendi' });
        return false;
      }
    }
  }

  /** O que está na tela passa a ser o que o SEMPER tem. */
  const comoNoSemper = (a: Aberto, la: Anotacao): Aberto => {
    const documento = documentoDaAnotacao(la);
    return { ...a, documento, semper: { id: la.id, pasta: la.pasta_id }, salvo: escreverDocumento(documento), noDisco: escreverDocumento(documento) };
  };

  const [noSemper, setNoSemper] = useState<Record<number, EstadoNoSemper>>({});
  /** O mesmo, sempre em dia, para as ações que esperam a rede. */
  const estadoNoSemper = useRef(noSemper);
  function anotarEstado(numero: number, estado: EstadoNoSemper) {
    estadoNoSemper.current = { ...estadoNoSemper.current, [numero]: estado };
    setNoSemper(estadoNoSemper.current);
  }

  /** O último conteúdo mandado de cada aba. Se a resposta se perdeu no caminho, é por ele que se sabe que a mudança de lá é da própria pessoa. */
  const mandados = useRef(new Map<number, string>());
  /** A aba que está indo para outra janela: de lá é que ela se salva. */
  const levando = useRef<number | null>(null);

  /** Uma ida ao SEMPER de cada vez por anotação: a resposta atrasada de uma pareceria mudança de outra pessoa para a seguinte. */
  const filas = useRef(new Map<number, Promise<unknown>>());
  function naFila<T>(numero: number, acao: () => Promise<T>): Promise<T> {
    const vez = (filas.current.get(numero) ?? Promise.resolve()).then(acao);
    filas.current.set(numero, vez.catch(() => {}));
    return vez;
  }

  /** Grava a anotação no SEMPER, sem perguntar nada e sem passar por cima do que outra pessoa mudou lá. */
  const tentarNoSemper = (numero: number) =>
    naFila(numero, async (): Promise<Tentativa> => {
      for (;;) {
        const a = aba(numero);
        if (!a?.semper || !naoSalvo(a)) return { tipo: 'salva' };
        const { id, nova, pasta } = a.semper;
        const conteudo = escreverDocumento(a.documento);
        const escrito = paraOSemper(a.documento);
        const marcarSalva = (la: Anotacao, mudouALista: boolean): Tentativa => {
          mudarAba(numero, b => ({ ...b, semper: { id, pasta: la.pasta_id }, salvo: conteudo, noDisco: conteudoDaAnotacao(la) }));
          anotarEstado(numero, { tipo: 'salva' });
          if (mudouALista) aoMudarNoSemper();
          return { tipo: 'salva' };
        };
        try {
          const problema = problemaNaAnotacao(a.documento);
          if (problema) throw new Error(problema);
          const la = await obter(id);
          if (!la && !nova) throw new Error(NAO_ACHEI);
          const antes = mandados.current.get(numero);
          const deLa = la && conteudoDaAnotacao(la);
          if (deLa !== null && ![a.noDisco, antes, conteudoDaAnotacao(escrito)].includes(deLa)) return { tipo: 'mudou', la: la! };
          mandados.current.set(numero, conteudoDaAnotacao(escrito));
          if (!la) return marcarSalva(await criar({ id, pasta_id: pasta, ...escrito }), true);
          const gravada = await gravarAnotacao(id, escrito, la.atualizado_em);
          if (gravada) return marcarSalva(gravada, !!nova || gravada.titulo !== la.titulo);
          if ((await obter(id))?.atualizado_em === la.atualizado_em) return { tipo: 'soLeitura' };
          // Mudou no meio do caminho: confere de novo.
        } catch (erro) {
          const falha = { tipo: 'falha', texto: (erro as Error).message } as const;
          anotarEstado(numero, falha);
          return falha;
        }
      }
    });

  /** O que fazer com a gravação que não passou: conta o motivo ou pergunta qual fica. Diz se terminou salva. */
  async function resolver(numero: number, tentativa: Tentativa): Promise<boolean> {
    if (tentativa.tipo === 'salva') return true;
    if (tentativa.tipo !== 'mudou') {
      if (tentativa.tipo === 'soLeitura') anotarEstado(numero, tentativa);
      const motivo = tentativa.tipo === 'soLeitura' ? SO_LEITURA : tentativa.texto;
      const resposta = await perguntar({ ...FALHA_AO_SALVAR, texto: `${motivo} O que você escreveu continua aqui.` });
      return resposta === OUTRO_ARQUIVO && gravarDocumento(numero, true);
    }
    const { la } = tentativa;
    anotarEstado(numero, { tipo: 'mudou' });
    const resposta = await perguntar(MUDOU_NO_SEMPER);
    if (resposta === null) return false;
    if (resposta === OUTRO_ARQUIVO) return gravarDocumento(numero, true);
    if (resposta === A_DO_SEMPER) {
      mudarAba(numero, a => comoNoSemper(a, la));
      anotarEstado(numero, { tipo: 'salva' });
      return true;
    }
    mudarAba(numero, a => ({ ...a, noDisco: conteudoDaAnotacao(la) }));   // a pessoa já viu essa: só outra mudança pergunta de novo
    return gravarNoSemper(numero);
  }

  const gravarNoSemper = async (numero: number) => resolver(numero, await tentarNoSemper(numero));

  /** Se o Leaf ainda pode salvar a aba sozinho, ou se já perguntou algo e espera a pessoa. */
  const esperaAPessoa = (numero: number) => ['mudou', 'soLeitura'].includes(estadoNoSemper.current[numero]?.tipo);

  /** Salva sozinho o que falta no SEMPER. Só pergunta o que depende da pessoa, e uma vez. */
  function salvarSozinho() {
    for (const a of atual.current.abas) {
      const { numero } = a;
      if (!a.semper || !naoSalvo(a) || esperaAPessoa(numero) || levando.current === numero) continue;
      void tentarNoSemper(numero).then(async tentativa => {
        if (tentativa.tipo === 'salva' || tentativa.tipo === 'falha' || esperaAPessoa(numero)) return;
        // Com outra pergunta na tela, fica para a próxima tentativa.
        anotarEstado(numero, { tipo: 'falha', texto: tentativa.tipo === 'mudou' ? MUDOU_NO_SEMPER.titulo + '.' : SO_LEITURA });
        await umaDeCadaVez(async () => {
          mostrar(numero);   // para a pessoa ver de que documento se fala
          await resolver(numero, tentativa);
        });
      });
    }
  }

  /** As anotações a caminho: dois cliques seguidos não abrem duas abas. */
  const aCaminho = useRef(new Set<string>());
  /** Abre a anotação numa aba ou, se já está aberta, vai até ela e traz o que mudou lá. */
  async function abrirAnotacao(id: string) {
    const jaAberta = atual.current.abas.find(a => a.semper?.id === id);
    if (jaAberta) mostrar(jaAberta.numero);
    if (jaAberta?.semper?.nova) return;   // ainda não há nada lá
    if (aCaminho.current.has(id)) return;
    aCaminho.current.add(id);
    try {
      const la = await obter(id);
      if (!la) throw new Error(NAO_ACHEI);
      const agora = jaAberta && aba(jaAberta.numero);
      // Com mudanças, ou salva enquanto se lia, o que está na tela é mais novo.
      if (jaAberta && (!agora || naoSalvo(agora) || agora.noDisco !== jaAberta.noDisco)) return;
      if (agora) {
        mudarAba(agora.numero, a => comoNoSemper(a, la));
        anotarEstado(agora.numero, { tipo: 'salva' });
      }
      else acrescentar(comoNoSemper(abaCom(++ultimoNumero.current, documentoNovo(), SEM_ARQUIVO), la), true);
    } catch (erro) {
      await umaDeCadaVez(() => perguntar(recusaDoSemper('Não foi possível abrir', erro)));
    } finally {
      aCaminho.current.delete(id);
    }
  }

  /** Uma anotação nova, que só passa a existir no SEMPER quando a pessoa escreve algo. */
  const novaAnotacao = (pasta: string | null) =>
    acrescentar({ ...abaCom(++ultimoNumero.current, documentoNovo(), SEM_ARQUIVO), semper: { id: crypto.randomUUID(), pasta, nova: true } }, true);

  /** Muda a anotação de pasta. Devolve o que deu errado, ou null. */
  const mudarPastaDaAnotacao = (numero: number, pasta: string | null) =>
    naFila(numero, async (): Promise<string | null> => {
      const semper = aba(numero)?.semper;
      if (!semper) return null;
      try {
        if (!semper.nova && !(await porNaPasta(semper.id, pasta))) return SO_LEITURA;
      } catch (erro) {
        return (erro as Error).message;
      }
      mudarAba(numero, a => ({ ...a, semper: { ...a.semper!, pasta } }));
      if (!semper.nova) aoMudarNoSemper();
      return null;
    });

  const umaDeCadaVez = async (acao: () => Promise<unknown>) => {
    if (ocupado.current) return;
    ocupado.current = true;
    try {
      await acao();
    } finally {
      ocupado.current = false;
    }
  };

  const salvar = () => umaDeCadaVez(() => gravarDocumento(atual.current.ativa));

  /** Pergunta onde salvar, mesmo que o documento já tenha um arquivo. O de antes fica como estava. */
  const salvarComo = () =>
    umaDeCadaVez(async () => {
      if (!deixaEscolherOnde() && (await perguntar(SEM_ESCOLHER_ONDE)) === null) return;
      await gravarDocumento(atual.current.ativa, true);
    });

  /** O arquivo da aba mudou de nome ou de pasta. O título que era o nome dele acompanha. */
  const mudouDeLugar = (numero: number, caminho: string) =>
    mudarAba(numero, a => {
      const arquivo = arquivoNativo(caminho);
      const { titulo, tituloDoNome } = a.documento;
      const { base } = partesDoNome(arquivo.name);
      const documento = titulo === tituloDoNome ? { ...a.documento, titulo: base, tituloDoNome: base } : a.documento;
      return { ...a, nome: arquivo.name, arquivo, documento };
    });

  /** Troca o nome do arquivo da aba. Devolve o que deu errado, ou null. */
  async function renomear(numero: number, nome: string): Promise<string | null> {
    const problema = problemaNoNome(nome);
    if (problema) return problema;
    let erro: string | null = null;
    await umaDeCadaVez(async () => {
      const caminho = aba(numero)?.arquivo?.caminho;
      if (!caminho) return;
      try {
        mudouDeLugar(numero, await renomearArquivo(caminho, nome));
      } catch (recusa) {
        erro = porQue(recusa);
      }
    });
    return erro;
  }

  const moverDePasta = (numero: number) =>
    umaDeCadaVez(async () => {
      const caminho = aba(numero)?.arquivo?.caminho;
      if (!caminho) return;
      try {
        const novo = await moverArquivo(caminho);
        if (novo) mudouDeLugar(numero, novo);
      } catch (recusa) {
        await perguntar(naoMoveu(porQue(recusa)));
      }
    });

  /** Grava uma cópia noutro formato. O documento continua o mesmo, com as mudanças que tiver. */
  const exportar = (formato: Formato) =>
    umaDeCadaVez(async () => {
      const { documento, nome } = atual.current.abas.find(a => a.numero === atual.current.ativa)!;
      const comum = nome ?? nomeDoArquivo(documento.titulo);
      try {
        await EXPORTAR[formato](`${comum.replace(/\.[^.]+$/, '')}.${formato}`, documento.titulo, documento.texto);
      } catch {
        await perguntar(FALHA_AO_EXPORTAR);
      }
    });
  const imprimirDocumento = () => {
    const { documento } = atual.current.abas.find(a => a.numero === atual.current.ativa)!;
    imprimir(documento.titulo, documento.texto);
  };

  const novo = () => porAba(documentoNovo(), SEM_ARQUIVO);

  /** Mostra um documento que vem com o Leaf. Se ele já está aberto, volta para a aba dele. */
  function abrirDoLeaf(documento: Documento) {
    const jaAberta = atual.current.abas.find(a => a.doLeaf && !a.nome && a.salvo === escreverDocumento(documento));
    if (jaAberta) mostrar(jaAberta.numero);
    else porAba(documento, DO_LEAF);
  }

  /** Se a aba pode sumir: sem mudanças, com elas salvas agora, ou porque a pessoa abriu mão delas. */
  async function podePerder(fechando: Aberto): Promise<boolean> {
    if (!naoSalvo(fechando)) return true;
    // O do SEMPER sobe antes. Se já se sabe que não sobe, a pessoa não espera à toa.
    const jaFalhou = estadoNoSemper.current[fechando.numero]?.tipo === 'falha' || esperaAPessoa(fechando.numero);
    if (fechando.semper && !jaFalhou && (await tentarNoSemper(fechando.numero)).tipo === 'salva') {
      const agora = aba(fechando.numero);
      return !agora || podePerder(agora);   // a pessoa pode ter escrito mais enquanto subia
    }
    mostrar(fechando.numero);   // para a pessoa ver de que documento se fala
    const semSalvar = !fechando.semper && copias.situacao && !copias.falhou ? `Sem salvar, dá para recuperar por ${DIAS_PARA_RECUPERAR} dias, em Salvamento automático, no menu.` : HA_MUDANCAS.texto;
    const resposta = await perguntar({ ...HA_MUDANCAS, texto: `"${nomeDaAba(fechando)}" tem mudanças que ainda não foram salvas. ${semSalvar}` });
    return resposta === NAO_SALVAR || (resposta === SALVAR && (await gravarDocumento(fechando.numero)));
  }

  /** Pergunta por cada aba com mudanças. Nenhuma some antes da última resposta: cancelar no meio mantém todas. */
  async function podePerderTodas(abas: Aberto[]): Promise<boolean> {
    for (const a of abas) if (!(await podePerder(a))) return false;
    return true;
  }

  /** Diz se fechou: a pessoa pode desistir no meio. */
  const fecharAs = async (quais: (a: Aberto) => boolean) => {
    let fechou = false;
    await umaDeCadaVez(async () => {
      const fechando = atual.current.abas.filter(quais);
      if (!(await podePerderTodas(fechando))) return;
      for (const { numero } of fechando) {
        const comoFicou = aba(numero);
        if (!comoFicou) continue;   // a conta saiu no meio e já a tirou da tela
        if (!emBranco(comoFicou)) fechadas.current.push(comoFicou);
        if (!comoFicou.semper) copias.descartar(comoFicou);
        tirarAba(numero);
      }
      fechou = true;
    });
    return fechou;
  };
  const fechar = (numero: number) => fecharAs(a => a.numero === numero);
  const fecharOutras = (numero: number) => fecharAs(a => a.numero !== numero);

  const fecharDoSemper = () => fecharAs(a => !!a.semper);
  /** A conta saiu: o que é do SEMPER sai da tela, menos o que ainda não foi salvo, que se perderia. */
  function tirarDoSemper() {
    fechadas.current = fechadas.current.filter(a => !a.semper);
    for (const a of atual.current.abas) if (a.semper && !naoSalvo(a)) tirarAba(a.numero);
  }

  /** Com tudo guardado nas cópias, o Leaf fecha sem perguntar e abre tudo de novo na próxima vez. */
  async function podeFecharTudo(): Promise<boolean> {
    const guardou = !ocupado.current && (await copias.guardarTudo());
    /** O que não vai para as cópias. */
    const deFora = atual.current.abas.filter(a => !guardou || a.semper);
    let pode = guardou && !deFora.some(naoSalvo);
    if (pode) return true;
    await umaDeCadaVez(async () => {
      pode = await podePerderTodas(deFora);
    });
    return pode;
  }

  /** Muda a aba de janela, com o que ainda não foi salvo. Sem destino, para uma nova. A janela que fica sem abas se fecha. */
  const levarParaJanela = (numero: number, destino: string | null) =>
    umaDeCadaVez(async () => {
      const sozinha = atual.current.abas.length < 2;
      if (!aba(numero) || (sozinha && !destino)) return;
      await copias.guardarTudo();
      levando.current = numero;
      try {
        await filas.current.get(numero);
        const { arquivo, numero: _, ...resto } = aba(numero)!;
        const levada = { ...resto, caminho: arquivo?.caminho ?? null };
        await (destino ? levarAba(destino, levada) : novaJanela(levada));
      } catch {
        return;   // a janela se fechou no meio: a aba fica onde está
      } finally {
        levando.current = null;
      }
      if (sozinha) await sumirComEstaJanela();
      else tirarAba(numero);
    });

  /** As abas que vieram de outra janela, por arrasto ou pelo menu. */
  async function receberAbas(vindas: AbaLevada[]) {
    for (const vinda of vindas) {
      await copias.conhecer(vinda.copia);
      acrescentar(abaVinda(vinda, ++ultimoNumero.current), true);
    }
  }

  /** A aba que já tem esse arquivo. */
  async function abaDoArquivo(arquivo: Arquivo | null) {
    for (const a of atual.current.abas) if (arquivo && a.arquivo && (await a.arquivo.isSameEntry(arquivo as FileSystemFileHandle))) return a;
    return null;
  }

  /** Se o arquivo já está aberto, nesta janela ou em outra, vai até ele. Em dois lugares, um acabaria apagando o que o outro salvou. */
  async function irAte(arquivo: Arquivo | null): Promise<boolean> {
    const jaAberta = await abaDoArquivo(arquivo);
    if (jaAberta) mostrar(jaAberta.numero);
    return !!jaAberta || (!!arquivo?.caminho && (await mostrarEmOutraJanela(arquivo.caminho)));
  }

  async function abrirDe(ler: () => Promise<ArquivoAberto | null>) {
    let escolhido: ArquivoAberto | null;
    try {
      escolhido = await ler();
    } catch (erro) {
      await umaDeCadaVez(() => perguntar(erro instanceof NaoEhTexto ? NAO_EH_TEXTO : FALHA_AO_ABRIR));
      return;
    }
    if (!escolhido) return;
    const { nome, arquivo, conteudo, antigo } = escolhido;
    if (!(await irAte(arquivo))) porAba(lerDocumento(conteudo, nome), { nome, arquivo, doLeaf: false }, conteudo, antigo);
  }

  // Fora da vez: há navegador que não avisa quando a pessoa fecha o seletor, e a vez ficaria presa.
  const abrir = async () => {
    if (!ocupado.current) await abrirDe(abrirArquivo);
  };

  const abrirEste = (arquivo: Arquivo) => abrirDe(() => lerArquivo(arquivo));
  const abrirCaminho = (caminho: string) => abrirEste(arquivoNativo(caminho));

  /** Os que a pessoa abriu pelo Windows, um depois do outro. */
  async function abrirPedidos(arquivos: Arquivo[]) {
    for (const arquivo of arquivos) await abrirEste(arquivo);
  }

  /** Traz de volta a última aba fechada: do arquivo, como ele está agora, ou com o que nela não tinha sido salvo. */
  async function reabrir() {
    if (ocupado.current) return;
    const fechada = fechadas.current.pop();
    if (!fechada) return;
    if (fechada.semper && !fechada.semper.nova && !naoSalvo(fechada)) await abrirAnotacao(fechada.semper.id);
    else if (fechada.arquivo && !naoSalvo(fechada)) await abrirEste(fechada.arquivo);
    else if (!(await irAte(fechada.arquivo))) acrescentar({ ...fechada, numero: ++ultimoNumero.current, copia: crypto.randomUUID() });
  }

  const sozinho = useRef(salvarSozinho);
  sozinho.current = salvarSozinho;
  useEffect(() => {
    const espera = setTimeout(() => sozinho.current(), ESPERA_PARA_SALVAR);
    return () => clearTimeout(espera);
  }, [estado.abas]);
  useEffect(() => {
    const tentar = () => sozinho.current();
    const relogio = setInterval(tentar, ESPERA_PARA_TENTAR);
    window.addEventListener('online', tentar);
    window.addEventListener('blur', tentar);
    return () => {
      clearInterval(relogio);
      window.removeEventListener('online', tentar);
      window.removeEventListener('blur', tentar);
    };
  }, []);

  // Fechar a página com mudanças: o navegador pergunta antes.
  useEffect(() => {
    if (!algumaMudanca) return;
    const segurar = (evento: BeforeUnloadEvent) => evento.preventDefault();
    window.addEventListener('beforeunload', segurar);
    return () => window.removeEventListener('beforeunload', segurar);
  }, [algumaMudanca]);

  const daJanela = useRef({ abrirPedidos, podeFecharTudo, levarParaJanela, receberAbas });
  daJanela.current = { abrirPedidos, podeFecharTudo, levarParaJanela, receberAbas };
  // Só depois das cópias: um arquivo com mudanças guardadas volta com elas, e não uma segunda vez.
  const { retomadas } = copias;
  useEffect(() => (instalado() && retomadas ? aoPedirArquivos(arquivos => void daJanela.current.abrirPedidos(arquivos)) : undefined), [retomadas]);
  useEffect(() => {
    if (!instalado()) return;
    const paradas = [
      aoFecharJanela(() => daJanela.current.podeFecharTudo()),
      aoPediremAba((numero, destino) => void daJanela.current.levarParaJanela(numero, destino)),
      aoChegarAbas(vindas => daJanela.current.receberAbas(vindas))
    ];
    return () => paradas.forEach(parar => parar());
  }, []);

  // Antes de tudo voltar, o que está na tela ainda não é a sessão: anotá-lo apagaria a da última vez.
  const abertos = estado.abas.flatMap(a => a.arquivo?.caminho ?? []).join('\n');
  useEffect(() => {
    if (instalado() && retomadas) void informarAbertos(abertos ? abertos.split('\n') : []);
  }, [abertos, retomadas]);

  return {
    ...estado, noSemper, pergunta, mudar, mostrar, andar, mostrarPosicao, mover, moverDeLado, novo, abrir, abrirDoLeaf, salvar, salvarComo, exportar, imprimir: imprimirDocumento,
    renomear, moverDePasta, abrirCaminho, abrirAnotacao, novaAnotacao, mudarPastaDaAnotacao, fecharDoSemper, tirarDoSemper,
    fechar, fecharOutras, reabrir, podeReabrir: () => fechadas.current.length > 0, levarParaJanela, copias, recuperar
  };
}
