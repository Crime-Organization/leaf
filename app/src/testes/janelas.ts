/** O jsdom não abre nem fecha o <dialog>; nos testes basta ele ficar aberto e avisar quando fecha. */
export function simularJanelas() {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
}
