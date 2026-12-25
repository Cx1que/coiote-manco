import { VALORES, type Carta, type Naipe, type Valor } from './baralho';

/** Da mais fraca para a mais forte: a posição na lista é a força da combinação. */
export const CATEGORIAS = [
  'cartaAlta',
  'par',
  'doisPares',
  'trinca',
  'sequencia',
  'flush',
  'fullHouse',
  'quadra',
  'straightFlush',
  'royalFlush',
] as const;
export type Categoria = (typeof CATEGORIAS)[number];

export interface Combinacao {
  categoria: Categoria;
  /** As cartas que contam, das mais importantes para as menos: primeiro o par, depois as que desempatam. */
  cartas: Carta[];
  /** Força de cada carta, na mesma ordem, para desempatar duas mãos da mesma categoria. */
  desempate: number[];
}

const CARTAS_NA_COMBINACAO = 5;

/** De 2 a 14: o ás é a carta mais alta. */
export const forcaDoValor = (valor: Valor): number => VALORES.indexOf(valor) + 2;

/** Melhor combinação de até cinco cartas. Antes do flop funciona também, com as duas da mão. */
export function melhorCombinacao(cartas: readonly Carta[]): Combinacao | null {
  if (cartas.length === 0) return null;
  let melhor: Combinacao | null = null;
  for (const escolhidas of gruposDeCinco(cartas)) {
    const combinacao = avaliar(escolhidas);
    if (!melhor || compararCombinacoes(combinacao, melhor) > 0) melhor = combinacao;
  }
  return melhor;
}

/** Positivo se a primeira ganha, negativo se perde, zero se dividem o pote. */
export function compararCombinacoes(primeira: Combinacao, segunda: Combinacao): number {
  const diferencaDeCategoria = CATEGORIAS.indexOf(primeira.categoria) - CATEGORIAS.indexOf(segunda.categoria);
  if (diferencaDeCategoria !== 0) return diferencaDeCategoria;
  for (const [posicao, forca] of primeira.desempate.entries()) {
    const diferenca = forca - (segunda.desempate[posicao] ?? 0);
    if (diferenca !== 0) return diferenca;
  }
  return 0;
}

/** Avalia no máximo cinco cartas, já escolhidas. */
function avaliar(cartas: readonly Carta[]): Combinacao {
  const grupos = agruparPorValor(cartas);
  const cartasEmOrdem = grupos.flat();
  const [maiorGrupo = 0, segundoGrupo = 0] = grupos.map((grupo) => grupo.length);
  const maoCompleta = cartas.length === CARTAS_NA_COMBINACAO;
  const saoDoMesmoNaipe = maoCompleta && cartas.every((carta) => carta.naipe === cartas[0]!.naipe);
  const sequencia = maoCompleta && maiorGrupo === 1 ? ordenarSequencia(cartasEmOrdem) : null;

  if (sequencia) {
    const vaiAteOAs = sequencia[0]!.valor === 'A';
    if (saoDoMesmoNaipe) return montar(vaiAteOAs ? 'royalFlush' : 'straightFlush', sequencia, 1);
    return montar('sequencia', sequencia, 1);
  }
  if (maiorGrupo === 4) return montar('quadra', cartasEmOrdem);
  if (maiorGrupo === 3 && segundoGrupo === 2) return montar('fullHouse', cartasEmOrdem);
  if (saoDoMesmoNaipe) return montar('flush', cartasEmOrdem);
  if (maiorGrupo === 3) return montar('trinca', cartasEmOrdem);
  if (maiorGrupo === 2) return montar(segundoGrupo === 2 ? 'doisPares' : 'par', cartasEmOrdem);
  return montar('cartaAlta', cartasEmOrdem);
}

/** Em uma sequência só a carta mais alta desempata; nas outras combinações, todas. */
function montar(categoria: Categoria, cartas: Carta[], cartasQueDesempatam = cartas.length): Combinacao {
  return { categoria, cartas, desempate: cartas.slice(0, cartasQueDesempatam).map((carta) => forcaDoValor(carta.valor)) };
}

