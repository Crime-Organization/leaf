// Minimizar, maximizar e fechar, na faixa das abas: a janela do Leaf instalado não tem a barra de título do Windows.
import { useEffect, useState } from 'react';
import { aoMaximizar, fecharEstaJanela, maximizarOuRestaurar, minimizar } from '../arquivos/nativos';
import type { NomeDoIcone } from '../editor/formatar';
import { Icone } from '../editor/Icone';

export function BotoesDaJanela() {
  const [maximizada, setMaximizada] = useState(false);
  useEffect(() => aoMaximizar(setMaximizada), []);

  const botoes: { nome: string; icone: NomeDoIcone; aoApertar: () => unknown }[] = [
    { nome: 'Minimizar', icone: 'minimizar', aoApertar: minimizar },
    maximizada
      ? { nome: 'Restaurar', icone: 'restaurar', aoApertar: maximizarOuRestaurar }
      : { nome: 'Maximizar', icone: 'maximizar', aoApertar: maximizarOuRestaurar },
    { nome: 'Fechar o Leaf', icone: 'fechar', aoApertar: fecharEstaJanela }
  ];
  return (
    <div className="botoes-da-janela" role="group" aria-label="Janela">
      {botoes.map(({ nome, icone, aoApertar }) => (
        <button key={nome} type="button" aria-label={nome} title={nome} onClick={aoApertar}>
          <Icone nome={icone} />
        </button>
      ))}
    </div>
  );
}
