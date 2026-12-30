// O menu que o "/" abre no texto, e o dos emojis, que o ":" abre. O que ele oferece está em regras/menuDeInserir.ts; a lista na tela é a do CodeMirror.
import { autocompletion, startCompletion, type CompletionContext, type CompletionResult } from '@codemirror/autocomplete';
import { EditorState, type Extension } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import { acharEmojis, type Emoji } from '../regras/emojis';
import { itensDoMenu } from '../regras/menuDeInserir';
import type { Escolha } from '../regras/formatacao';

/** O "/" no começo da linha ou depois de um espaço, e o que se escreveu para procurar. "e/ou" e "24/12" não abrem o menu. */
const BARRA = /(?:^|\s)\/[\p{L}\d]*$/u;

/** O ":" e o nome do emoji. Com duas letras ou mais, para "nota: a" não abrir nada. */
const EMOJI = /(?:^|[\s(])(:[\p{L}]*)$/u;
const LETRAS_PARA_ABRIR = 2;
/** A lista só é lida quando a pessoa procura o primeiro emoji. */
const todosOsEmojis = async () => (await import('emojibase-data/pt/compact.json')).default as Emoji[];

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
          if (item.abreLista) startCompletion(view);
        }
      }))
    };
  };
  const emojis = async (contexto: CompletionContext): Promise<CompletionResult | null> => {
    const escrito = EMOJI.exec(contexto.matchBefore(EMOJI)?.text ?? '')?.[1];
    if (!escrito || (!contexto.explicit && escrito.length <= LETRAS_PARA_ABRIR) || !podeAbrir(contexto.state, contexto.pos)) return null;
    const achados = acharEmojis(await todosOsEmojis(), escrito.slice(1));
    if (contexto.aborted || !achados.length) return null;
    return {
      from: contexto.pos - escrito.length,
      filter: false,
      options: achados.map(({ unicode, label }) => ({ label: `${unicode} ${label}`, apply: unicode }))
    };
  };
  return [
    autocompletion({ override: [opcoes, emojis], icons: false, tooltipClass: () => 'menu-do-texto' }),
    EditorState.phrases.of({ Completions: 'O que inserir' })
  ];
}
