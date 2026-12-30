// Onde o documento à vista está, no jeito do Obsidian: "Pasta / Pasta / nome", com o nome realçado.
import { enderecoDe, type Aberto } from '../arquivos/useDocumentos';

export function Endereco({ aberto, pastasDoSemper }: { aberto: Aberto; pastasDoSemper: string[] }) {
  const { pastas, nome, explicacao } = enderecoDe(aberto, pastasDoSemper);
  return (
    <div className="endereco" role="group" aria-label="Endereço do arquivo" title={explicacao}>
      {pastas.map((pasta, nivel) => (
        <span key={nivel}>{pasta} / </span>
      ))}
      <strong>{nome}</strong>
    </div>
  );
}
