// O texto em HTML, para copiar, exportar e imprimir. Lê com as mesmas regras do editor: o que sai é o que se vê na tela.
import type { TipoDaLinha } from './aoVivo';
import type { Alinhamento } from './formatacao';
import { LITERAL, lerTexto, pedacosNoLeaf, type LinhaDoLeaf, type PedacoDoLeaf } from './leituraDoLeaf';
import { lerTabela } from './tabela';

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
export const escaparHtml = (texto: string) => texto.replace(/[&<>"]/g, sinal => ESCAPES[sinal]);

const ETIQUETA_DA_MARCA: Record<PedacoDoLeaf['marcas'][number], string> = {
  negrito: 'strong', italico: 'em', tachado: 's', codigo: 'code', realce: 'mark', sublinhado: 'u', sobrescrito: 'sup', subscrito: 'sub'
};
const ALINHA: Record<NonNullable<Alinhamento>, string> = { esquerda: 'left', centro: 'center', direita: 'right' };
/** A caixinha da tarefa. Desenhada como letra, aparece igual no Word e no papel. */
const CAIXINHA = { marcada: '☑', vazia: '☐' };

/** Uma linha solta, com os destaques. As chamadas de nota viram números que levam a ela. */
function linhaEmHtml(texto: string): string {
  return pedacosNoLeaf(texto).map(({ texto: pedaco, marcas, link }) => {
    const literal = escaparHtml(pedaco);
    const comNotas = marcas.includes('codigo')
      ? literal
      : literal.replace(/(?<!\\)\[\^([^\]\s]+)\](?!\()/g, (_tudo, nome: string) => `<sup><a href="#nota-${encodeURIComponent(nome)}">${nome}</a></sup>`);
    const marcado = marcas.reduce((dentro, marca) => `<${ETIQUETA_DA_MARCA[marca]}>${dentro}</${ETIQUETA_DA_MARCA[marca]}>`, comNotas);
    return link ? `<a href="${escaparHtml(link)}">${marcado}</a>` : marcado;
  }).join('');
}

function tabelaEmHtml(texto: string): string {
  const { colunas, linhas } = lerTabela(texto)!;
  const fileira = (celulas: string[], tipo: 'th' | 'td') =>
    `<tr>${celulas.map((c, k) => {
      const como = colunas[k];
      return `<${tipo}${como ? ` style="text-align: ${ALINHA[como]}"` : ''}>${linhaEmHtml(c)}</${tipo}>`;
    }).join('')}</tr>`;
  const [cabecalho, ...dados] = linhas;
  return `<table><thead>${fileira(cabecalho, 'th')}</thead><tbody>${dados.map(l => fileira(l, 'td')).join('')}</tbody></table>`;
}

/** Um grupo de linhas seguidas que formam uma coisa só no HTML. */
type Grupo = { linhas: LinhaDoLeaf[]; ler: (l: LinhaDoLeaf) => string; texto: string };

const itens = (abre: string, fecha: string) => ({ linhas, ler }: Grupo) =>
  `<${abre}>${linhas.map(l => `<li>${linhaEmHtml(ler(l))}</li>`).join('')}</${fecha}>`;

const EM_HTML: Record<Exclude<TipoDaLinha, 'cerca'>, (grupo: Grupo) => string> = {
  // Linhas seguidas são um parágrafo só, com a quebra que se vê na tela.
  texto: ({ linhas, ler }) => {
    const [primeira] = linhas;
    if (primeira.nota === undefined) return `<p>${linhas.map(l => linhaEmHtml(ler(l))).join('<br>')}</p>`;
    return `<p class="nota" id="nota-${encodeURIComponent(primeira.nota)}"><sup>${escaparHtml(primeira.nota)}</sup> ${linhaEmHtml(ler(primeira))}</p>`;
  },
  titulo: ({ linhas: [l], ler }) => `<h${l.nivel}>${linhaEmHtml(ler(l))}</h${l.nivel}>`,
  lista: itens('ul', 'ul'),
  tarefa: ({ linhas, ler }) =>
    `<ul class="tarefas">${linhas.map(l => `<li>${CAIXINHA[l.marcada ? 'marcada' : 'vazia']} ${linhaEmHtml(ler(l))}</li>`).join('')}</ul>`,
  numerada: grupo => {
    const { inicio } = grupo.linhas[0];
    return itens(`ol start="${parseInt(grupo.texto.slice(inicio), 10)}"`, 'ol')(grupo);
  },
  citacao: ({ linhas, ler }) => {
    const [{ caixa }] = linhas;
    if (!caixa) return `<blockquote><p>${linhas.map(l => linhaEmHtml(ler(l))).join('<br>')}</p></blockquote>`;
    const [titulo, ...corpo] = linhas.map(l => linhaEmHtml(ler(l)));
    return `<blockquote class="caixa caixa-${caixa.estilo}"><p><strong>${titulo || escaparHtml(caixa.rotulo)}</strong></p>${corpo.length ? `<p>${corpo.join('<br>')}</p>` : ''}</blockquote>`;
  },
  codigo: ({ linhas, ler }) => `<pre><code>${escaparHtml(linhas.map(ler).join('\n'))}</code></pre>`,
  divisoria: () => '<hr>',
  tabela: ({ linhas, texto }) => tabelaEmHtml(texto.slice(linhas[0].inicio, linhas[linhas.length - 1].fim))
};
const SOZINHAS = new Set<TipoDaLinha>(['titulo', 'divisoria']);

/** O corpo do documento em HTML. */
export function corpoEmHtml(texto: string): string {
  const ler = (l: LinhaDoLeaf) => texto.slice(l.inicio + (LITERAL.has(l.tipo) ? 0 : l.prefixo), l.fim);
  const grupos: LinhaDoLeaf[][] = [];
  let anterior: LinhaDoLeaf | null = null;
  for (const l of lerTexto(texto)) {
    const vazia = l.tipo === 'texto' && l.inicio === l.fim;
    const junta = anterior?.tipo === l.tipo && !SOZINHAS.has(l.tipo) && l.nota === undefined && anterior.nota === undefined;
    if (!vazia && l.tipo !== 'cerca') {
      if (junta) grupos[grupos.length - 1].push(l);
      else grupos.push([l]);
    }
    anterior = vazia ? null : l;
  }
  return grupos.map(linhas => EM_HTML[linhas[0].tipo as Exclude<TipoDaLinha, 'cerca'>]({ linhas, ler, texto })).join('\n');
}

/** O documento com o título dele. */
export const documentoEmHtml = (titulo: string, texto: string) =>
  [titulo.trim() && `<h1>${escaparHtml(titulo.trim())}</h1>`, corpoEmHtml(texto)].filter(Boolean).join('\n');

/** Um arquivo .html completo, com o estilo dado, que abre sozinho em qualquer navegador. */
export const paginaEmHtml = (titulo: string, texto: string, estilo: string) => `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escaparHtml(titulo.trim() || 'Documento sem título')}</title>
<style>
${estilo.trim()}
</style>
</head>
<body>
<main class="folha">
${documentoEmHtml(titulo, texto)}
</main>
</body>
</html>
`;
