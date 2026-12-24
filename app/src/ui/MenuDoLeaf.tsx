// O menu dos três tracinhos: o que se faz com o documento e a largura do texto.
// O painel é o "popover" do navegador: o Esc e o clique fora já o fecham.
import { LARGURAS, type Largura } from '../arquivos/preferencias';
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
}

export function MenuDoLeaf({ itens, largura, aoEscolherLargura }: Props) {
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
        <fieldset className="escolha-da-largura">
          <legend>Largura do texto</legend>
          {LARGURAS.map(opcao => (
            <label key={opcao.largura} className="painel-item">
              <input type="radio" name="largura" checked={opcao.largura === largura} onChange={() => aoEscolherLargura(opcao.largura)} />
              {opcao.nome}
            </label>
          ))}
        </fieldset>
      </div>
    </>
  );
}
