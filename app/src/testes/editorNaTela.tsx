// O que os testes de tela do editor têm em comum: a barra e o editor montados juntos, e o teclado.
import { act, render } from '@testing-library/react';
import { EditorView } from '@codemirror/view';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { BarraDeFormatacao } from '../editor/BarraDeFormatacao';
import { EditorAoVivo, type ApiDoEditor } from '../editor/EditorAoVivo';

// O jsdom não mede texto; o CodeMirror mede para pôr o menu e a barra do trecho no lugar.
Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList;
Range.prototype.getBoundingClientRect ??= () => new DOMRect();

let apiAtual: ApiDoEditor | null = null;

/** A api que a tela usa para mandar no editor. */
export const apiDoEditor = () => apiAtual!;

function Cenario({ inicial }: { inicial: string }) {
  const [texto, setTexto] = useState(inicial);
  const [api, setApi] = useState<ApiDoEditor | null>(null);
  apiAtual = api;
  return (
    <>
      <BarraDeFormatacao editor={api} />
      <EditorAoVivo texto={texto} aoMudar={setTexto} aoPronto={setApi} />
      {api && createPortal(<BarraDeFormatacao editor={api} noTrecho />, api.lugarDaBarra)}
    </>
  );
}

export function editorNaTela(): EditorView {
  // Com várias abas, o da que está à vista.
  const naTela = Array.from(document.querySelectorAll<HTMLElement>('.cm-editor')).find(e => !e.closest('[hidden]'))!;
  const view = EditorView.findFromDOM(naTela);
  if (!view) throw new Error('O editor não foi desenhado.');
  return view;
}

export function montarNaTela(inicial: string): EditorView {
  render(<Cenario inicial={inicial} />);
  const view = editorNaTela();
  act(() => view.focus());
  return view;
}

/** Escreve letra a letra onde está o cursor, como o teclado faz. */
export function digitar(texto: string) {
  for (const letra of texto) act(() => editorNaTela().dispatch(editorNaTela().state.replaceSelection(letra), { userEvent: 'input.type' }));
}

export const textoDoEditor = () => editorNaTela().state.doc.toString();
