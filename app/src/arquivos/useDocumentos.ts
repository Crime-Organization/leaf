// Os documentos abertos, um por aba: o que está escrito, em que arquivo fica e se já foi salvo. Quem fala com o disco é arquivos.ts.
import { useEffect, useMemo, useRef, useState } from 'react';
import { documentoNovo, escreverDocumento, lerDocumento, nomeDoArquivo, type Documento } from '../regras/arquivoMarkdown';
import type { Pergunta } from '../ui/JanelaDePergunta';
import { abrirArquivo, conteudoNoDisco, deixaEscolherOnde, gravar, NaoEhTexto, salvarComo as gravarEmOutro, type Arquivo, type ArquivoAberto } from './arquivos';
import { aoFecharJanela, aoPedirArquivos, instalado } from './nativos';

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
}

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
  texto: 'O arquivo não é um texto em UTF-8, o formato dos .md. Abri-lo assim trocaria os acentos. Salve-o como UTF-8 no programa de origem e tente de novo.'
};
const FALHA_AO_SALVAR: Pergunta = {
  titulo: 'Não foi possível salvar',
  texto: 'O arquivo não pôde ser gravado: ele pode ter sido apagado, movido ou estar sem permissão. O que você escreveu continua aqui.',
  opcoes: [OUTRO_ARQUIVO],
  cancelar: 'Cancelar'
};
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
  documento, numero, ...onde, salvo: escreverDocumento(documento), noDisco
});

/** Se a aba tem mudanças que ainda não foram para o arquivo. */
export const naoSalvo = (a: Aberto) => escreverDocumento(a.documento) !== a.salvo;
/** O nome da aba: o do arquivo ou, enquanto não há um, o título. */
export const nomeDaAba = (a: Aberto) => a.nome ?? (a.documento.titulo.trim() || 'Documento sem título');
/** Onde o documento está, da pasta de fora para a de dentro. O navegador só conta ao Leaf o nome do arquivo, nunca a pasta. */
export function enderecoDe(a: Aberto): { pastas: string[]; nome: string; explicacao?: string } {
  const caminho = a.arquivo?.caminho;
  if (a.nome && caminho) return { pastas: caminho.split('\\').filter(Boolean).slice(0, -1), nome: a.nome, explicacao: caminho };
  if (a.nome) return { pastas: ['Pasta não informada'], nome: a.nome, explicacao: 'O navegador só conta ao Leaf o nome do arquivo, e não a pasta em que ele está.' };
  return { pastas: [a.doLeaf ? 'Leaf' : 'Ainda sem arquivo'], nome: nomeDaAba(a) };
}
/** Uma aba nova em que nada se escreveu: abrir um arquivo a aproveita, em vez de deixá-la sobrando. */
const emBranco = (a: Aberto) => !a.nome && escreverDocumento(a.documento) === '';

/** As abas e a que está à vista. Há sempre pelo menos uma. */
interface Abas {
  abas: Aberto[];
  ativa: number;
}

