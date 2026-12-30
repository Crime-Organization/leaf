// As pastas do SEMPER ao lado do texto, em árvore, como no Obsidian. Só aparece com a conta ligada.
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Icone } from '../editor/Icone';
import { arvoreDePastas, caminhoDaPasta, porNome, type NoDaPasta } from '../regras/pastas';
import type { AnotacaoDaLista } from '../semper/banco';
import type { Semper } from '../semper/useSemper';
import { PinDoSemper } from './PinDoSemper';

interface Props {
  semper: Semper;
  /** A anotação à vista, se for uma. */
  aVista: { id: string; pasta: string | null } | undefined;
  aoAbrir: (id: string) => void;
  /** Uma anotação nova na pasta, ou fora de todas. */
  aoCriar: (pasta: string | null) => void;
  /** Mostra a janela de guardar os documentos neste computador. */
  aoGuardarAqui: () => void;
}

const nivelDe = (nivel: number) => ({ '--recuo': nivel }) as CSSProperties;

export function PastasDoSemper({ semper, aVista, aoAbrir, aoCriar, aoGuardarAqui }: Props) {
  const { pastas, anotacoes, entrada, erro, lendo, guarda, faltam } = semper;
  const [abertas, setAbertas] = useState<ReadonlySet<string>>(new Set());
  const arvore = useMemo(() => arvoreDePastas(pastas), [pastas]);
  const porPasta = useMemo(() => {
    const conhecidas = new Set(pastas.map(p => p.id));
    const grupos = Map.groupBy(anotacoes.toSorted((a, b) => porNome(a.titulo, b.titulo)), a => (a.pasta_id && conhecidas.has(a.pasta_id) ? a.pasta_id : null));
    return (pasta: string | null) => grupos.get(pasta) ?? [];
  }, [pastas, anotacoes]);

  // A anotação que passou a estar à vista aparece na árvore, com as pastas dela abertas.
  const { id, pasta = null } = aVista ?? {};
  useEffect(() => {
    if (pasta) setAbertas(antes => new Set([...antes, ...caminhoDaPasta(pastas, pasta).map(p => p.id)]));
  }, [id, pasta, pastas]);

  const abrirOuFechar = (pastaId: string) => setAbertas(antes => (antes.has(pastaId) ? new Set([...antes].filter(a => a !== pastaId)) : new Set([...antes, pastaId])));

  const linhaDaAnotacao = (a: AnotacaoDaLista, nivel: number) => (
    <li key={a.id}>
      <button type="button" className="pastas-linha" style={nivelDe(nivel)} title={a.titulo} aria-current={a.id === id ? 'page' : undefined} onClick={() => aoAbrir(a.id)}>
        <span>{a.titulo}</span>
      </button>
    </li>
  );
  const linhaDaPasta = ({ pasta: { id: pastaId, nome }, filhas }: NoDaPasta, nivel: number) => {
    const aberta = abertas.has(pastaId);
    const nela = porPasta(pastaId);
    return (
      <li key={pastaId}>
        <div className="pastas-pasta">
          <button type="button" className="pastas-linha" style={nivelDe(nivel)} title={nome} aria-expanded={aberta} onClick={() => abrirOuFechar(pastaId)}>
            <Icone nome="setinha" />
            <span>{nome}</span>
          </button>
          <button type="button" className="topo-botao" aria-label={`Nova anotação em ${nome}`} title="Nova anotação nesta pasta" onClick={() => aoCriar(pastaId)}>
            <Icone nome="novo" />
          </button>
        </div>
        {aberta && (
          <ul>
            {filhas.map(f => linhaDaPasta(f, nivel + 1))}
            {nela.map(a => linhaDaAnotacao(a, nivel + 1))}
            {!filhas.length && !nela.length && <li className="pastas-vazia" style={nivelDe(nivel + 1)}>Pasta vazia</li>}
          </ul>
        )}
      </li>
    );
  };

  const semInternet = entrada === 'semInternet';
  const problema = erro ?? (semInternet && !guarda ? 'Sem conexão com o SEMPER. Confira a internet.' : null);
  return (
    <nav className="pastas" aria-label="Pastas do SEMPER" aria-busy={lendo}>
      <div className="pastas-pasta">
        <h2>SEMPER</h2>
        <button type="button" className="topo-botao" aria-label="Ler de novo as pastas" title="Ler de novo" disabled={lendo} onClick={() => void semper.atualizar()}>
          <Icone nome="atualizar" />
        </button>
        <button type="button" className="topo-botao" aria-label="Nova anotação fora das pastas" title="Nova anotação" onClick={() => aoCriar(null)}>
          <Icone nome="novo" />
        </button>
      </div>
      {problema && <p role="alert">{problema}</p>}
      {semInternet && guarda && (guarda.aberta ? <p role="status">Sem internet: estes são os documentos deste computador.</p> : <PinDoSemper semper={semper} />)}
      {faltam > 0 && <p role="status">Guardando neste computador: {faltam === 1 ? 'falta 1 documento' : `faltam ${faltam} documentos`}.</p>}
      {entrada === 'dentro' && (!guarda || guarda.deOutra) && (
        <button type="button" className="pastas-linha pastas-convite" onClick={aoGuardarAqui}>
          Usar também sem internet…
        </button>
      )}
      {!problema && !lendo && !(semInternet && !guarda?.aberta) && !pastas.length && !anotacoes.length && <p>Nenhuma anotação. O "+" aqui em cima cria uma.</p>}
      <ul>
        {arvore.map(no => linhaDaPasta(no, 0))}
        {porPasta(null).map(a => linhaDaAnotacao(a, 0))}
      </ul>
    </nav>
  );
}