/** Grupos maiores primeiro (a quadra, a trinca, o par) e, entre iguais, os de carta mais alta. */
function agruparPorValor(cartas: readonly Carta[]): Carta[][] {
  const grupos = new Map<Valor, Carta[]>();
  for (const carta of cartas) grupos.set(carta.valor, [...(grupos.get(carta.valor) ?? []), carta]);
  return [...grupos.values()].sort(
    (grupo, outroGrupo) => outroGrupo.length - grupo.length || forcaDoValor(outroGrupo[0]!.valor) - forcaDoValor(grupo[0]!.valor),
  );
}

/** Recebe cinco cartas diferentes, da maior para a menor. Em A-2-3-4-5 o ás vai para o fim e vale 1. */
function ordenarSequencia(cartas: Carta[]): Carta[] | null {
  const forcas = cartas.map((carta) => forcaDoValor(carta.valor));
  if (forcas[0]! - forcas[4]! === 4) return cartas;
  const comecaComAs = forcas[0] === 14 && forcas[1] === 5;
  return comecaComAs ? [...cartas.slice(1), cartas[0]!] : null;
}

function* gruposDeCinco(cartas: readonly Carta[], jaEscolhidas: readonly Carta[] = [], inicio = 0): Generator<readonly Carta[]> {
  const faltam = Math.min(CARTAS_NA_COMBINACAO, cartas.length) - jaEscolhidas.length;
  if (faltam === 0) {
    yield jaEscolhidas;
    return;
  }
  for (let posicao = inicio; posicao <= cartas.length - faltam; posicao++) {
    yield* gruposDeCinco(cartas, [...jaEscolhidas, cartas[posicao]!], posicao + 1);
  }
}

// ---------------------------------------------------------------------------
// Em português
// ---------------------------------------------------------------------------

export const NOMES_DAS_CATEGORIAS: Record<Categoria, string> = {
  cartaAlta: 'Carta alta',
  par: 'Par',
  doisPares: 'Dois pares',
  trinca: 'Trinca',
  sequencia: 'Sequência',
  flush: 'Flush',
  fullHouse: 'Full house',
  quadra: 'Quadra',
  straightFlush: 'Straight flush',
  royalFlush: 'Royal flush',
};

const NOMES_DOS_VALORES: Record<Valor, { um: string; varios: string }> = {
  '2': { um: 'dois', varios: 'dois' },
  '3': { um: 'três', varios: 'três' },
  '4': { um: 'quatro', varios: 'quatros' },
  '5': { um: 'cinco', varios: 'cincos' },
  '6': { um: 'seis', varios: 'seis' },
  '7': { um: 'sete', varios: 'setes' },
  '8': { um: 'oito', varios: 'oitos' },
  '9': { um: 'nove', varios: 'noves' },
  '10': { um: 'dez', varios: 'dez' },
  J: { um: 'valete', varios: 'valetes' },
  Q: { um: 'dama', varios: 'damas' },
  K: { um: 'rei', varios: 'reis' },
  A: { um: 'ás', varios: 'ases' },
};

/** "Par de damas", "Dois pares, reis e setes", "Sequência até o valete". */
export function descreverCombinacao({ categoria, cartas }: Combinacao): string {
  const nome = NOMES_DAS_CATEGORIAS[categoria];
  const primeira = cartas[0]!;
  const varios = (posicao: number) => NOMES_DOS_VALORES[cartas[posicao]!.valor].varios;
  const maisAlta = NOMES_DOS_VALORES[primeira.valor].um;
  switch (categoria) {
    case 'cartaAlta':
      return `${nome}, ${maisAlta}`;
    case 'par':
    case 'trinca':
    case 'quadra':
      return `${nome} de ${varios(0)}`;
    case 'doisPares':
      return `${nome}, ${varios(0)} e ${varios(2)}`;
    case 'sequencia':
    case 'straightFlush':
      return `${nome} até ${primeira.valor === 'Q' ? 'a' : 'o'} ${maisAlta}`;
    case 'flush':
      return `${nome} de ${primeira.naipe}`;
    case 'fullHouse':
      return `${nome}, ${varios(0)} com ${varios(3)}`;
    case 'royalFlush':
      return nome;
  }
}

