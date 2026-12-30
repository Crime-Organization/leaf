// No pé da tela, se a anotação à vista já está salva no SEMPER e, se não, por quê.
import { naoSalvo, type Aberto, type EstadoNoSemper as Estado } from '../arquivos/useDocumentos';

const PROBLEMA: Partial<Record<Estado['tipo'], string>> = {
  mudou: 'Não salvo: a anotação mudou no SEMPER. Aperte Ctrl+S para escolher qual fica',
  soLeitura: 'Só leitura: o que você escreve aqui não vai para o SEMPER'
};

export function EstadoNoSemper({ aberto, estado }: { aberto: Aberto; estado: Estado | undefined }) {
  if (!aberto.semper) return null;
  const falta = naoSalvo(aberto);
  if (falta && estado?.tipo === 'falha' && estado.guardada) return <span title={estado.texto}>Guardado neste computador. Sobe para o SEMPER quando houver conexão</span>;
  const problema = falta && estado && (estado.tipo === 'falha' ? `Não salvo: ${estado.texto} O Leaf tenta de novo sozinho` : PROBLEMA[estado.tipo]);
  if (problema) return <span className="problema-no-semper" role="alert">{problema}</span>;
  if (falta) return <span>Salvando no SEMPER…</span>;
  return <span>{aberto.semper.nova ? 'Escreva algo para criar a anotação no SEMPER' : 'Salvo no SEMPER'}</span>;
}
