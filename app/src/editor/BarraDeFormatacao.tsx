// A barra de formatação: os nove botões do SEMPER, na ordem dele, com as regras de `regras/formatacao.ts`.
// Ela não mexe no texto: pede ao editor a escolha de agora e manda aplicar a regra.
import { comecarLink, terminarLink, ITENS_DA_BARRA, type ItemDaBarra } from './formatar';
import { Icone } from './Icone';
import type { ApiDoEditor, ModoDaMarcacao } from './EditorAoVivo';

/** O texto que a janela pede quando o botão de link precisa de um endereço. */
const TITULO_DO_ENDERECO = 'Endereço do link';
const ENDERECO_INICIAL = 'https://';

interface Props {
  /** O editor em uso. Enquanto ele não existe, os botões não fazem nada. */
  editor: ApiDoEditor | null;
  /** Como os sinais do Markdown estão aparecendo agora. */
  modoDaMarcacao: ModoDaMarcacao;
  /** Troca entre os sinais escondidos (o do SEMPER) e os sinais à vista, apagados. */
  aoTrocarModoDaMarcacao: () => void;
}

export function BarraDeFormatacao({ editor, modoDaMarcacao, aoTrocarModoDaMarcacao }: Props) {
  /** O botão do Link: tira o link se já houver um, senão pede o endereço. */
  function apertarLink() {
    if (!editor) return;
    const escolha = editor.escolha();
    if (!escolha) return;

    const comeco = comecarLink(escolha);
    if (comeco.tipo === 'tirar') {
      editor.aplicar(() => comeco.escolha);
      editor.focar();
      return;
    }

    const escrito = window.prompt(TITULO_DO_ENDERECO, ENDERECO_INICIAL);
    if (escrito === null) {
      editor.focar();
      return;
    }

    const fim = terminarLink(escolha, escrito);
    if (fim.tipo === 'por') editor.aplicar(() => fim.escolha);
    else if (fim.tipo === 'recusado') window.alert(fim.motivo);
    editor.focar();
  }

  function apertar(item: ItemDaBarra) {
    if (!editor) return;
    if (!item.regra) {
      apertarLink();
      return;
    }
    editor.aplicar(item.regra);
    editor.focar();
  }

  return (
    <div className="barra">
      <div className="caixa-formatada-barra" role="toolbar" aria-label="Formatação do texto">
        {ITENS_DA_BARRA.map(item => (
          <button
            key={item.rotulo}
            type="button"
            className="caixa-formatada-botao"
            aria-label={item.rotulo}
            title={item.rotulo}
            // O clique não tira o foco de onde a pessoa escreve.
            onMouseDown={evento => evento.preventDefault()}
            onClick={() => apertar(item)}
          >
            {item.letra ? (
              <span className={item.letra === 'B' ? 'barra-forte' : 'barra-italico'} aria-hidden="true">
                {item.letra}
              </span>
            ) : item.icone ? (
              <Icone nome={item.icone} />
            ) : null}
          </button>
        ))}
      </div>

      <button
        type="button"
        className="barra-modo"
        aria-pressed={modoDaMarcacao === 'suave'}
        onClick={aoTrocarModoDaMarcacao}
        title="Mostrar os sinais do Markdown, apagados; com o cursor na beirada da linha, dá para apagar e escrever em cima deles"
      >
        {modoDaMarcacao === 'suave' ? 'Marcação à vista' : 'Mostrar marcação'}
      </button>
    </div>
  );
}
