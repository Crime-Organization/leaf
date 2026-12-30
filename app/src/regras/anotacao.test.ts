import { describe, expect, it } from 'vitest';
import { conteudoDaAnotacao, documentoDaAnotacao, problemaNaAnotacao, TAMANHO_DO_TEXTO } from './anotacao';

describe('a anotação do SEMPER', () => {
  it('dado um texto que começa com linhas em branco ou com "# ", então ele chega inteiro ao documento', () => {
    for (const texto of ['\n\numa linha', '# outro título\n\ntexto', '---\na: b\n---\n']) expect(documentoDaAnotacao({ titulo: 'T', texto }).texto).toBe(texto);
  });

  it('dada a quebra de linha do Windows, então não conta como mudança', () => {
    expect(conteudoDaAnotacao({ titulo: 'T', texto: 'a\r\nb' })).toBe(conteudoDaAnotacao({ titulo: 'T', texto: 'a\nb' }));
  });

  it('dado o que o banco recusa, então diz antes; no limite, aceita', () => {
    expect(problemaNaAnotacao({ titulo: '  ', texto: '' })).toContain('título');
    expect(problemaNaAnotacao({ titulo: 'x'.repeat(301), texto: '' })).toContain('300');
    expect(problemaNaAnotacao({ titulo: 'T', texto: 'x'.repeat(TAMANHO_DO_TEXTO + 1) })).toContain('200.000');
    expect(problemaNaAnotacao({ titulo: 'T', texto: '🙂'.repeat(TAMANHO_DO_TEXTO) })).toBeNull();
  });
});
