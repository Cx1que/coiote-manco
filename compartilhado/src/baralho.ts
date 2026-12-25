export const NAIPES = ['copas', 'ouros', 'espadas', 'paus'] as const;
export type Naipe = (typeof NAIPES)[number];

export const VALORES = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'] as const;
export type Valor = (typeof VALORES)[number];

export interface Carta {
  /** Não revela a carta: é só a posição dela no baralho já embaralhado. */
  id: string;
  naipe: Naipe;
  valor: Valor;
}

/** Devolve um número de 0 (inclusive) a 1 (exclusivo), como Math.random. */
export type Sorteio = () => number;

export function embaralhar<Item>(itens: readonly Item[], sortear: Sorteio): Item[] {
  const embaralhados = [...itens];
  for (let ultimaPosicao = embaralhados.length - 1; ultimaPosicao > 0; ultimaPosicao--) {
    const posicaoSorteada = Math.floor(sortear() * (ultimaPosicao + 1));
    const itemGuardado = embaralhados[ultimaPosicao]!;
    embaralhados[ultimaPosicao] = embaralhados[posicaoSorteada]!;
    embaralhados[posicaoSorteada] = itemGuardado;
  }
  return embaralhados;
}

/** Um baralho novo de 52 cartas por mão, com ids que não se repetem entre uma mão e outra. */
export function criarBaralho(sortear: Sorteio, prefixoDosIds = 'carta'): Carta[] {
  const cartasEmOrdem = NAIPES.flatMap((naipe) => VALORES.map((valor) => ({ naipe, valor })));
  return embaralhar(cartasEmOrdem, sortear).map((carta, posicao) => ({ ...carta, id: `${prefixoDosIds}-${posicao}` }));
}
