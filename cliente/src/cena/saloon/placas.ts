import { PlaneGeometry, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Trio } from '../desenho/formas';
import { prepararParaImagem } from '../desenho/pecas';

/** Onde cada desenho fica na folha de placas, em pixels, com a origem no canto de cima. */
const LADO_DA_FOLHA = 1024;
const RECORTES = {
  letreiro: [0, 0, 1024, 372],
  procurado1: [0, 376, 256, 352],
  procurado2: [260, 376, 256, 352],
  procurado3: [520, 376, 256, 352],
  cardapio: [780, 376, 244, 352],
  quadro: [0, 732, 420, 292],
  aviso: [424, 732, 420, 292],
} as const satisfies Record<string, readonly [esquerda: number, topo: number, largura: number, altura: number]>;

export interface Placa {
  recorte: keyof typeof RECORTES;
  posicao: Trio;
  /** Para onde a placa olha, em volta do eixo vertical. */
  giro?: number;
  largura: number;
  /** Pendurada torta: giro no plano da parede. */
  tombo?: number;
  /** Quanto pende para a frente. */
  inclinacao?: number;
}

/** Todas as placas em uma malha só, com a mesma imagem. */
export function montarPlacas(placas: readonly Placa[]): BufferGeometry {
  return mergeGeometries(placas.map(montarPlaca));
}

function montarPlaca({ recorte, posicao, giro = 0, largura, tombo = 0, inclinacao = 0 }: Placa): BufferGeometry {
  const [esquerda, topo, larguraNaFolha, alturaNaFolha] = RECORTES[recorte];
  const placa = new PlaneGeometry(largura, (largura * alturaNaFolha) / larguraNaFolha);
  const uv = placa.getAttribute('uv');
  for (let vertice = 0; vertice < uv.count; vertice++) {
    uv.setXY(vertice, (esquerda + uv.getX(vertice) * larguraNaFolha) / LADO_DA_FOLHA, 1 - (topo + (1 - uv.getY(vertice)) * alturaNaFolha) / LADO_DA_FOLHA);
  }
  placa.rotateZ(tombo).rotateX(inclinacao).rotateY(giro).translate(...posicao);
  return prepararParaImagem(placa);
}
