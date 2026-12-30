import { describe, expect, it } from 'vitest';
import lista from 'emojibase-data/pt/compact.json';
import { acharEmojis, type Emoji } from './emojis';

const achar = (busca: string) => acharEmojis(lista as Emoji[], busca).map(e => e.unicode);

describe('achar emojis', () => {
  it('dado o começo do nome, com ou sem acento, então acha, e o nome mais curto vem antes', () => {
    expect(achar('coracao')).toContain('❤️');
    expect(achar('coracao')[0]).toBe('🩷');
    expect(achar('coração')).toEqual(achar('coracao'));
    expect(achar('fogu')).toContain('🚀');
  });

  it('dada uma palavra que não existe, então não acha nada; sem palavra, então mostra os primeiros', () => {
    expect(achar('qwerty')).toEqual([]);
    expect(achar('')[0]).toBe('😀');
  });
});
