// Como os bytes de um arquivo viram letras. O Leaf grava sempre em UTF-8; os outros formatos ele só lê.

/** O arquivo não é um texto: abri-lo e salvar o estragaria. */
export class NaoEhTexto extends Error {}

/** Os primeiros bytes que dizem que o texto é UTF-16, o "Unicode" do Bloco de Notas antigo. */
const UTF_16: { marca: [number, number]; nome: string }[] = [
  { marca: [0xff, 0xfe], nome: 'utf-16le' },
  { marca: [0xfe, 0xff], nome: 'utf-16be' }
];
/** O "ANSI" dos programas antigos do Windows em português. */
const ANSI = 'windows-1252';

export interface TextoLido {
  texto: string;
  /** Se estava num formato antigo: ao salvar, passa a UTF-8. */
  antigo: boolean;
}

export function lerLetras(conteudo: ArrayBuffer | Uint8Array): TextoLido {
  const bytes = new Uint8Array(conteudo);
  const utf16 = UTF_16.find(({ marca }) => marca[0] === bytes[0] && marca[1] === bytes[1]);
  if (utf16) return { texto: new TextDecoder(utf16.nome).decode(bytes), antigo: true };
  try {
    return { texto: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes), antigo: false };
  } catch {
    // Texto nenhum tem o byte zero; imagens, PDFs e documentos do Word têm.
    if (bytes.includes(0)) throw new NaoEhTexto();
    return { texto: new TextDecoder(ANSI).decode(bytes), antigo: true };
  }
}
