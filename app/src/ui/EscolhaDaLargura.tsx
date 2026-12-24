// O botão do alto que escolhe a largura do texto. O painel é o "popover" do navegador: o Esc e o clique fora já o fecham.
import { LARGURAS, type Largura } from '../arquivos/preferencias';
import { Icone } from '../editor/Icone';

const PAINEL = 'painel-da-largura';

interface Props {
  largura: Largura;
  aoEscolher: (largura: Largura) => void;
}

export function EscolhaDaLargura({ largura, aoEscolher }: Props) {
  return (
    <div className="escolha-da-largura">
      <button type="button" className="topo-botao" aria-label="Largura do texto" title="Largura do texto" popoverTarget={PAINEL}>
        <Icone nome="largura" />
      </button>
      <fieldset id={PAINEL} className="painel" popover="auto">
        <legend>Largura do texto</legend>
        {LARGURAS.map(opcao => (
          <label key={opcao.largura}>
            <input type="radio" name="largura" checked={opcao.largura === largura} onChange={() => aoEscolher(opcao.largura)} />
            {opcao.nome}
          </label>
        ))}
      </fieldset>
    </div>
  );
}
