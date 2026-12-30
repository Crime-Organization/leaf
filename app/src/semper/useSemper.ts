// A conta do SEMPER e a lista do que há lá, para a barra ao lado do texto. O que está aberto nas abas é de useDocumentos.
import { useEffect, useRef, useState } from 'react';
import { instalado } from '../arquivos/nativos';
import type { Pasta } from '../regras/pastas';
import { aoMudarConta, conferirConta, listar, sair as sairDaConta, type AnotacaoDaLista, type Entrada } from './banco';

/** Ao voltar à janela, a lista só é lida de novo se a última leitura tem mais que isto: 1 minuto. */
const VALE_POR = 60_000;

export function useSemper() {
  const [conta, setConta] = useState<{ entrada: Entrada | 'conferindo'; email: string }>({ entrada: instalado() ? 'conferindo' : 'fora', email: '' });
  const [lista, setLista] = useState<{ pastas: Pasta[]; anotacoes: AnotacaoDaLista[] }>({ pastas: [], anotacoes: [] });
  const [erro, setErro] = useState<string | null>(null);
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
      const agora = await conferirConta();
      if (!valendo()) return;
      setConta(agora);
      if (agora.entrada === 'dentro') {
        const lida = await listar();
        if (!valendo()) return;
        lidaEm.current = Date.now();
        setLista(lida);
      } else if (agora.entrada !== 'semInternet') setLista({ pastas: [], anotacoes: [] });
      setErro(null);
    } catch (falha) {
      if (valendo()) setErro((falha as Error).message);
    } finally {
      if (valendo()) setLendo(false);
    }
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
    await sairDaConta();
    await atualizar();
  }

  return { ...conta, ...lista, erro, lendo, atualizar, sair };
}

export type Semper = ReturnType<typeof useSemper>;
