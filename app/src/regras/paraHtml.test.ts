import { describe, expect, it } from 'vitest';
import { corpoEmHtml, paginaEmHtml } from './paraHtml';

describe('o texto em HTML', () => {
  it.each([
    ['parágrafos', 'a\nb\n\nc', '<p>a<br>b</p>\n<p>c</p>'],
    ['títulos', '## Um **dois**\n##### Fundo', '<h2>Um <strong>dois</strong></h2>\n<h5>Fundo</h5>'],
    ['destaques', '*i* ~~r~~ ==m== `<b>` <u>s</u> x<sup>2</sup>', '<p><em>i</em> <s>r</s> <mark>m</mark> <code>&lt;b&gt;</code> <u>s</u> x<sup>2</sup></p>'],
    ['um link', '[Leaf](https://leaf.test/?a=1&b=2)', '<p><a href="https://leaf.test/?a=1&amp;b=2">Leaf</a></p>'],
    ['listas', '- a\n- b\n\n3. c\n4. d', '<ul><li>a</li><li>b</li></ul>\n<ol start="3"><li>c</li><li>d</li></ol>'],
    ['tarefas', '- [x] a\n- [ ] b', '<ul class="tarefas"><li>☑ a</li><li>☐ b</li></ul>'],
    ['citação', '> a\n> b', '<blockquote><p>a<br>b</p></blockquote>'],
    ['uma caixa', '> [!TIP]\n> a', '<blockquote class="caixa caixa-dica"><p><strong>Dica</strong></p><p>a</p></blockquote>'],
    ['código', '```js\n<a>\n\n*b*\n```', '<pre><code>&lt;a&gt;\n\n*b*</code></pre>'],
    ['uma divisória', 'a\n\n---', '<p>a</p>\n<hr>'],
    ['uma tabela', '| a | b |\n| --- | ---: |\n| **1** | 2 |', '<table><thead><tr><th>a</th><th style="text-align: right">b</th></tr></thead><tbody><tr><td><strong>1</strong></td><td style="text-align: right">2</td></tr></tbody></table>'],
    ['uma nota', 'a[^1]\n\n[^1]: b', '<p>a<sup><a href="#nota-1">1</a></sup></p>\n<p class="nota" id="nota-1"><sup>1</sup> b</p>']
  ])('dado o texto com %s, então o HTML é o que se vê na tela', (_nome, texto, html) => {
    expect(corpoEmHtml(texto)).toBe(html);
  });

  it('dado um texto com HTML perigoso, então ele sai como letras', () => {
    expect(corpoEmHtml('<script>x</script> [a](javascript:alert)')).not.toMatch(/<script|href/);
  });

  it('dado o documento, então a página é completa, com o título escapado e o estilo', () => {
    const pagina = paginaEmHtml('A & B', 'texto', 'p {}');
    expect(pagina).toMatch(/^<!DOCTYPE html>/);
    expect(pagina).toContain('<title>A &amp; B</title>');
    expect(pagina).toContain('<h1>A &amp; B</h1>\n<p>texto</p>');
    expect(pagina).toContain('p {}');
  });
});
