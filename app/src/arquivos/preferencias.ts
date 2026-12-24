// O que a pessoa escolheu no Leaf e vale para a próxima vez, guardado neste aparelho. Nada dos documentos fica aqui.

/** As larguras do texto. As medidas de cada uma ficam em estilo.css (`data-largura`). */
export const LARGURAS = [
  { largura: 'estreita', nome: 'Estreita' },
  { largura: 'normal', nome: 'Normal' },
  { largura: 'larga', nome: 'Larga' },
  { largura: 'inteira', nome: 'Janela inteira' }
] as const;
export type Largura = (typeof LARGURAS)[number]['largura'];

const LARGURA_PADRAO: Largura = 'normal';
const CHAVE_DA_LARGURA = 'leaf-largura';

/** A largura guardada, ou a padrão. O navegador pode negar o acesso ao que se guarda (no modo restrito). */
export function larguraGuardada(): Largura {
  try {
    const guardada = localStorage.getItem(CHAVE_DA_LARGURA);
    return LARGURAS.find(l => l.largura === guardada)?.largura ?? LARGURA_PADRAO;
  } catch {
    return LARGURA_PADRAO;
  }
}

export function guardarLargura(largura: Largura) {
  try {
    localStorage.setItem(CHAVE_DA_LARGURA, largura);
  } catch {
    // Sem poder guardar, a escolha vale até fechar o Leaf.
  }
}
