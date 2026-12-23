// O documento aberto: o que está escrito, em que arquivo fica e se já foi salvo. Quem fala com o disco é arquivos.ts.
import { useEffect, useMemo, useRef, useState } from 'react';
import { documentoNovo, escreverDocumento, lerDocumento, nomeDoArquivo, type Documento } from '../regras/arquivoMarkdown';
import type { Pergunta } from '../ui/JanelaDePergunta';
import { abrirArquivo, conteudoNoDisco, gravar, NaoEhTexto, salvarComo, type Arquivo } from './arquivos';

interface Aberto {
  documento: Documento;
  /** Muda a cada documento: o editor recomeça, para o Ctrl+Z não trazer o texto do anterior. */
  numero: number;
  /** O nome do arquivo, ou null enquanto não há um. */
  nome: string | null;
  arquivo: Arquivo | null;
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
const HA_MUDANCAS: Pergunta = {
  titulo: 'Salvar antes de sair deste documento?',
  texto: 'Há mudanças que ainda não foram salvas. Sem salvar, elas se perdem.',
  opcoes: [NAO_SALVAR, SALVAR],
  cancelar: 'Cancelar'
};

export function useDocumento(inicial: Documento) {
  const [aberto, setAberto] = useState<Aberto>(() => {
    const salvo = escreverDocumento(inicial);
    return { documento: inicial, numero: 0, nome: null, arquivo: null, salvo, noDisco: salvo };
  });
  const [pergunta, setPergunta] = useState<(Pergunta & { numero: number; responder: (opcao: string | null) => void }) | null>(null);
  /** Quantas perguntas já houve: cada uma é uma janela nova, mesmo que o texto se repita. */
  const perguntas = useRef(0);
  /** O estado de agora, para as ações que esperam o disco ou a resposta da pessoa. */
  const atual = useRef(aberto);
  atual.current = aberto;
  /** Uma ação de cada vez: dois Ctrl+S seguidos não gravam um por cima do outro. */
  const ocupado = useRef(false);

  const alterado = useMemo(() => escreverDocumento(aberto.documento) !== aberto.salvo, [aberto]);

  const mudar = (mudanca: Partial<Pick<Documento, 'titulo' | 'texto'>>) =>
    setAberto(a => ({ ...a, documento: { ...a.documento, ...mudanca } }));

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

  /** Grava o documento. Diz se ficou salvo. */
  async function gravarDocumento(): Promise<boolean> {
    const { documento, nome, arquivo, noDisco } = atual.current;
    const conteudo = escreverDocumento(documento);
    const marcarSalvo = (onde: { nome: string; arquivo: Arquivo | null }) =>
      setAberto(a => ({ ...a, ...onde, salvo: conteudo, noDisco: conteudo }));

    async function emOutroArquivo() {
      const onde = await salvarComo(nome ?? nomeDoArquivo(documento.titulo), conteudo);
      if (onde) marcarSalvo(onde);
      return onde !== null;
    }

    try {
      if (!arquivo || !nome) return await emOutroArquivo();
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

  /** Se dá para trocar de documento: nada a perder, ou a pessoa salvou, ou disse que não quer salvar. */
  async function podeTrocar(): Promise<boolean> {
    const { documento, salvo } = atual.current;
    if (escreverDocumento(documento) === salvo) return true;
    const resposta = await perguntar(HA_MUDANCAS);
    return resposta === SALVAR ? gravarDocumento() : resposta === NAO_SALVAR;
  }

  function trocar(documento: Documento, onde: Pick<Aberto, 'nome' | 'arquivo'>, noDisco: string) {
    setAberto(a => ({ documento, ...onde, numero: a.numero + 1, salvo: escreverDocumento(documento), noDisco }));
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

  const salvar = () => umaDeCadaVez(gravarDocumento);

  const novo = () =>
    umaDeCadaVez(async () => {
      if (await podeTrocar()) trocar(documentoNovo(), { nome: null, arquivo: null }, '');
    });

  async function abrir() {
    if (ocupado.current) return;
    // Fora da vez: há navegador que não avisa quando a pessoa fecha o seletor, e a vez ficaria presa. E o seletor vem antes da
    // pergunta porque o navegador só o abre logo depois de um clique.
    let escolhido: Awaited<ReturnType<typeof abrirArquivo>>;
    try {
      escolhido = await abrirArquivo();
    } catch (erro) {
      await umaDeCadaVez(() => perguntar(erro instanceof NaoEhTexto ? NAO_EH_TEXTO : FALHA_AO_ABRIR));
      return;
    }
    if (!escolhido) return;
    const { nome, arquivo, conteudo } = escolhido;
    await umaDeCadaVez(async () => {
      if (await podeTrocar()) trocar(lerDocumento(conteudo, nome), { nome, arquivo }, conteudo);
    });
  }

  // Fechar a página com mudanças: o navegador pergunta antes.
  useEffect(() => {
    if (!alterado) return;
    const segurar = (evento: BeforeUnloadEvent) => evento.preventDefault();
    window.addEventListener('beforeunload', segurar);
    return () => window.removeEventListener('beforeunload', segurar);
  }, [alterado]);

  const acoes = useRef({ salvar, abrir });
  acoes.current = { salvar, abrir };
  useEffect(() => {
    const ATALHOS: Record<string, keyof typeof acoes.current> = { s: 'salvar', o: 'abrir' };
    const aoApertar = (evento: KeyboardEvent) => {
      const acao = ATALHOS[evento.key.toLowerCase()];
      if (!acao || evento.altKey || evento.shiftKey || !(evento.ctrlKey || evento.metaKey)) return;
      evento.preventDefault();   // senão o navegador abriria ou salvaria a página
      if (!evento.repeat) void acoes.current[acao]();
    };
    window.addEventListener('keydown', aoApertar);
    return () => window.removeEventListener('keydown', aoApertar);
  }, []);

  const { documento, numero, nome } = aberto;
  return { titulo: documento.titulo, texto: documento.texto, numero, nome, alterado, pergunta, mudar, novo, abrir, salvar };
}