export interface LinhaDaTabela {
  categoria: Categoria;
  explicacao: string;
  exemplo: readonly Pick<Carta, 'valor' | 'naipe'>[];
  /** Quantas cartas do exemplo formam a combinação; as outras só completam a mão. */
  cartasQueFormam: number;
}

const cartasDe = (naipe: Naipe, ...valores: Valor[]) => valores.map((valor) => ({ valor, naipe }));

/** A tabela que todo mundo consulta: da combinação mais forte para a mais fraca. */
export const TABELA_DE_COMBINACOES: readonly LinhaDaTabela[] = [
  { categoria: 'royalFlush', explicacao: 'Do dez ao ás, do mesmo naipe', exemplo: cartasDe('espadas', 'A', 'K', 'Q', 'J', '10'), cartasQueFormam: 5 },
  { categoria: 'straightFlush', explicacao: 'Cinco seguidas do mesmo naipe', exemplo: cartasDe('copas', '9', '8', '7', '6', '5'), cartasQueFormam: 5 },
  {
    categoria: 'quadra',
    explicacao: 'Quatro cartas do mesmo valor',
    exemplo: [...cartasDe('espadas', 'Q'), ...cartasDe('copas', 'Q'), ...cartasDe('paus', 'Q'), ...cartasDe('ouros', 'Q'), ...cartasDe('copas', '4')],
    cartasQueFormam: 4,
  },
  {
    categoria: 'fullHouse',
    explicacao: 'Uma trinca e um par',
    exemplo: [...cartasDe('copas', 'K'), ...cartasDe('paus', 'K'), ...cartasDe('ouros', 'K'), ...cartasDe('espadas', '7'), ...cartasDe('copas', '7')],
    cartasQueFormam: 5,
  },
  { categoria: 'flush', explicacao: 'Cinco cartas do mesmo naipe', exemplo: cartasDe('ouros', 'A', 'J', '8', '6', '2'), cartasQueFormam: 5 },
  {
    categoria: 'sequencia',
    explicacao: 'Cinco seguidas, de qualquer naipe',
    exemplo: [...cartasDe('paus', '10'), ...cartasDe('copas', '9'), ...cartasDe('espadas', '8'), ...cartasDe('ouros', '7'), ...cartasDe('paus', '6')],
    cartasQueFormam: 5,
  },
  {
    categoria: 'trinca',
    explicacao: 'Três cartas do mesmo valor',
    exemplo: [...cartasDe('copas', '8'), ...cartasDe('espadas', '8'), ...cartasDe('ouros', '8'), ...cartasDe('paus', 'K', '3')],
    cartasQueFormam: 3,
  },
  {
    categoria: 'doisPares',
    explicacao: 'Dois pares de valores diferentes',
    exemplo: [...cartasDe('espadas', 'J'), ...cartasDe('copas', 'J'), ...cartasDe('paus', '4'), ...cartasDe('ouros', '4'), ...cartasDe('espadas', 'A')],
    cartasQueFormam: 4,
  },
  {
    categoria: 'par',
    explicacao: 'Duas cartas do mesmo valor',
    exemplo: [...cartasDe('ouros', 'A'), ...cartasDe('paus', 'A'), ...cartasDe('copas', '9'), ...cartasDe('espadas', '6'), ...cartasDe('ouros', '3')],
    cartasQueFormam: 2,
  },
  {
    categoria: 'cartaAlta',
    explicacao: 'Nada combinou: vale a maior carta',
    exemplo: [...cartasDe('paus', 'K'), ...cartasDe('ouros', 'J'), ...cartasDe('copas', '8'), ...cartasDe('espadas', '5'), ...cartasDe('paus', '2')],
    cartasQueFormam: 1,
  },
];
