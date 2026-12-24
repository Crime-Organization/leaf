// O menu dos três tracinhos: o que se faz com o documento, a largura do texto e o tema.
// O painel é o "popover" do navegador: o Esc e o clique fora já o fecham.
import { LARGURA, TEMA, type Largura, type Tema } from '../arquivos/preferencias';
import type { NomeDoIcone } from '../editor/formatar';
import { Icone } from '../editor/Icone';

const PAINEL = 'menu-do-leaf';

export interface ItemDoMenu {
  nome: string;
  atalho?: string;
  icone: NomeDoIcone;
  aoApertar: () => void;
}

interface Props {
  itens: ItemDoMenu[];
  largura: Largura;
  aoEscolherLargura: (largura: Largura) => void;
  tema: Tema;
  aoEscolherTema: (tema: Tema) => void;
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

export function MenuDoLeaf({ itens, largura, aoEscolherLargura, tema, aoEscolherTema }: Props) {
  return (
    <>
      <button type="button" className="topo-botao botao-do-menu" aria-label="Menu" title="Menu" popoverTarget={PAINEL}>
        <Icone nome="menu" />
      </button>
      <div id={PAINEL} className="painel" popover="auto">
        {itens.map(({ nome, atalho, icone, aoApertar }) => (
          <button
            key={nome}
            type="button"
            className="painel-item"
            aria-label={atalho ? `${nome} (${atalho})` : nome}
            popoverTarget={PAINEL}
            popoverTargetAction="hide"
            onClick={aoApertar}
          >
            <Icone nome={icone} />
            {nome}
            {atalho && <kbd>{atalho}</kbd>}
          </button>
        ))}
        <Escolha titulo="Largura do texto" className="escolha-da-largura" opcoes={LARGURA.opcoes} escolhida={largura} aoEscolher={aoEscolherLargura} />
        <Escolha titulo="Tema" className="escolha-do-tema" opcoes={TEMA.opcoes} escolhida={tema} aoEscolher={aoEscolherTema} />
      </div>
    </>
  );
}
