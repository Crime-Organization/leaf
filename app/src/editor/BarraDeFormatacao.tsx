// A barra de formatação: os nove botões do SEMPER, na ordem dele, com as regras de `regras/formatacao.ts`.
// Ela não mexe no texto: pede ao editor a escolha de agora e manda aplicar a regra.
import { useState } from 'react';
import { createPortal } from 'react-dom';
import type { Escolha } from '../regras/formatacao';
import { comecarLink, terminarLink, ITENS_DA_BARRA, type ItemDaBarra } from './formatar';
import { Icone } from './Icone';
import { JanelaDoLink } from './JanelaDoLink';
import type { ApiDoEditor } from './EditorAoVivo';

interface Props {
  /** O editor em uso. Enquanto ele não existe, os botões não fazem nada. */
  editor: ApiDoEditor | null;
  /** A barra que aparece junto do trecho escolhido, em vez da que fica no alto. */
  noTrecho?: boolean;
}

export function BarraDeFormatacao({ editor, noTrecho = false }: Props) {
  /** O trecho que vai virar link, guardado enquanto a janela do endereço está aberta. */
  const [paraLink, setParaLink] = useState<Escolha | null>(null);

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

    setParaLink(escolha);
  }

  /** Põe o link com o endereço escrito, ou diz por que não dá. */
  function porOLink(escolha: Escolha, endereco: string): string | null {
    const fim = terminarLink(escolha, endereco);
    if (fim.tipo === 'por') editor?.aplicar(() => fim.escolha);
    return fim.tipo === 'recusado' ? fim.motivo : null;
  }

  function apertar(item: ItemDaBarra) {
    if (!editor) return;
    if (editor.naCelula()) {
      if (item.marca) editor.marcar(item.marca);
      return;
    }
    if (!item.regra) {
      apertarLink();
      return;
    }
    const escolha = editor.escolha();
    if (item.marca && escolha?.inicio === escolha?.fim) editor.marcar(item.marca);
    else editor.aplicar(item.regra);
    editor.focar();
  }

  return (
    <div className={noTrecho ? undefined : 'barra'}>
      <div className="caixa-formatada-barra" role="toolbar" aria-label={noTrecho ? 'Formatação do trecho escolhido' : 'Formatação do texto'}>
        {ITENS_DA_BARRA.map(item => (
          <button
            key={item.rotulo}
            type="button"
            // A barra do trecho some quando o foco sai do texto: o Tab não pode parar nela.
            tabIndex={noTrecho ? -1 : undefined}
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
      {/* Fora da barra: a do trecho some da tela quando a janela recebe o foco. */}
      {paraLink && createPortal(
        <JanelaDoLink
          aoConfirmar={endereco => porOLink(paraLink, endereco)}
          aoFechar={() => {
            setParaLink(null);
            editor?.focar();
          }}
        />,
        document.body
      )}
    </div>
  );
}
