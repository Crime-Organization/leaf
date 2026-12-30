// O salvamento automático: guarda sozinho o que ainda não foi salvo, traz de volta na próxima vez e percebe quando outro
// computador mexeu no mesmo documento. Os arquivos da pessoa nunca são tocados daqui.
import { useEffect, useRef, useState } from 'react';
import { escreverDocumento, nomeDoArquivo } from '../regras/arquivoMarkdown';
import { aQueVale, arquivoDaCopia, porDocumento, recuperaveis, venceu, type AbaGuardada, type Copia, type CopiaLida } from '../regras/copias';
import type { Pergunta } from '../ui/JanelaDePergunta';
import { apagarArquivoDeCopia, apagarCopia, baixarTudo, copiaNaPasta, gravarCopia, lerCopias, type Situacao } from './copias';
import { instalado, janelaNova } from './nativos';
import { emBranco, naoSalvo, nomeDaAba, type Aberto } from './useDocumentos';

/** Quanto esperar depois da última tecla para guardar: 1 segundo. */
const ESPERA_PARA_GUARDAR = 1000;

const O_OUTRO = 'Usar o do outro computador';
const O_DAQUI = 'Usar o deste computador';
const A_MAIS_ANTIGA = 'Usar a mais antiga';
const A_MAIS_NOVA = 'Usar a mais nova';

const quando = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

/** O que se sabe da última cópia de uma aba. */
interface Guardada {
  revisao: string;
  /** A última que se viu na pasta. */
  naPasta: string | null;
  /** A que ela substituiu: com a pasta fora do ar, é a que continua lá. */
  base: string | null;
  /** O texto que foi para ela. */
  texto: string;
  aba: AbaGuardada;
  descartada: boolean;
}

interface Dependencias {
  abas: Aberto[];
  abasDeAgora: () => Aberto[];
  /** Faz uma pergunta, se nenhuma outra estiver na tela. Diz null se não deu para perguntar agora. */
  perguntar: (pergunta: Pergunta) => Promise<{ resposta: string | null } | null>;
  /** Mostra numa aba o texto que veio de fora. */
  trocarTexto: (numero: number, aba: AbaGuardada) => void;
  /** Abre abas com o que estava guardado. */
  retomar: (abas: { copia: string; aba: AbaGuardada }[]) => Promise<void>;
}

