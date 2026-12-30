// A setinha, que lista os documentos abertos, e a fileira de abas: uma por documento aberto, com um ponto nas que têm mudanças por salvar, e o "+" que abre outra.
// Arrastar muda a ordem ou, solta em outra janela do Leaf, leva a aba para lá; o botão direito abre o menu da aba.
import { useEffect, useRef, useState, type CSSProperties, type DragEvent } from 'react';
import { Icone } from '../editor/Icone';
import { estaJanela, type AbaArrastada } from '../arquivos/nativos';
import { naoSalvo, nomeDaAba, type Aberto } from '../arquivos/useDocumentos';
import { BotoesDoPainel, type ItemDoMenu } from './MenuDoLeaf';

/** O número que o navegador dá ao botão do scroll do mouse. */
const BOTAO_DO_SCROLL = 1;
const MENU = 'menu-da-aba';
const LISTA = 'lista-das-abas';
/** O que vai no arrasto. O tipo é só do Leaf: largar a aba em outro lugar não escreve nada nele. */
export const TIPO_DA_ABA = 'application/x-leaf-aba';

interface Props {
  abas: Aberto[];
  ativa: number;
  aoMostrar: (numero: number) => void;
  aoFechar: (numero: number) => void;
  aoCriar: () => void;
  /** Põe a primeira aba no lugar da segunda. */
  aoMover: (numero: number, lugarDe: number) => void;
  itensDaAba: (aba: Aberto) => ItemDoMenu[];
}

function MenuDaAba({ itens, x, y, aoSair }: { itens: ItemDoMenu[]; x: number; y: number; aoSair: () => void }) {
  const painel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    painel.current?.showPopover?.();   // o jsdom dos testes não tem
    painel.current?.querySelector('button')?.focus();
  }, []);
  return (
    <div
      ref={painel}
      id={MENU}
      className="painel menu-da-aba"
      popover="auto"
      role="group"
      aria-label="Opções da aba"
      style={{ '--x': `${x}px`, '--y': `${y}px` } as CSSProperties}
      onToggle={e => { if (e.newState === 'closed') aoSair(); }}
    >
      <BotoesDoPainel itens={itens} painel={MENU} />
    </div>
  );
}

export function Abas({ abas, ativa, aoMostrar, aoFechar, aoCriar, aoMover, itensDaAba }: Props) {
  const daVez = useRef<HTMLDivElement>(null);
  useEffect(() => {
    daVez.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });   // o jsdom dos testes não tem
  }, [ativa]);

  const arrastada = useRef<number | null>(null);
  /** Troca de lugar só depois do meio da outra aba: com larguras diferentes, trocar antes faria as duas pularem sem parar. */
  function arrastarSobre(evento: DragEvent, sobre: number) {
    const numero = arrastada.current;
    if (numero === null) return;
    evento.preventDefault();
    if (numero === sobre) return;
    const { left, width } = evento.currentTarget.getBoundingClientRect();
    const lugar = (n: number) => abas.findIndex(a => a.numero === n);
    const passouDoMeio = evento.clientX > left + width / 2;
    if (passouDoMeio === lugar(sobre) > lugar(numero)) aoMover(numero, sobre);
  }

  const [menu, setMenu] = useState<{ numero: number; x: number; y: number } | null>(null);
  const doMenu = menu && abas.find(a => a.numero === menu.numero);

  return (
    <>
      <button type="button" className="topo-botao" aria-label="Ver os documentos abertos" title="Ver os documentos abertos" popoverTarget={LISTA}>
        <Icone nome="setinha" />
      </button>
      <div id={LISTA} className="painel lista-das-abas" popover="auto">
        <BotoesDoPainel
          painel={LISTA}
          itens={abas.map(a => ({
            nome: naoSalvo(a) ? `${nomeDaAba(a)} (não salvo)` : nomeDaAba(a),
            atual: a.numero === ativa,
            aoApertar: () => aoMostrar(a.numero)
          }))}
        />
      </div>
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
              onContextMenu={e => {
                e.preventDefault();
                setMenu({ numero, x: e.clientX, y: e.clientY });
              }}
              draggable
              onDragStart={e => {
                arrastada.current = numero;
                e.dataTransfer.setData(TIPO_DA_ABA, JSON.stringify({ janela: estaJanela(), numero } satisfies AbaArrastada));
                e.dataTransfer.effectAllowed = 'move';
              }}
              onDragOver={e => arrastarSobre(e, numero)}
              onDrop={e => e.preventDefault()}
              onDragEnd={() => { arrastada.current = null; }}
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
      {menu && doMenu && <MenuDaAba key={`${menu.numero} ${menu.x} ${menu.y}`} itens={itensDaAba(doMenu)} x={menu.x} y={menu.y} aoSair={() => setMenu(null)} />}
    </>
  );
}
