// O que a pessoa escolheu no Leaf e vale para a próxima vez, guardado neste aparelho. Nada dos documentos fica aqui.

/** Uma escolha do menu: as opções, e a que vale enquanto a pessoa não escolhe. */
interface Preferencia<T extends string> {
  chave: string;
  opcoes: readonly { valor: T; nome: string }[];
  padrao: T;
}
export type ValorDe<P> = P extends Preferencia<infer T> ? T : never;

const preferencia = <T extends string>(chave: string, padrao: NoInfer<T>, opcoes: readonly { valor: T; nome: string }[]): Preferencia<T> => ({ chave, opcoes, padrao });

/** As larguras do texto. As medidas de cada uma ficam em estilo.css (`data-largura`). */
export const LARGURA = preferencia('leaf-largura', 'normal', [
  { valor: 'estreita', nome: 'Estreita' },
  { valor: 'normal', nome: 'Normal' },
  { valor: 'larga', nome: 'Larga' },
  { valor: 'inteira', nome: 'Janela inteira' }
]);

/** O tema. As cores ficam em estilo.css (`data-tema`); o automático é o do aparelho. */
export const TEMA = preferencia('leaf-tema', 'automatico', [
  { valor: 'automatico', nome: 'Automático' },
  { valor: 'claro', nome: 'Claro' },
  { valor: 'escuro', nome: 'Escuro' }
]);

/** A letra do texto. As de cada uma ficam em estilo.css (`data-fonte`, `data-tamanho` e `data-espaco`). */
export const FONTE = preferencia('leaf-fonte', 'lato', [
  { valor: 'lato', nome: 'Lato' },
  { valor: 'sistema', nome: 'Do aparelho' },
  { valor: 'serifa', nome: 'Com serifa' },
  { valor: 'maquina', nome: 'De máquina' }
]);
export const TAMANHO = preferencia('leaf-tamanho', 'normal', [
  { valor: 'pequeno', nome: 'Pequeno' },
  { valor: 'normal', nome: 'Normal' },
  { valor: 'grande', nome: 'Grande' },
  { valor: 'maior', nome: 'Muito grande' }
]);
export const ESPACO = preferencia('leaf-espaco', 'normal', [
  { valor: 'justo', nome: 'Justo' },
  { valor: 'normal', nome: 'Normal' },
  { valor: 'folgado', nome: 'Folgado' }
]);

const LIGA = [
  { valor: 'ligado', nome: 'Ligado' },
  { valor: 'desligado', nome: 'Desligado' }
] as const;
export const CORRETOR = preferencia('leaf-corretor', 'ligado', LIGA);
export const SUMARIO = preferencia('leaf-sumario', 'desligado', LIGA);
/** As pastas do SEMPER, ao lado do texto. Só aparecem com a conta ligada. */
export const PASTAS = preferencia('leaf-pastas', 'ligado', LIGA);

/** O zoom da tela, em porcentagem. */
export const ZOOM = { chave: 'leaf-zoom' };

/** A versão do Leaf que a pessoa já usou aqui. As boas-vindas só aparecem quando ela muda. */
export const VERSAO_VISTA = { chave: 'leaf-versao-vista' };

/** O que está guardado, ou null. O navegador pode negar o acesso ao que se guarda (no modo restrito). */
export function guardado({ chave }: { chave: string }): string | null {
  try {
    return localStorage.getItem(chave);
  } catch {
    return null;
  }
}

/** O que a pessoa escolheu, ou o padrão. */
export function preferida<T extends string>({ opcoes, padrao, ...onde }: Preferencia<T>): T {
  const guardada = guardado(onde);
  return opcoes.find(o => o.valor === guardada)?.valor ?? padrao;
}

export function guardar<T extends string>({ chave }: { chave: string; padrao?: T }, valor: NoInfer<T>) {
  try {
    localStorage.setItem(chave, valor);
  } catch {
    // Sem poder guardar, a escolha vale até fechar o Leaf.
  }
}
