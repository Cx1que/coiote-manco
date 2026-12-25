/** Um balde que enche aos poucos: aceita rajadas curtas, mas não uma enxurrada sem fim. */
export class LimiteDeMensagens {
  private saldo: number;
  private ultimaRecarga = Date.now();
  private recusadas = 0;

  constructor(
    private readonly capacidade = 80,
    private readonly recargaPorSegundo = 30,
    private readonly recusasToleradas = 300,
  ) {
    this.saldo = capacidade;
  }

  aceitar(): boolean {
    const agora = Date.now();
    this.saldo = Math.min(this.capacidade, this.saldo + ((agora - this.ultimaRecarga) / 1000) * this.recargaPorSegundo);
    this.ultimaRecarga = agora;
    if (this.saldo < 1) {
      this.recusadas++;
      return false;
    }
    this.saldo--;
    return true;
  }

  get passouDoTolerado(): boolean {
    return this.recusadas > this.recusasToleradas;
  }
}
