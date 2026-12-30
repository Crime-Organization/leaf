// Os emojis pelo nome em português. A lista é a do emojibase (as palavras são as do Unicode).
export interface Emoji {
  unicode: string;
  label: string;
  tags?: string[];
  order?: number;
}

/** Quantos aparecem de cada vez. */
const NA_LISTA = 60;

export const semAcento = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const comecaPalavra = (texto: string, busca: string) => semAcento(texto).split(/[\s-]+/).some(p => p.startsWith(busca));

/** Os que têm alguma palavra começada pela busca: primeiro os que a têm no nome, e o nome mais curto antes. */
export function acharEmojis(emojis: Emoji[], procurado: string): Emoji[] {
  const busca = semAcento(procurado);
  const peso = ({ label, tags = [] }: Emoji) =>
    comecaPalavra(label, busca) ? label.length : tags.some(t => comecaPalavra(t, busca)) ? NA_LISTA * NA_LISTA : null;
  return emojis
    .filter(e => e.order !== undefined)   // sem as letras soltas das bandeiras
    .flatMap(e => {
      const p = busca ? peso(e) : 0;
      return p === null ? [] : [{ e, p }];
    })
    .sort((a, b) => a.p - b.p || a.e.order! - b.e.order!)
    .slice(0, NA_LISTA)
    .map(({ e }) => e);
}
