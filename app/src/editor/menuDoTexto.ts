// O menu que o "/" abre no texto. O que ele oferece está em regras/menuDeInserir.ts; a lista na tela é a do CodeMirror.
import { autocompletion, type CompletionContext, type CompletionResult } from '@codemirror/autocomplete';
import { EditorState, type Extension } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import { itensDoMenu } from '../regras/menuDeInserir';
import type { Escolha } from '../regras/formatacao';

/** O "/" no começo da linha ou depois de um espaço, e o que se escreveu para procurar. "e/ou" e "24/12" não abrem o menu. */
const BARRA = /(?:^|\s)\/[\p{L}\d]*$/u;

interface Opcoes {
  /** Se o menu pode abrir onde está o cursor (no código e na tabela, "/" é só uma barra). */
  podeAbrir: (state: EditorState, posicao: number) => boolean;
  /** Põe no editor o resultado do item escolhido. */
  aoEscolher: (view: EditorView, resultado: Escolha) => void;
}

export function menuDoTexto({ podeAbrir, aoEscolher }: Opcoes): Extension {
  const opcoes = (contexto: CompletionContext): CompletionResult | null => {
    const escrito = contexto.matchBefore(BARRA);
    if (!escrito || !podeAbrir(contexto.state, contexto.pos)) return null;
    const barra = escrito.from + escrito.text.indexOf('/');
    return {
      from: barra,
      filter: false,
      options: itensDoMenu(contexto.state.sliceDoc(barra + 1, contexto.pos)).map(item => ({
        label: item.nome,
        detail: item.sinal,
        apply: (view, _opcao, de, ate) => {
          const texto = view.state.sliceDoc(0, de) + view.state.sliceDoc(ate);
          aoEscolher(view, item.aplicar({ texto, inicio: de, fim: de }));
        }
      }))
    };
  };
  return [
    autocompletion({ override: [opcoes], icons: false, tooltipClass: () => 'menu-do-texto' }),
    EditorState.phrases.of({ Completions: 'O que inserir' })
  ];
}
