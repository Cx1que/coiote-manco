/** Relógio único das animações, em segundos. Fica em um objeto para dar para congelar a cena. */
export const relogio = {
  agora: (): number => performance.now() / 1000,
};

/** Vai de 0 a 1 entre início e fim, começando e terminando devagar. */
export function suavizar(valor: number, inicio: number, fim: number): number {
  const fracao = Math.min(1, Math.max(0, (valor - inicio) / (fim - inicio)));
  return fracao * fracao * (3 - 2 * fracao);
}

/** Aproxima um número do alvo na mesma velocidade em telas de 30, 60 ou 120 quadros. */
export function aproximar(atual: number, alvo: number, velocidade: number, segundos: number): number {
  return alvo + (atual - alvo) * Math.exp(-velocidade * segundos);
}
