import { describe, expect, it } from 'vitest';
import { documentoNovo, escreverDocumento, lerDocumento, nomeDoArquivo } from './arquivoMarkdown';

const DO_SEMPER = '---\ncodigo: A1\netiquetas:\n  - Prazo\n---\n\n# Réplica\n\nO texto.\n';

describe('lerDocumento', () => {
  it('dado um arquivo do SEMPER, então separa as propriedades, o título e o texto', () => {
    expect(lerDocumento(DO_SEMPER, 'x.md')).toMatchObject({ titulo: 'Réplica', texto: 'O texto.\n', tituloDoNome: null });
  });

  it('dado um arquivo sem título no começo, então o título é o nome do arquivo', () => {
    expect(lerDocumento('só texto', 'Minha nota.md')).toMatchObject({ titulo: 'Minha nota', texto: 'só texto' });
  });

  it('dada uma linha divisória no começo, então ela é texto, e não propriedades', () => {
    expect(lerDocumento('---\num texto\n---\n', 'x.md').texto).toBe('---\num texto\n---\n');
  });
});

describe('escreverDocumento', () => {
  it.each([
    DO_SEMPER,
    DO_SEMPER.replace(/\n/g, '\r\n'),
    '\uFEFF# Título\r\ntexto colado',
    '# Só o título',
    '# Com espaço no fim  \n\n\n\ntexto\n\n',
    'sem título',
    '## Nível dois\n\ntexto',
    '---\ntitle: a\n---',
    ''
  ])('dado o arquivo %j, quando abro e salvo sem mexer, então ele fica igual', conteudo => {
    expect(escreverDocumento(lerDocumento(conteudo, 'nota.md'))).toBe(conteudo);
  });

  it('dado um documento novo, então o título vai na primeira linha', () => {
    expect(escreverDocumento(documentoNovo('Nota', 'texto'))).toBe('# Nota\n\ntexto');
    expect(escreverDocumento(documentoNovo('', 'texto'))).toBe('texto');
  });

  it('dado um arquivo que era só o título, quando escrevo o texto, então ele não gruda no título', () => {
    expect(escreverDocumento({ ...lerDocumento('# A', 'a.md'), texto: 'b' })).toBe('# A\n\nb');
  });

  it('dado um arquivo sem título, quando mudo o título, então ele passa a ser escrito', () => {
    expect(escreverDocumento({ ...lerDocumento('texto', 'a.md'), titulo: 'Novo' })).toBe('# Novo\n\ntexto');
  });
});

describe('nomeDoArquivo', () => {
  it.each([
    ['Ação 12/2026: réplica?', 'Ação 12 2026 réplica.md'],
    ['  .oculto. ', 'oculto.md'],
    ['CON', 'Documento sem título.md'],
    ['', 'Documento sem título.md']
  ])('dado o título "%s", então o nome é "%s"', (titulo, nome) => {
    expect(nomeDoArquivo(titulo)).toBe(nome);
  });
});
