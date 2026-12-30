// Um documento aberto: o título grande e o texto. A barra de formatação aparece junto do trecho escolhido; em tela de toque, em que
// essa não existe, fica uma no alto.
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { BarraDeFormatacao } from '../editor/BarraDeFormatacao';
import { EditorAoVivo, porToque, type ApiDoEditor } from '../editor/EditorAoVivo';

interface Props {
  titulo: string;
  texto: string;
  /** Se é a aba ativa. As outras ficam montadas, mas escondidas. */
  aVista: boolean;
  /** Se o corretor do aparelho sublinha os erros. */
  corretor: boolean;
  aoMudar: (mudanca: { titulo?: string; texto?: string }) => void;
  aoPronto: (api: ApiDoEditor) => void;
}

export function DocumentoNaTela({ titulo, texto, aVista, corretor, aoMudar, aoPronto }: Props) {
  /** O editor, para a barra de formatação. */
  const [api, setApi] = useState<ApiDoEditor | null>(null);

  // Quem troca de aba quer escrever nela. No celular, o foco abriria o teclado.
  useEffect(() => {
    if (aVista && !porToque()) api?.focar();
  }, [aVista, api]);

  return (
    <main className="area" hidden={!aVista}>
      <div className="coluna">
        <input
          className="titulo"
          value={titulo}
          onChange={evento => aoMudar({ titulo: evento.target.value })}
          placeholder="Documento sem título"
          aria-label="Título do documento"
          maxLength={300}
          spellCheck={corretor}
        />
        {porToque() && <BarraDeFormatacao editor={api} />}
        <EditorAoVivo
          texto={texto}
          titulo={titulo}
          corretor={corretor}
          aoMudarTitulo={novo => aoMudar({ titulo: novo })}
          aoMudar={novo => aoMudar({ texto: novo })}
          aoPronto={pronta => {
            setApi(pronta);
            aoPronto(pronta);
          }}
        />
        {api && createPortal(<BarraDeFormatacao editor={api} noTrecho />, api.lugarDaBarra)}
      </div>
    </main>
  );
}
