// O jsdom não mede texto; o CodeMirror mede para pôr o menu, a barra do trecho e as linhas no lugar.
if (typeof Range !== 'undefined') {
  Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect ??= () => new DOMRect();
}
