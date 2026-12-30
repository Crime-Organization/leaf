// O arquivo .md no disco: ler e escrever no mesmo formato que o SEMPER exporta (D7 de docs/ARQUITETURA.md): as propriedades
// entre duas linhas "---", "# " e o título, e o texto. Abrir e salvar sem mexer em nada devolve o arquivo igual, letra por
// letra. As regras do nome do arquivo vêm de Crime-Organization/semper @ 52550909, app/src/regras/anotacaoEmMarkdown.ts.

/** O que o arquivo traz. O que o Leaf não edita fica guardado como veio, para voltar igual ao disco. */
export interface Documento {
  titulo: string;
  texto: string;
  /** As propriedades e as linhas em branco depois delas, como estavam no arquivo. Vazio: sem propriedades. */
  propriedades: string;
  /** As quebras de linha entre o título e o texto. */
  depoisDoTitulo: string;
  /** O título que veio do nome do arquivo, por não haver "# " no começo. Enquanto não mudar, não é escrito no texto. */
  tituloDoNome: string | null;
  /** A quebra de linha do arquivo: a do Windows ou a dos outros. */
  quebra: '\n' | '\r\n';
  /** A marca invisível que alguns programas do Windows põem no começo do arquivo, ou nada. */
  marcaDoComeco: string;
}

const MARCA_DO_COMECO = '\uFEFF';
/** As propriedades: entre linhas "---", com "chave:" logo na primeira. Sem isso, "---" é só uma linha divisória. */
const PROPRIEDADES = /^---[ \t]*\n[\p{L}\p{N}_-]+[ \t]*:[\s\S]*?\n---[ \t]*(?:\n+|$)/u;
/** O título na primeira linha, e as quebras que o separam do texto. */
const TITULO = /^# (\S.*)(\n+|$)/;
const LINHA_EM_BRANCO = '\n\n';
const EXTENSAO = /\.(md|markdown|txt)$/i;

export const documentoNovo = (titulo = '', texto = ''): Documento => ({
  titulo, texto, propriedades: '', depoisDoTitulo: LINHA_EM_BRANCO, tituloDoNome: null, quebra: '\n', marcaDoComeco: ''
});

export function lerDocumento(conteudo: string, nome: string): Documento {
  const marcaDoComeco = conteudo.startsWith(MARCA_DO_COMECO) ? MARCA_DO_COMECO : '';
  // shortcut: num arquivo que mistura as duas quebras, todas passam a ser a primeira que aparece.
  const quebra = /\r?\n/.exec(conteudo)?.[0] === '\r\n' ? '\r\n' : '\n';
  const inteiro = conteudo.slice(marcaDoComeco.length).replace(/\r\n?/g, '\n');
  const propriedades = PROPRIEDADES.exec(inteiro)?.[0] ?? '';
  const corpo = inteiro.slice(propriedades.length);
  const achado = TITULO.exec(corpo);
  const tituloDoNome = achado ? null : nome.replace(EXTENSAO, '');
  return {
    titulo: achado ? achado[1] : tituloDoNome!,
    texto: achado ? corpo.slice(achado[0].length) : corpo,
    propriedades,
    depoisDoTitulo: achado ? achado[2] : LINHA_EM_BRANCO,
    tituloDoNome,
    quebra,
    marcaDoComeco
  };
}

export function escreverDocumento(d: Documento): string {
  const comTitulo = d.titulo.trim() !== '' && d.titulo !== d.tituloDoNome;
  // Um arquivo que era só o título não tinha quebra nenhuma: o texto novo não pode grudar nele.
  const titulo = comTitulo ? `# ${d.titulo}${d.texto ? d.depoisDoTitulo || LINHA_EM_BRANCO : d.depoisDoTitulo}` : '';
  return d.marcaDoComeco + (d.propriedades + titulo + d.texto).replace(/\n/g, d.quebra);
}

// ---------- o nome do arquivo ----------
/** Abaixo dos 255 que o Windows e o Mac aceitam, para sobrar lugar ao "(1)" que o navegador põe quando o nome se repete. */
const TAMANHO_DO_NOME = 120;
/** O que o Windows ou o Mac não aceitam num nome de arquivo. */
const PROIBIDOS_NO_NOME = /[\\/:*?"<>|\p{Cc}]/gu;
/** Nomes que o Windows reserva para os aparelhos, com ou sem extensão (CON, NUL, COM1, LPT1…). */
const RESERVADOS_DO_WINDOWS = /^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i;
/** Pontos e espaços nas pontas: o Windows tira os do fim, e o ponto no começo esconde o arquivo no Mac. */
const PONTAS = /^[\s.]+|[\s.]+$/g;
const NOME_SEM_TITULO = 'Documento sem título';

/** O nome sem a extensão, e a extensão com o ponto. */
export function partesDoNome(nome: string): { base: string; extensao: string } {
  const extensao = EXTENSAO.exec(nome)?.[0] ?? '';
  return { base: nome.slice(0, nome.length - extensao.length), extensao };
}

/** Por que um arquivo não pode ter esse nome, ou null se pode. */
export function problemaNoNome(nome: string): string | null {
  const { base } = partesDoNome(nome);
  if (!base.trim()) return 'Escreva um nome.';
  if (base.search(PROIBIDOS_NO_NOME) >= 0) return 'O nome não pode ter \\ / : * ? " < > |';
  if (base.trim().replace(PONTAS, '') !== base.trim()) return 'O nome não pode começar nem acabar com ponto.';
  if (RESERVADOS_DO_WINDOWS.test(base)) return 'O Windows reserva esse nome. Escolha outro.';
  return base.length > TAMANHO_DO_NOME ? `O nome pode ter até ${TAMANHO_DO_NOME} letras.` : null;
}

/** O nome que o Leaf sugere: o título, sem o que o Windows e o Mac recusam. */
export function nomeDoArquivo(titulo: string): string {
  const limpo = titulo.replace(PROIBIDOS_NO_NOME, ' ').replace(/\s+/g, ' ').trim();
  const cortado = Array.from(limpo).slice(0, TAMANHO_DO_NOME).join('').replace(PONTAS, '');
  return `${!cortado || RESERVADOS_DO_WINDOWS.test(cortado) ? NOME_SEM_TITULO : cortado}.md`;
}
