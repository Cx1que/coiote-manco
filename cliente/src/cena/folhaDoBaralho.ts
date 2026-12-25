import type { CartaNaMesa, Naipe, Valor } from '@coiote/compartilhado';
import enderecoDaFolha from '../recursos/mesa/baralho.webp?url';

/** A folha com as 52 cartas, o verso e o botão do dealer, na ordem em que foram impressas. */
const VALORES_NA_FOLHA: readonly Valor[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const NAIPES_NA_FOLHA: readonly Naipe[] = ['espadas', 'copas', 'ouros', 'paus'];
const COLUNAS = VALORES_NA_FOLHA.length;
const LINHAS = NAIPES_NA_FOLHA.length + 1;

type Casa = readonly [coluna: number, linha: number];
const CASA_DO_VERSO: Casa = [0, 4];
const CASA_DO_BOTAO: Casa = [1, 4];

const casaDaFace = (face: CartaNaMesa['face']): Casa => (face ? [VALORES_NA_FOLHA.indexOf(face.valor), NAIPES_NA_FOLHA.indexOf(face.naipe)] : CASA_DO_VERSO);

/** Pedaço da folha nas coordenadas da placa de vídeo, com a origem embaixo. */
export interface Recorte {
  esquerda: number;
  base: number;
  largura: number;
  altura: number;
}

/** Folga para a carta vizinha não vazar na beirada quando a imagem encolhe. */
const FOLGA = 0.03;

function recortar([coluna, linha]: Casa): Recorte {
  const largura = 1 / COLUNAS;
  const altura = 1 / LINHAS;
  return {
    esquerda: (coluna + FOLGA / 2) * largura,
    base: 1 - (linha + 1 - FOLGA / 2) * altura,
    largura: largura * (1 - FOLGA),
    altura: altura * (1 - FOLGA),
  };
}

export const recorteDaCarta = (face: CartaNaMesa['face']): Recorte => recortar(casaDaFace(face));
export const recorteDoBotao = (): Recorte => recortar(CASA_DO_BOTAO);

/** A mesma carta para a interface, como fundo de um elemento de qualquer tamanho. */
export function estiloDaCarta(face: CartaNaMesa['face']) {
  const [coluna, linha] = casaDaFace(face);
  return {
    backgroundImage: `url("${enderecoDaFolha}")`,
    backgroundSize: `${COLUNAS * 100}% ${LINHAS * 100}%`,
    backgroundPosition: `${(coluna / (COLUNAS - 1)) * 100}% ${(linha / (LINHAS - 1)) * 100}%`,
  };
}
