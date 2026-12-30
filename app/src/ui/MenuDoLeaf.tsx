// O menu dos três tracinhos: o que se faz com o documento, a letra, a largura do texto e o tema.
// O painel é o "popover" do navegador: o Esc e o clique fora já o fecham.
import { CORRETOR, ESPACO, FONTE, LARGURA, TAMANHO, TEMA } from '../arquivos/preferencias';
import type { NomeDoIcone } from '../editor/formatar';
import { Icone } from '../editor/Icone';
import type { Preferencias, usePreferencias } from './usePreferencias';

const PAINEL = 'menu-do-leaf';

export interface ItemDoMenu {
  nome: string;
  atalho?: string;
  icone?: NomeDoIcone;
  /** Se é o que está à vista agora. */
  atual?: boolean;
  aoApertar: () => void;
}

/** Os botões de um painel, que se fecha quando um deles é apertado. */
export function BotoesDoPainel({ itens, painel }: { itens: ItemDoMenu[]; painel: string }) {
  return itens.map(({ nome, atalho, icone, atual, aoApertar }, i) => (
    <button
      key={i}
      type="button"
      className="painel-item"
      aria-label={atalho ? `${nome} (${atalho})` : nome}
      aria-current={atual || undefined}
      popoverTarget={painel}
      popoverTargetAction="hide"
      onClick={aoApertar}
    >
      {icone && <Icone nome={icone} />}
      {nome}
      {atalho && <kbd>{atalho}</kbd>}
    </button>
  ));
}

interface Props {
  itens: ItemDoMenu[];
  preferencias: Preferencias;
  aoEscolher: ReturnType<typeof usePreferencias>['escolher'];
}

interface PropsDaEscolha<T extends string> {
  titulo: string;
  className: string;
  opcoes: readonly { valor: T; nome: string }[];
  escolhida: T;
  aoEscolher: (valor: T) => void;
}

function Escolha<T extends string>({ titulo, className, opcoes, escolhida, aoEscolher }: PropsDaEscolha<T>) {
  return (
    <fieldset className={`escolha-do-menu ${className}`}>
      <legend>{titulo}</legend>
      {opcoes.map(({ valor, nome }) => (
        <label key={valor} className="painel-item">
          <input type="radio" name={className} checked={valor === escolhida} onChange={() => aoEscolher(valor)} />
          {nome}
        </label>
      ))}
    </fieldset>
  );
}

/** Uma escolha que cabe numa linha só. */
function EscolhaNaLinha<T extends string>({ titulo, opcoes, escolhida, aoEscolher }: Omit<PropsDaEscolha<T>, 'className'>) {
  return (
    <label className="painel-item">
      {titulo}
      <select value={escolhida} onChange={e => aoEscolher(e.target.value as T)}>
        {opcoes.map(({ valor, nome }) => <option key={valor} value={valor}>{nome}</option>)}
      </select>
    </label>
  );
}

export function MenuDoLeaf({ itens, preferencias: p, aoEscolher }: Props) {
  return (
    <>
      <button type="button" className="topo-botao botao-do-menu" aria-label="Menu" title="Menu" popoverTarget={PAINEL}>
        <Icone nome="menu" />
      </button>
      <div id={PAINEL} className="painel" popover="auto">
        <BotoesDoPainel itens={itens} painel={PAINEL} />
        <div className="escolha-do-menu">
          <EscolhaNaLinha titulo="Letra" opcoes={FONTE.opcoes} escolhida={p.fonte} aoEscolher={v => aoEscolher('fonte', v)} />
          <EscolhaNaLinha titulo="Tamanho da letra" opcoes={TAMANHO.opcoes} escolhida={p.tamanho} aoEscolher={v => aoEscolher('tamanho', v)} />
          <EscolhaNaLinha titulo="Espaço entre linhas" opcoes={ESPACO.opcoes} escolhida={p.espaco} aoEscolher={v => aoEscolher('espaco', v)} />
          <EscolhaNaLinha titulo="Corretor ortográfico" opcoes={CORRETOR.opcoes} escolhida={p.corretor} aoEscolher={v => aoEscolher('corretor', v)} />
        </div>
        <Escolha titulo="Largura do texto" className="escolha-da-largura" opcoes={LARGURA.opcoes} escolhida={p.largura} aoEscolher={v => aoEscolher('largura', v)} />
        <Escolha titulo="Tema" className="escolha-do-tema" opcoes={TEMA.opcoes} escolhida={p.tema} aoEscolher={v => aoEscolher('tema', v)} />
      </div>
    </>
  );
}
