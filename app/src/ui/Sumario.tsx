// O sumário ao lado do texto: os títulos do documento, e clicar num leva até ele.
import { useMemo, type CSSProperties } from 'react';
import { titulosDe } from '../regras/blocos';
import { lerTexto } from '../regras/leituraDoLeaf';

export function Sumario({ texto, aoIr }: { texto: string; aoIr: (lugar: number) => void }) {
  const titulos = useMemo(() => titulosDe(lerTexto(texto), texto), [texto]);
  /** O recuo conta a partir do maior título que o documento usa. */
  const maior = Math.min(...titulos.map(t => t.nivel));
  return (
    <nav className="sumario" aria-label="Sumário">
      <h2>Sumário</h2>
      {titulos.length === 0 && <p>Os títulos do documento aparecem aqui. Para fazer um, escreva / numa linha e escolha Título.</p>}
      {titulos.map(({ nivel, nome, lugar }) => (
        <button key={lugar} type="button" title={nome} style={{ '--recuo': nivel - maior } as CSSProperties} onClick={() => aoIr(lugar)}>
          {nome || 'Título vazio'}
        </button>
      ))}
    </nav>
  );
}
