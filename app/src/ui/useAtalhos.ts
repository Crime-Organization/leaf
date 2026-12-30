// Os atalhos do Leaf inteiro: arquivos, abas e janelas. Os de escrever e formatar são do editor.
import { useEffect, useRef } from 'react';
import { fecharEstaJanela, instalado, novaJanela, telaCheia } from '../arquivos/nativos';
import type { useDocumentos } from '../arquivos/useDocumentos';
import type { useZoom } from './useZoom';

type Documentos = Pick<
  ReturnType<typeof useDocumentos>,
  'ativa' | 'salvar' | 'salvarComo' | 'abrir' | 'novo' | 'fechar' | 'reabrir' | 'andar' | 'mostrarPosicao' | 'moverDeLado' | 'imprimir'
> & { escolherTudo: (comTitulo: boolean) => void; mostrarSumario: () => void; mostrarRecentes: () => void; pedirNome: (numero: number) => void; zoom: Pick<ReturnType<typeof useZoom>, 'aumentar' | 'diminuir' | 'normal'> };
type Atalhos = Record<string, (d: Documentos) => unknown>;

const EM_TODO_LUGAR: Atalhos = {
  'Ctrl+s': d => d.salvar(),
  'Ctrl+o': d => d.abrir(),
  F12: d => d.salvarComo(),
  'Ctrl+p': d => d.imprimir(),
  'Ctrl+a': d => d.escolherTudo(false),
  'Ctrl+Shift+a': d => d.escolherTudo(true),
  'Ctrl+Shift+e': d => d.mostrarSumario()
};

const nada = () => {};
/** Ctrl+1 a Ctrl+8 vão à aba dessa posição; o Ctrl+9 vai à última, como no Chrome. */
const POSICOES = [1, 2, 3, 4, 5, 6, 7, 8];

/** O navegador reserva estes para as abas e as janelas dele: só valem no Leaf instalado. */
const SO_INSTALADO: Atalhos = {
  'Ctrl+t': d => d.novo(),
  'Ctrl+w': d => d.fechar(d.ativa),
  'Ctrl+F4': d => d.fechar(d.ativa),
  'Ctrl+Shift+t': d => d.reabrir(),
  'Ctrl+Tab': d => d.andar(1),
  'Ctrl+PageDown': d => d.andar(1),
  'Ctrl+Shift+Tab': d => d.andar(-1),
  'Ctrl+PageUp': d => d.andar(-1),
  'Ctrl+Shift+PageDown': d => d.moverDeLado(1),
  'Ctrl+Shift+PageUp': d => d.moverDeLado(-1),
  ...Object.fromEntries(POSICOES.map(p => [`Ctrl+${p}`, (d: Documentos) => d.mostrarPosicao(p - 1)])),
  'Ctrl+9': d => d.mostrarPosicao(-1),
  'Ctrl+n': () => novaJanela(),
  'Ctrl+Shift+w': () => fecharEstaJanela(),
  // O "+" fica na tecla do "=", com o Shift ou sem ele.
  'Ctrl+=': d => d.zoom.aumentar(),
  'Ctrl++': d => d.zoom.aumentar(),
  'Ctrl+Shift++': d => d.zoom.aumentar(),
  'Ctrl+-': d => d.zoom.diminuir(),
  'Ctrl+0': d => d.zoom.normal(),
  'Ctrl+Shift+o': d => d.mostrarRecentes(),
  F2: d => d.pedirNome(d.ativa),
  F11: () => telaCheia(),
  // Recarregar a tela fecharia as abas.
  F5: nada,
  'Ctrl+F5': nada,
  'Ctrl+r': nada,
  'Ctrl+Shift+r': nada
};

const nomeDaTecla = (e: KeyboardEvent) =>
  (e.ctrlKey || e.metaKey ? 'Ctrl+' : '') + (e.shiftKey ? 'Shift+' : '') + (e.key.length === 1 ? e.key.toLowerCase() : e.key);

const ONDE_SE_ESCREVE = 'input, textarea, [contenteditable]';

/** Onde se escreve, estes são do próprio campo: numa célula ou no título, o Ctrl+A escolhe só o que está ali. */
const DO_CAMPO = new Set(['Ctrl+a']);
const ondeSeEscreve = ({ target }: Event) => target instanceof Element && target.closest(ONDE_SE_ESCREVE) !== null;

export function useAtalhos(documentos: Documentos) {
  const atuais = useRef(documentos);
  atuais.current = documentos;

  useEffect(() => {
    const atalhos = instalado() ? { ...EM_TODO_LUGAR, ...SO_INSTALADO } : EM_TODO_LUGAR;
    const aoApertar = (evento: KeyboardEvent) => {
      const tecla = nomeDaTecla(evento);
      const acao = atalhos[tecla];
      if (!acao || evento.altKey || (DO_CAMPO.has(tecla) && ondeSeEscreve(evento))) return;
      evento.preventDefault();   // senão o navegador abriria ou salvaria a página, ou abriria as ferramentas dele (F12)
      evento.stopPropagation();   // nem a tabela, em que o Tab anda pelas células
      if (!evento.repeat && !document.querySelector('dialog[open]')) void acao(atuais.current);
    };
    window.addEventListener('keydown', aoApertar, true);
    return () => window.removeEventListener('keydown', aoApertar, true);
  }, []);

  // Fora do texto, o botão direito traria o menu do navegador, que tem "Atualizar".
  useEffect(() => {
    if (!instalado()) return;
    const semMenu = (evento: MouseEvent) => {
      if (!ondeSeEscreve(evento)) evento.preventDefault();
    };
    window.addEventListener('contextmenu', semMenu);
    return () => window.removeEventListener('contextmenu', semMenu);
  }, []);
}
