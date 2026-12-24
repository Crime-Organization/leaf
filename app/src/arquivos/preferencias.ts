// O que a pessoa escolheu no Leaf e vale para a próxima vez, guardado neste aparelho. Nada dos documentos fica aqui.

/** Uma escolha do menu: as opções, e a que vale enquanto a pessoa não escolhe. */
interface Preferencia<T extends string> {
  chave: string;
  opcoes: readonly { valor: T; nome: string }[];
  padrao: T;
}
type ValorDe<P> = P extends Preferencia<infer T> ? T : never;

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

export type Largura = ValorDe<typeof LARGURA>;
export type Tema = ValorDe<typeof TEMA>;

/** O que está guardado, ou o padrão. O navegador pode negar o acesso ao que se guarda (no modo restrito). */
export function preferida<T extends string>({ chave, opcoes, padrao }: Preferencia<T>): T {
  try {
    const guardada = localStorage.getItem(chave);
    return opcoes.find(o => o.valor === guardada)?.valor ?? padrao;
  } catch {
    return padrao;
  }
}

export function guardar<T extends string>({ chave }: Preferencia<T>, valor: NoInfer<T>) {
  try {
    localStorage.setItem(chave, valor);
  } catch {
    // Sem poder guardar, a escolha vale até fechar o Leaf.
  }
}
