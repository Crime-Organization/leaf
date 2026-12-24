// A fileira de abas: uma por documento aberto, com um ponto nas que têm mudanças por salvar, e o "+" que abre outra.
import { useEffect, useRef } from 'react';
import { Icone } from '../editor/Icone';
import { naoSalvo, nomeDaAba, type Aberto } from '../arquivos/useDocumentos';

/** O número que o navegador dá ao botão do scroll do mouse. */
const BOTAO_DO_SCROLL = 1;

interface Props {
  abas: Aberto[];
  ativa: number;
  aoMostrar: (numero: number) => void;
  aoFechar: (numero: number) => void;
  aoCriar: () => void;
}

export function Abas({ abas, ativa, aoMostrar, aoFechar, aoCriar }: Props) {
  const daVez = useRef<HTMLDivElement>(null);
  useEffect(() => {
    daVez.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });   // o jsdom dos testes não tem
  }, [ativa]);

  return (
    <>
      {/* A roda do mouse rola as abas de lado: não há barra de rolagem à vista. */}
      <nav className="abas" aria-label="Documentos abertos" onWheel={e => { e.currentTarget.scrollLeft += e.deltaY; }}>
        {abas.map(aba => {
          const { numero } = aba;
          const nome = nomeDaAba(aba);
          const porSalvar = naoSalvo(aba);
          const aVista = numero === ativa;
          return (
            <div
              key={numero}
              ref={aVista ? daVez : undefined}
              className={aVista ? 'aba ativa' : 'aba'}
              // Senão o Windows ligaria a rolagem automática.
              onMouseDown={e => { if (e.button === BOTAO_DO_SCROLL) e.preventDefault(); }}
              onAuxClick={e => { if (e.button === BOTAO_DO_SCROLL) aoFechar(numero); }}
            >
              <button
                type="button"
                className="aba-nome"
                aria-current={aVista ? 'page' : undefined}
                aria-label={porSalvar ? `${nome}, não salvo` : nome}
                title={porSalvar ? `${nome} (não salvo)` : nome}
                onClick={() => aoMostrar(numero)}
              >
                {porSalvar && <span className="aba-ponto" />}
                <span className="aba-texto">{nome.replace(/\.md$/i, '')}</span>
              </button>
              <button type="button" className="aba-fechar" aria-label={`Fechar ${nome}`} title="Fechar" onClick={() => aoFechar(numero)}>
                <Icone nome="fechar" />
              </button>
            </div>
          );
        })}
      </nav>
      <button type="button" className="topo-botao" aria-label="Novo documento" title="Novo documento" onClick={aoCriar}>
        <Icone nome="novo" />
      </button>
    </>
  );
}