export function useDocumentos(inicial: Documento) {
  const [estado, setEstado] = useState<Abas>(() => ({ abas: [abaCom(0, inicial, DO_LEAF)], ativa: 0 }));
  const ultimoNumero = useRef(0);
  const [pergunta, setPergunta] = useState<(Pergunta & { numero: number; responder: (opcao: string | null) => void }) | null>(null);
  /** Quantas perguntas já houve: cada uma é uma janela nova, mesmo que o texto se repita. */
  const perguntas = useRef(0);
  /** O estado de agora, para as ações que esperam o disco ou a resposta da pessoa. */
  const atual = useRef(estado);
  atual.current = estado;
  /** Uma ação de cada vez: dois Ctrl+S seguidos não gravam um por cima do outro. */
  const ocupado = useRef(false);

  const algumaMudanca = useMemo(() => estado.abas.some(naoSalvo), [estado.abas]);

  const aba = (numero: number) => atual.current.abas.find(a => a.numero === numero);
  const mudarAba = (numero: number, mudanca: (a: Aberto) => Aberto) =>
    setEstado(e => ({ ...e, abas: e.abas.map(a => (a.numero === numero ? mudanca(a) : a)) }));

  const mudar = (numero: number, mudanca: Partial<Pick<Documento, 'titulo' | 'texto'>>) =>
    mudarAba(numero, a => ({ ...a, documento: { ...a.documento, ...mudanca } }));

  const mostrar = (numero: number) => setEstado(e => ({ ...e, ativa: numero }));

  function porAba(documento: Documento, onde: Onde, noDisco?: string) {
    const nova = abaCom(++ultimoNumero.current, documento, onde, noDisco);
    setEstado(e => ({ abas: [...e.abas.filter(a => !(onde.nome && emBranco(a))), nova], ativa: nova.numero }));
  }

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

  /** Grava o documento da aba, no arquivo dela ou em outro. Diz se ficou salvo. */
  async function gravarDocumento(numero: number, outro = false): Promise<boolean> {
    const { documento, nome, arquivo, noDisco } = aba(numero)!;
    const conteudo = escreverDocumento(documento);
    const marcarSalvo = (onde: { nome: string; arquivo: Arquivo | null }) =>
      mudarAba(numero, a => ({ ...a, ...onde, salvo: conteudo, noDisco: conteudo }));

    async function emOutroArquivo() {
      const onde = await gravarEmOutro(nome ?? nomeDoArquivo(documento.titulo), conteudo);
      if (onde) marcarSalvo(onde);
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
    mostrar(fechando.numero);   // para a pessoa ver de que documento se fala
    const resposta = await perguntar({ ...HA_MUDANCAS, texto: `"${nomeDaAba(fechando)}" tem mudanças que ainda não foram salvas. ${HA_MUDANCAS.texto}` });
    return resposta === NAO_SALVAR || (resposta === SALVAR && (await gravarDocumento(fechando.numero)));
  }

  const fechar = (numero: number) =>
    umaDeCadaVez(async () => {
      const fechando = aba(numero);
      if (fechando && (await podePerder(fechando))) tirarAba(numero);
    });

  /** Pergunta por cada aba com mudanças. Nenhuma some antes da última resposta: cancelar no meio mantém todas. */
  async function podeFecharTudo(): Promise<boolean> {
    let pode = false;
    await umaDeCadaVez(async () => {
      for (const a of atual.current.abas) if (!(await podePerder(a))) return;
      pode = true;
    });
    return pode;
  }

  /** A aba que já tem esse arquivo. */
  async function abaDoArquivo(arquivo: Arquivo | null) {
    for (const a of atual.current.abas) if (arquivo && a.arquivo && (await a.arquivo.isSameEntry(arquivo as FileSystemFileHandle))) return a;
    return null;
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
    const { nome, arquivo, conteudo } = escolhido;
    // O mesmo arquivo em duas abas acabaria com uma apagando o que a outra salvou.
    const jaAberta = await abaDoArquivo(arquivo);
    if (jaAberta) mostrar(jaAberta.numero);
    else porAba(lerDocumento(conteudo, nome), { nome, arquivo, doLeaf: false }, conteudo);
  }

  // Fora da vez: há navegador que não avisa quando a pessoa fecha o seletor, e a vez ficaria presa.
  const abrir = async () => {
    if (!ocupado.current) await abrirDe(abrirArquivo);
  };

  /** Os que a pessoa abriu pelo Windows, um depois do outro. */
  async function abrirPedidos(arquivos: Arquivo[]) {
    for (const arquivo of arquivos) await abrirDe(async () => ({ nome: arquivo.name, arquivo, conteudo: await conteudoNoDisco(arquivo) }));
  }

  // Fechar a página com mudanças: o navegador pergunta antes.
  useEffect(() => {
    if (!algumaMudanca) return;
    const segurar = (evento: BeforeUnloadEvent) => evento.preventDefault();
    window.addEventListener('beforeunload', segurar);
    return () => window.removeEventListener('beforeunload', segurar);
  }, [algumaMudanca]);

  const acoes = useRef({ salvar, salvarComo, abrir });
  acoes.current = { salvar, salvarComo, abrir };

  const daJanela = useRef({ abrirPedidos, podeFecharTudo });
  daJanela.current = { abrirPedidos, podeFecharTudo };
  useEffect(() => {
    if (!instalado()) return;
    const pararPedidos = aoPedirArquivos(arquivos => void daJanela.current.abrirPedidos(arquivos));
    const pararFechar = aoFecharJanela(() => daJanela.current.podeFecharTudo());
    return () => {
      pararPedidos();
      pararFechar();
    };
  }, []);

  useEffect(() => {
    const ATALHOS: Record<string, keyof typeof acoes.current> = { 'Ctrl+s': 'salvar', 'Ctrl+o': 'abrir', F12: 'salvarComo' };
    const aoApertar = (evento: KeyboardEvent) => {
      const acao = ATALHOS[evento.ctrlKey || evento.metaKey ? `Ctrl+${evento.key.toLowerCase()}` : evento.key];
      if (!acao || evento.altKey || evento.shiftKey) return;
      evento.preventDefault();   // senão o navegador abriria ou salvaria a página, ou abriria as ferramentas dele (F12)
      if (!evento.repeat) void acoes.current[acao]();
    };
    window.addEventListener('keydown', aoApertar);
    return () => window.removeEventListener('keydown', aoApertar);
  }, []);

  return { ...estado, pergunta, mudar, mostrar, novo, abrir, abrirDoLeaf, salvar, salvarComo, fechar };
}
