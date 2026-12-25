export interface Contribuicao {
  /** Nulo para as fichas de quem saiu da mesa no meio da mão. */
  jogadorId: string | null;
  valor: number;
  /** Falso para quem desistiu: as fichas ficam no pote, mas a pessoa não pode mais ganhar. */
  concorre: boolean;
}

export interface Pote {
  valor: number;
  concorrentes: string[];
}

/**
 * Separa o pote principal dos paralelos. Quem entrou com tudo só disputa até o tanto que
 * conseguiu cobrir de cada adversário; o que passa disso vira outro pote, entre os demais.
 */
export function calcularPotes(contribuicoes: readonly Contribuicao[]): Pote[] {
  const concorrentes = contribuicoes.filter((contribuicao) => contribuicao.concorre && contribuicao.jogadorId !== null);
  const degraus = [...new Set(concorrentes.map((concorrente) => concorrente.valor))].sort((menor, maior) => menor - maior);
  const potes: Pote[] = [];
  let degrauAnterior = 0;

  for (const degrau of degraus) {
    potes.push({
      valor: somarFaixa(contribuicoes, degrauAnterior, degrau),
      concorrentes: concorrentes.filter((concorrente) => concorrente.valor >= degrau).map((concorrente) => concorrente.jogadorId!),
    });
    degrauAnterior = degrau;
  }
  // Fichas de quem apostou alto e depois saiu: ficam com quem ainda disputa o último pote.
  const ultimoPote = potes.at(-1);
  if (ultimoPote) ultimoPote.valor += somarFaixa(contribuicoes, degrauAnterior, Infinity);
  return potes.filter((pote) => pote.valor > 0);
}

/** Quanto todo mundo, junto, colocou entre um valor e outro. */
function somarFaixa(contribuicoes: readonly Contribuicao[], minimo: number, maximo: number): number {
  return contribuicoes.reduce((soma, { valor }) => soma + Math.max(0, Math.min(valor, maximo) - minimo), 0);
}
