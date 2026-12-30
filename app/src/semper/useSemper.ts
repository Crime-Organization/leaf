// A conta do SEMPER e a lista do que há lá, para a barra ao lado do texto. Sem internet, a lista é a da pasta deste computador, depois
// do PIN. O que está aberto nas abas é de useDocumentos.
import { useEffect, useRef, useState } from 'react';
import { instalado } from '../arquivos/nativos';
import { comOsPendentes } from '../regras/guardada';
import type { Pasta } from '../regras/pastas';
import { aoMudarConta, conferirConta, FalhaQuePassa, listar, sair as sairDaConta, type AnotacaoDaLista, type Entrada } from './banco';
import * as guardadas from './guardadas';

/** Ao voltar à janela, a lista só é lida de novo se a última leitura tem mais que isto: 1 minuto. */
const VALE_POR = 60_000;
/** Quanto esperar pelo SEMPER antes de mostrar o que há neste computador: 5 segundos. */
const ESPERA_PELO_SEMPER = 5000;

interface Lista { pastas: Pasta[]; anotacoes: AnotacaoDaLista[] }
interface Conta { entrada: Entrada | 'conferindo'; email: string; id: string }
const VAZIA: Lista = { pastas: [], anotacoes: [] };
const SEM_INTERNET: Conta = { entrada: 'semInternet', email: '', id: '' };

/** O que está guardado neste computador, se já abriu. */
async function listaDaqui(): Promise<Lista> {
  const [{ fichas }, pastas] = await Promise.all([guardadas.daqui(), guardadas.lerPastas()]);
  return { pastas, anotacoes: comOsPendentes(fichas.filter(f => !f.nova), fichas) };
}

/** A conta e, com ela ligada, a lista. Sem conexão, diz que está sem internet em vez de falhar. */
async function perguntarAoSemper(): Promise<{ conta: Conta; lida?: Lista }> {
  const conta = await conferirConta();
  if (conta.entrada !== 'dentro') return { conta };
  try {
    return { conta, lida: await listar() };
  } catch (erro) {
    if (erro instanceof FalhaQuePassa && erro.semConexao) return { conta: { ...SEM_INTERNET, email: conta.email } };
    throw erro;
  }
}

export function useSemper() {
  const [conta, setConta] = useState<Conta>({ entrada: instalado() ? 'conferindo' : 'fora', email: '', id: '' });
  const [lista, setLista] = useState<Lista>(VAZIA);
  /** A pasta deste computador, ou null se ele não guarda. `deOutra`: é de outra conta. */
  const [guarda, setGuarda] = useState<(guardadas.Situacao & { deOutra: boolean }) | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [erroNaPasta, setErroNaPasta] = useState<string | null>(null);
  /** Quantas anotações faltam baixar. */
  const [faltam, setFaltam] = useState(0);
  const [lendo, setLendo] = useState(false);
  const lidaEm = useRef(0);
  /** Só a leitura mais nova vale: uma antiga que demorou não desfaz o que veio depois. */
  const vez = useRef(0);

  /** Lê de novo a conta e, com ela ligada, a lista. */
  async function atualizar() {
    const esta = ++vez.current;
    const valendo = () => esta === vez.current;
    setLendo(true);
    try {
      let daqui = await guardadas.situacao().catch(() => null);   // sem o cofre do sistema, segue só com internet
      const pergunta = navigator.onLine ? perguntarAoSemper() : Promise.resolve({ conta: SEM_INTERNET, lida: undefined });
      // Com a pasta neste computador, não é preciso esperar uma rede que não responde.
      const demora = new Promise<null>(pronto => setTimeout(pronto, ESPERA_PELO_SEMPER, null));
      const resposta = await (daqui ? Promise.race([pergunta, demora]) : pergunta);
      if (!valendo()) return;
      if (!resposta) void pergunta.then(({ conta: { entrada } }) => {
        if (valendo() && entrada !== 'semInternet') void acoes.current.atualizar();
      }, () => {});
      const { conta: agora, lida } = resposta ?? { conta: SEM_INTERNET };

      let deOutra = false;
      if (daqui) {
        if (lida) deOutra = !(await guardadas.ligou(agora.id));
        else if (agora.entrada !== 'semInternet') await guardadas.trancar();   // a conta saiu
        daqui = await guardadas.situacao();
      }
      const aberta = !!daqui?.aberta;
      const guardada = aberta && (await listaDaqui());
      if (!valendo()) return;
      setGuarda(daqui && { ...daqui, deOutra });
      setConta({ ...agora, email: agora.email || daqui?.email || '' });
      if (lida) {
        lidaEm.current = Date.now();
        setLista(aberta ? { ...lida, anotacoes: comOsPendentes(lida.anotacoes, (await guardadas.daqui()).fichas) } : lida);
        if (aberta) void sincronizar(lida);
      } else if (guardada) setLista(guardada);
      else if (agora.entrada !== 'semInternet' || daqui) setLista(VAZIA);
      setErro(null);
    } catch (falha) {
      if (valendo()) setErro((falha as Error).message ?? String(falha));
    } finally {
      if (valendo()) setLendo(false);
    }
  }

  async function sincronizar({ pastas, anotacoes }: Lista) {
    try {
      await guardadas.sincronizar(pastas, anotacoes, setFaltam);
      setErroNaPasta(null);
    } catch (falha) {
      // A conexão que caiu no meio continua na próxima vez; a pasta é que a pessoa precisa resolver.
      if (!(falha instanceof FalhaQuePassa) && (await guardadas.situacao().catch(() => null))?.aberta) setErroNaPasta('O Leaf não conseguiu gravar na pasta deste computador. Confira se ela existe e se há espaço no disco.');
    }
  }

  /** Algo ficou à espera: sem internet, é daqui que a lista vem. */
  async function relerDaqui() {
    if (conta.entrada === 'semInternet' && guarda?.aberta) await listaDaqui().then(setLista, () => {});
  }

  /** Diz se o PIN abriu. */
  async function desbloquear(pin: string): Promise<boolean> {
    const abriu = await guardadas.desbloquear(pin);
    const daqui = await guardadas.situacao();
    setGuarda(daqui && { ...daqui, deOutra: false });
    if (abriu) setLista(await listaDaqui());
    return abriu;
  }

  async function comecar(pasta: string, pin: string) {
    await guardadas.comecar(pasta, pin, conta.id, conta.email);
    await atualizar();
  }

  /** Apaga o que está guardado neste computador. No SEMPER, nada muda. */
  async function pararDeGuardar() {
    await guardadas.esquecer();
    setErroNaPasta(null);
    await atualizar();
  }

  const acoes = useRef({ atualizar });
  acoes.current = { atualizar };
  useEffect(() => {
    if (!instalado()) return;
    const parar = aoMudarConta(() => void acoes.current.atualizar());   // avisa também logo ao abrir
    const aoVoltar = () => {
      if (Date.now() - lidaEm.current > VALE_POR) void acoes.current.atualizar();
    };
    window.addEventListener('focus', aoVoltar);
    window.addEventListener('online', aoVoltar);
    return () => {
      parar();
      window.removeEventListener('focus', aoVoltar);
      window.removeEventListener('online', aoVoltar);
    };
  }, []);

  async function sair() {
    await guardadas.esquecer();
    await sairDaConta();
    await atualizar();
  }

  return { ...conta, ...lista, guarda, faltam, erro: erro ?? erroNaPasta, lendo, atualizar, relerDaqui, desbloquear, comecar, pararDeGuardar, sair };
}

export type Semper = ReturnType<typeof useSemper>;
