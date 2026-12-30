// As pastas do SEMPER: a árvore e o caminho de cada uma. Vem de Crime-Organization/semper @ 6599b3ef, app/src/regras/pastas.ts.
export interface Pasta { id: string; nome: string; pasta_mae_id: string | null }
/** Uma pasta na árvore, com as filhas dela (em ordem alfabética). */
export interface NoDaPasta { pasta: Pasta; filhas: NoDaPasta[] }

/** O separador do caminho na tela. */
const SEPARADOR_DO_CAMINHO = ' › ';

const emOrdem = new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true });
export const porNome = (a: string, b: string) => emOrdem.compare(a, b);

/**
 * A árvore das pastas, a partir da lista plana: no primeiro nível as que não têm mãe (ou cuja mãe não veio). Uma pasta presa num
 * ciclo (o banco não deixa, mas uma lista errada não pode travar a tela) entra uma vez só, no primeiro nível.
 */
export function arvoreDePastas(pastas: Pasta[]): NoDaPasta[] {
  const ordenadas = pastas.toSorted((a, b) => porNome(a.nome, b.nome));
  const ids = new Set(pastas.map(p => p.id));
  const usadas = new Set<string>();
  const montar = (pasta: Pasta): NoDaPasta => {
    usadas.add(pasta.id);
    return { pasta, filhas: ordenadas.filter(p => p.pasta_mae_id === pasta.id && !usadas.has(p.id)).map(montar) };
  };
  const raiz = ordenadas.filter(p => !p.pasta_mae_id || !ids.has(p.pasta_mae_id)).map(montar);
  for (const p of ordenadas) if (!usadas.has(p.id)) raiz.push(montar(p));
  return raiz;
}

/** O caminho até a pasta: do primeiro nível até ela mesma. Pasta que não está na lista: caminho vazio. */
export function caminhoDaPasta(pastas: Pasta[], id: string | null): Pasta[] {
  const caminho: Pasta[] = [];
  let atual = pastas.find(p => p.id === id);
  while (atual && !caminho.includes(atual)) {
    caminho.unshift(atual);
    const mae: string | null = atual.pasta_mae_id;
    atual = pastas.find(p => p.id === mae);
  }
  return caminho;
}

/** Cada pasta com o caminho escrito ("Escritório › Modelos"), em ordem, para uma lista de escolher. */
export const caminhosEscritos = (pastas: Pasta[]) =>
  pastas.map(p => ({ id: p.id, caminho: caminhoDaPasta(pastas, p.id).map(c => c.nome).join(SEPARADOR_DO_CAMINHO) })).sort((a, b) => porNome(a.caminho, b.caminho));
