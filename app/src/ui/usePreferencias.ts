// O que a pessoa escolheu no menu. O que se escolhe numa janela vale também nas outras.
import { useEffect, useLayoutEffect, useState } from 'react';
import { CORRETOR, ESPACO, FONTE, guardar, LARGURA, PASTAS, preferida, SUMARIO, TAMANHO, TEMA, type ValorDe } from '../arquivos/preferencias';

const TODAS = { largura: LARGURA, tema: TEMA, fonte: FONTE, tamanho: TAMANHO, espaco: ESPACO, corretor: CORRETOR, sumario: SUMARIO, pastas: PASTAS };
type Nome = keyof typeof TODAS;
export type Preferencias = { [N in Nome]: ValorDe<(typeof TODAS)[N]> };

const ler = () => Object.fromEntries(Object.entries(TODAS).map(([nome, p]) => [nome, preferida<string>(p)])) as Preferencias;

export function usePreferencias() {
  const [preferencias, setPreferencias] = useState(ler);
  const { tema } = preferencias;
  // Antes de a tela aparecer, para ela não piscar na outra cor.
  useLayoutEffect(() => {
    document.documentElement.dataset.tema = tema;
  }, [tema]);
  useEffect(() => {
    const aoMudarEmOutra = () => setPreferencias(ler);
    window.addEventListener('storage', aoMudarEmOutra);
    return () => window.removeEventListener('storage', aoMudarEmOutra);
  }, []);

  function escolher<N extends Nome>(nome: N, valor: Preferencias[N]) {
    setPreferencias(p => ({ ...p, [nome]: valor }));
    guardar<string>(TODAS[nome], valor);
  }
  return { preferencias, escolher };
}