export function useCopias({ abas, abasDeAgora, perguntar, trocarTexto, retomar }: Dependencias) {
  const [situacao, setSituacao] = useState<Situacao | null>(null);
  const [falhou, setFalhou] = useState(false);
  const guardadas = useRef(new Map<string, Guardada>());
  /** Uma ida ao disco de cada vez, na ordem. */
  const fila = useRef<Promise<unknown>>(Promise.resolve());
  const pronto = useRef(false);
  /** Quando o que estava guardado já voltou para a tela (ou não vai voltar). */
  const [retomadas, setRetomadas] = useState(!instalado());

  function naFila<T>(acao: () => Promise<T>): Promise<T> {
    const vez = fila.current.then(acao);
    fila.current = vez.catch(() => {});
    return vez;
  }

  const lembrar = (c: Copia, naPasta: string | null = c.revisao) =>
    guardadas.current.set(c.id, { revisao: c.revisao, naPasta, base: c.base, texto: escreverDocumento(c.aba.documento), aba: c.aba, descartada: c.descartada });

  async function gravar(id: string, aba: AbaGuardada, descartada: boolean, naPasta: string | null) {
    const copia: Copia = { id, revisao: crypto.randomUUID(), base: naPasta, quando: new Date().toISOString(), descartada, aba };
    const foi = await gravarCopia(copia);
    setSituacao(s => s && (s.foraDoAr === foi ? { ...s, foraDoAr: !foi } : s));
    lembrar(copia, foi ? copia.revisao : naPasta);
  }

  /** O que perdeu a vez continua podendo ser recuperado. */
  const guardarODescartado = (aba: AbaGuardada) => gravar(crypto.randomUUID(), aba, true, null);

  const paraGuardar = (a: Aberto): AbaGuardada => ({
    documento: a.documento, nome: a.nome, doLeaf: a.doLeaf, salvo: a.salvo, noDisco: a.noDisco,
    // Sem o arquivo neste computador, continua valendo o endereço do outro.
    caminho: a.arquivo?.caminho ?? guardadas.current.get(a.copia)?.aba.caminho ?? null
  });

  /** A cópia da pasta, se outro computador a mudou depois da nossa. */
  async function deOutro(id: string): Promise<Copia | null> {
    const nossa = guardadas.current.get(id);
    const la = nossa && (await copiaNaPasta(id));
    return la && ![nossa.revisao, nossa.naPasta, nossa.base].includes(la.revisao) ? la : null;
  }

  /** Guarda uma aba que mudou. Diz se ficou guardada. */
  async function guardarAba(a: Aberto): Promise<boolean> {
    if (a.semper) return true;   // o texto do SEMPER não fica neste computador: quem fecha o Leaf pergunta por ele
    const nossa = guardadas.current.get(a.copia);
    if (!naoSalvo(a) || emBranco(a)) {
      if (nossa && !nossa.descartada) await descartarAba(a);
      return true;
    }
    const texto = escreverDocumento(a.documento);
    if (nossa?.texto === texto) return true;
    const outra = await deOutro(a.copia);
    if (outra && escreverDocumento(outra.aba.documento) !== texto) {
      const pergunta = await perguntar({
        titulo: 'O texto mudou em outro computador',
        texto: `"${nomeDaAba(a)}" foi mudado aqui e também em outro computador (${quando(outra.quando)}). Qual deve ficar? O outro vai para a lista de recuperar, no menu.`,
        opcoes: [O_OUTRO],
        cancelar: O_DAQUI
      });
      if (!pergunta) return false;
      if (pergunta.resposta === O_OUTRO) {
        await guardarODescartado(paraGuardar(abasDeAgora().find(b => b.numero === a.numero) ?? a));
        lembrar(outra);
        trocarTexto(a.numero, outra.aba);
        return true;
      }
      await guardarODescartado(outra.aba);
    }
    await gravar(a.copia, paraGuardar(a), false, outra?.revisao ?? nossa?.naPasta ?? null);
    return true;
  }

  /** Salvo no arquivo ou fechado: a cópia sai da próxima vez e entra na lista de recuperar. */
  async function descartarAba(a: Aberto) {
    const nossa = guardadas.current.get(a.copia);
    const perdido = naoSalvo(a) && !emBranco(a);
    if (!perdido && (!nossa || nossa.descartada)) return;
    const outra = await deOutro(a.copia);
    if (!outra) await gravar(a.copia, perdido ? paraGuardar(a) : nossa!.aba, true, nossa?.naPasta ?? null);
    else {
      lembrar(outra);   // o outro computador ainda está com ele: a cópia de lá fica
      if (perdido) await guardarODescartado(paraGuardar(a));
    }
  }

  /** Guarda tudo o que falta. Diz se nada ficou para trás. */
  const guardarTudo = () =>
    naFila(async () => {
      if (!instalado() || !pronto.current) return false;
      try {
        let tudo = true;
        for (const a of abasDeAgora()) tudo = (await guardarAba(a)) && tudo;
        setFalhou(false);
        return tudo;
      } catch {
        setFalhou(true);
        return false;
      }
    });

  const descartar = (a: Aberto) => {
    if (instalado() && pronto.current) naFila(() => descartarAba(a)).catch(() => setFalhou(true));
  };

  /** Entre as cópias do mesmo documento, fica com uma; a outra vai para a lista de recuperar. */
  async function escolherUma(grupo: CopiaLida[]): Promise<Copia> {
    let fica = grupo[0].copia;
    for (const { copia } of grupo.slice(1)) {
      let vale = aQueVale(fica, copia);
      if (!vale) {
        const [antiga, nova] = [fica, copia].sort((a, b) => a.quando.localeCompare(b.quando));
        const pergunta = await perguntar({
          titulo: 'Há duas versões do mesmo texto',
          texto: `"${nova.aba.nome ?? (nova.aba.documento.titulo.trim() || 'Documento sem título')}" foi mudado em dois computadores: em ${quando(antiga.quando)} e em ${quando(nova.quando)}. Qual deve ficar? A outra vai para a lista de recuperar, no menu.`,
          opcoes: [A_MAIS_ANTIGA],
          cancelar: A_MAIS_NOVA
        });
        vale = pergunta?.resposta === A_MAIS_ANTIGA ? antiga : nova;
      }
      const perdeu = vale === fica ? copia : fica;
      if (perdeu.revisao !== vale.revisao && vale.base !== perdeu.revisao) await guardarODescartado(perdeu.aba);
      fica = vale;
    }
    const naPasta = grupo.find(l => l.arquivo === arquivoDaCopia(fica.id))?.copia.revisao ?? null;
    if (grupo.length > 1) {
      await gravar(fica.id, fica.aba, fica.descartada, naPasta);
      for (const { arquivo } of grupo) if (arquivo !== arquivoDaCopia(fica.id)) await apagarArquivoDeCopia(arquivo);
    } else lembrar(fica);
    return fica;
  }

  /** Lê a pasta, resolve as repetidas e tira as vencidas. */
  async function arrumar(): Promise<Copia[]> {
    const { situacao: agora, lidas } = await lerCopias();
    setSituacao(agora);
    const ficam: Copia[] = [];
    for (const grupo of porDocumento(lidas)) {
      // Com a aba aberta, quem decide é guardarAba, que sabe o que está na tela.
      if (abasDeAgora().some(a => a.copia === grupo[0].copia.id)) {
        ficam.push(grupo[0].copia);
        continue;
      }
      const copia = await escolherUma(grupo);
      if (venceu(copia, Date.now())) await apagarCopia(copia.id);
      else ficam.push(copia);
    }
    return ficam;
  }

  /** O que outro computador mudou aparece aqui, se nesta aba não há nada novo. */
  async function atualizar() {
    for (const a of abasDeAgora()) {
      const outra = await deOutro(a.copia);
      const agora = abasDeAgora().find(b => b.numero === a.numero);
      if (!outra || !agora || guardadas.current.get(a.copia)?.texto !== escreverDocumento(agora.documento)) continue;
      lembrar(outra);
      trocarTexto(a.numero, outra.aba);
    }
  }

  const trazerDeVolta = async () => {
    // As que já se conheciam estão abertas em outra janela do Leaf.
    const conhecidas = new Set(guardadas.current.keys());
    const abertas = (await arrumar()).filter(c => !c.descartada && !conhecidas.has(c.id) && !abasDeAgora().some(a => a.copia === c.id));
    await retomar(abertas.map(({ id, aba }) => ({ copia: id, aba })));
  };

  /** A aba que veio de outra janela já tem a cópia dela. */
  async function conhecer(id: string) {
    const copia = await copiaNaPasta(id);
    if (copia) lembrar(copia);
  }

  const acoes = useRef({ guardarTudo, atualizar, trazerDeVolta });
  acoes.current = { guardarTudo, atualizar, trazerDeVolta };

  useEffect(() => {
    if (!instalado()) return;
    void naFila(async () => {
      try {
        // Só a primeira janela traz as abas de volta; a aba que veio de outra já tem a cópia dela.
        if (!janelaNova()) await acoes.current.trazerDeVolta();
        else {
          setSituacao((await lerCopias()).situacao);
          for (const a of abasDeAgora()) await conhecer(a.copia);
        }
        pronto.current = true;
      } catch {
        setFalhou(true);
      }
      setRetomadas(true);
    }).then(() => acoes.current.guardarTudo());
    const aoVoltar = () => void naFila(() => (pronto.current ? acoes.current.atualizar() : Promise.resolve())).catch(() => setFalhou(true));
    const aoSair = () => void acoes.current.guardarTudo();
    window.addEventListener('focus', aoVoltar);
    window.addEventListener('blur', aoSair);
    return () => {
      window.removeEventListener('focus', aoVoltar);
      window.removeEventListener('blur', aoSair);
    };
  }, []);

  useEffect(() => {
    if (!instalado()) return;
    const espera = setTimeout(() => void acoes.current.guardarTudo(), ESPERA_PARA_GUARDAR);
    return () => clearTimeout(espera);
  }, [abas]);

  /** As que dá para recuperar, lidas agora. */
  const listar = () => naFila(async () => recuperaveis(await arrumar()));

  /** Baixa em .md tudo o que há nas cópias, também o que está aberto. Diz se a pessoa escolheu onde. */
  async function baixar() {
    await guardarTudo();
    return naFila(async () =>
      baixarTudo((await arrumar()).map(({ aba }) => [aba.nome ?? nomeDoArquivo(aba.documento.titulo), escreverDocumento(aba.documento)]))
    );
  }

  /** Depois de trocar a pasta ou a chave, lê de novo o que há nela. */
  const relerTudo = () => naFila(() => acoes.current.trazerDeVolta());

  return { situacao, falhou, retomadas, conhecer: (id: string) => naFila(() => conhecer(id)), guardarTudo, descartar, listar, baixar, relerTudo };
}

export type Copias = ReturnType<typeof useCopias>;
