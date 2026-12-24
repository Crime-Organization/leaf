// Localizar e substituir: o painel é o do CodeMirror (@codemirror/search), em português e só com o que a pessoa vê.
import { EditorState, type Extension } from '@codemirror/state';
import { keymap } from '@codemirror/view';
import { search, searchKeymap, SearchQuery, setSearchQuery } from '@codemirror/search';
import { linhaDaPosicao } from '../regras/aoVivo';
import { escondidosNoLeaf, type LinhaDoLeaf } from '../regras/leituraDoLeaf';

const EM_PORTUGUES = {
  Find: 'Localizar',
  Replace: 'Substituir por',
  next: 'Próximo',
  previous: 'Anterior',
  'match case': 'Diferenciar maiúsculas',
  'by word': 'Palavra inteira',
  replace: 'Substituir',
  'replace all': 'Substituir tudo',
  close: 'Fechar',
  'current match': 'Trecho achado',
  'on line': 'na linha',
  'replaced $ matches': '$ trechos substituídos',
  'replaced match on line $': 'Trecho substituído na linha $'
};

/** Os atalhos que ficam; os outros do pacote são de programador (vários cursores, ir para a linha). */
const ATALHOS = new Set(['Mod-f', 'F3', 'Mod-g', 'Escape']);

/** A busca só acha o que está à vista: substituir um "-" não pode desmanchar as listas nem as tabelas. */
export function buscaNoTexto(linhasDe: (state: EditorState) => LinhaDoLeaf[]): Extension {
  const aVista = (achado: string, state: EditorState, de: number, ate: number) => {
    const linhas = linhasDe(state);
    const n = linhaDaPosicao(linhas, de);
    const linha = linhas[n];
    if (linha.tipo === 'divisoria') return false;
    if (linha.tipo === 'tabela') {
      const separadora = linhas[n - 1]?.tipo === 'tabela' && linhas[n - 2]?.tipo !== 'tabela';
      return !separadora && !achado.includes('|');
    }
    return !escondidosNoLeaf(linha).some(e => e.inicio < ate && e.fim > de);
  };

  return [
    search({ top: true }),
    EditorState.phrases.of(EM_PORTUGUES),
    keymap.of(searchKeymap.filter(({ key }) => key && ATALHOS.has(key))),
    // O painel monta a busca sozinho; aqui ela ganha o filtro, e a "\" vale como letra.
    EditorState.transactionExtender.of(tr => {
      const nova = tr.effects.filter(e => e.is(setSearchQuery)).at(-1)?.value as SearchQuery | undefined;
      if (!nova || nova.test === aVista) return null;
      const { search: procurado, caseSensitive, wholeWord, replace } = nova;
      return { effects: setSearchQuery.of(new SearchQuery({ search: procurado, caseSensitive, wholeWord, replace, literal: true, test: aVista })) };
    })
  ];
}
