import type { Rosto } from '@coiote/compartilhado';
import { Vector3, type BufferGeometry } from 'three';
import { cilindro, esfera, grade, tubo, type Trio } from '../desenho/formas';
import { mudarBrilho, misturarCores, type Ligacao, type Peca } from '../desenho/pecas';
import { REPOUSO, prender } from './esqueleto';

/** Meio e meias medidas da cabeça, na pose de desenho. Cabeça grande e pescoço curto, de desenho animado. */
export const CENTRO_DA_CABECA: Trio = [0, 1.226, 0.028];
const MEIA_LARGURA = 0.158;
const MEIA_ALTURA = 0.182;
const MEIA_PROFUNDIDADE = 0.156;

/** O que muda de um rosto para o outro. Tudo é uma fração da cabeça comum. */
export interface FormaDaCabeca {
  largura: number;
  altura: number;
  /** Quanto menor, mais quadrada. */
  redondeza: number;
  bochecha: number;
  queixoFino: number;
  testaFina: number;
  queixoParaFrente: number;
  orelha: number;
}

export const FORMAS_DAS_CABECAS: Record<Rosto, FormaDaCabeca> = {
  calejado: { largura: 1, altura: 1.02, redondeza: 0.76, bochecha: 0.05, queixoFino: 0.02, testaFina: 0.1, queixoParaFrente: 0.07, orelha: 1 },
  jovem: { largura: 0.95, altura: 0.98, redondeza: 0.92, bochecha: 0.05, queixoFino: 0.24, testaFina: 0, queixoParaFrente: 0, orelha: 1.3 },
  bonachao: { largura: 1.05, altura: 0.98, redondeza: 0.88, bochecha: 0.22, queixoFino: -0.06, testaFina: 0.12, queixoParaFrente: 0.02, orelha: 0.95 },
  velho: { largura: 0.9, altura: 1.08, redondeza: 0.88, bochecha: -0.03, queixoFino: 0.16, testaFina: -0.04, queixoParaFrente: 0.09, orelha: 1.45 },
  moca: { largura: 0.95, altura: 0.98, redondeza: 0.94, bochecha: 0.08, queixoFino: 0.36, testaFina: 0, queixoParaFrente: -0.02, orelha: 0.8 },
  dona: { largura: 1.01, altura: 0.97, redondeza: 0.94, bochecha: 0.15, queixoFino: 0.14, testaFina: 0.04, queixoParaFrente: 0, orelha: 0.85 },
};

/** Leva uma direção a partir do meio da cabeça até a pele, com uma folga por cima dela. */
export function pontoDaCabeca({ x, y, z }: Vector3, forma: FormaDaCabeca, folga = 0): Vector3 {
  const arredondar = (medida: number) => Math.sign(medida) * Math.abs(medida) ** forma.redondeza;
  const altura = arredondar(y);
  const embaixo = Math.max(0, -altura);
  const emCima = Math.max(0, altura);
  const bochecha = forma.bochecha * Math.exp(-(((altura + 0.36) / 0.36) ** 2));
  const largura = (1 + bochecha - forma.queixoFino * embaixo ** 2 - forma.testaFina * emCima ** 2) * forma.largura;
  const profundidade = arredondar(z) * (1 + bochecha * 0.4 + (z > 0 ? forma.queixoParaFrente * embaixo ** 1.5 : 0));
  return new Vector3(
    CENTRO_DA_CABECA[0] + arredondar(x) * (MEIA_LARGURA * largura + folga),
    CENTRO_DA_CABECA[1] + altura * (MEIA_ALTURA * forma.altura + folga),
    CENTRO_DA_CABECA[2] + profundidade * (MEIA_PROFUNDIDADE + folga),
  );
}

/** Direção que sai do meio da cabeça: a volta é zero na frente e a descida, zero no topo. */
export function direcaoNaCabeca(volta: number, descida: number): Vector3 {
  return new Vector3(Math.sin(volta) * Math.sin(descida), Math.cos(descida), Math.cos(volta) * Math.sin(descida));
}

/** Procura o ponto da pele que, visto de frente, fica naquele lugar do rosto. */
export function pontoNoRosto(horizontal: number, vertical: number, forma: FormaDaCabeca, afastamento = 0): Trio {
  const direcao = new Vector3(horizontal / MEIA_LARGURA, (vertical - CENTRO_DA_CABECA[1]) / MEIA_ALTURA, 0);
  for (let tentativa = 0; tentativa < 14; tentativa++) {
    const naBeirada = Math.min(1, 0.97 / Math.max(0.001, Math.hypot(direcao.x, direcao.y)));
    direcao.x *= naBeirada;
    direcao.y *= naBeirada;
    direcao.z = Math.sqrt(1 - direcao.x ** 2 - direcao.y ** 2);
    const achado = pontoDaCabeca(direcao, forma);
    direcao.x += ((horizontal - achado.x) / MEIA_LARGURA) * 0.8;
    direcao.y += ((vertical - achado.y) / MEIA_ALTURA) * 0.8;
  }
  direcao.z = Math.sqrt(Math.max(0.03, 1 - direcao.x ** 2 - direcao.y ** 2));
  return [horizontal, vertical, pontoDaCabeca(direcao, forma).z + afastamento];
}

/** Enrola na curva do rosto uma peça desenhada de frente; o z dela vira a distância da pele. */
export function colarNoRosto(geometria: BufferGeometry, forma: FormaDaCabeca, afastamento: number): BufferGeometry {
  const posicoes = geometria.getAttribute('position');
  for (let vertice = 0; vertice < posicoes.count; vertice++) {
    const [, , superficie] = pontoNoRosto(posicoes.getX(vertice), posicoes.getY(vertice), forma);
    posicoes.setZ(vertice, superficie + afastamento + posicoes.getZ(vertice));
  }
  geometria.computeVertexNormals();
  return geometria;
}

/** O queixo desce quando a boca abre, e leva junto a barba e a parte de baixo do rosto. */
export function prenderNaCabeca({ y }: { y: number }): Ligacao {
  return prender('cabeca', 'queixo', Math.min(1, Math.max(0, (1.16 - y) / 0.07)));
}

const COLUNAS_DA_CABECA = 18;
const LINHAS_DA_CABECA = 11;

/** O escuro que a aba do chapéu faz na testa: tudo o que está acima desta altura fica na sombra. */
const SOMBRA_DO_CHAPEU = { altura: 1.292, passagem: 0.05 };

export function pecasDaCabeca(rosto: Rosto, tomDePele: string, usaChapeu: boolean): Peca[] {
  const forma = FORMAS_DAS_CABECAS[rosto];
  const cabeca = grade(COLUNAS_DA_CABECA, LINHAS_DA_CABECA, true, (volta, descida) => {
    const { x, y, z } = pontoDaCabeca(direcaoNaCabeca(volta * Math.PI * 2, Math.max(0.001, descida * Math.PI)), forma);
    return [x, y, z];
  });
  return [
    {
      forma: cabeca,
      cor: tomDePele,
      ossos: prenderNaCabeca,
      brilho: usaChapeu ? ({ y }) => -0.6 * Math.min(1, Math.max(0, (y - SOMBRA_DO_CHAPEU.altura) / SOMBRA_DO_CHAPEU.passagem)) : 0,
    },
    { forma: cilindro(0.062, 0.068, 0.16, 10), cor: tomDePele, posicao: [0, 1.01, 0.002], ossos: ({ y }) => prender('peito', 'pescoco', y > 1 ? 1 : 0) },
    ...orelhas(forma, tomDePele),
    ...nariz(rosto, tomDePele),
    ...marcasDoRosto(rosto, tomDePele),
  ];
}

const NA_CABECA = prender('cabeca');

function orelhas(forma: FormaDaCabeca, tomDePele: string): Peca[] {
  return [-1, 1].flatMap((lado): Peca[] => {
    const lugar = pontoDaCabeca(new Vector3(lado, -0.04, 0).normalize(), forma);
    return [
      { forma: esfera(0.036, 8), cor: tomDePele, posicao: [lugar.x + lado * 0.009, lugar.y, lugar.z], rotacao: [0, lado * -0.5, lado * -0.12], escala: [0.62 * forma.orelha, 1.12 * forma.orelha, 0.8 * forma.orelha], ossos: NA_CABECA },
      {
        forma: esfera(0.02, 6), cor: misturarCores(tomDePele, '#8a3a2c', 0.3), traco: 0,
        posicao: [lugar.x + lado * (0.016 + 0.01 * forma.orelha), lugar.y - 0.002, lugar.z + 0.014], rotacao: [0, lado * -0.5, 0], escala: [0.5 * forma.orelha, 1.05 * forma.orelha, 0.7 * forma.orelha], ossos: NA_CABECA,
      },
    ];
  });
}

/** Do meio do rosto; a ponta é a parte mais para a frente. */
function nariz(rosto: Rosto, tomDePele: string): Peca[] {
  const forma = FORMAS_DAS_CABECAS[rosto];
  const corDoNariz = misturarCores(mudarBrilho(tomDePele, -0.035), '#d9543f', rosto === 'bonachao' ? 0.34 : rosto === 'velho' ? 0.26 : 0.12);
  const naPele = (vertical: number, afastamento = 0) => pontoNoRosto(0, vertical, forma, afastamento);
  switch (rosto) {
    case 'calejado':
      // Já foi quebrado mais de uma vez.
      return [{ forma: tubo([naPele(1.243, -0.006), [0.008, 1.222, naPele(1.222)[2] + 0.016], [-0.002, 1.192, naPele(1.192)[2] + 0.026]], [0.013, 0.021, 0.0345], 8, 2), cor: corDoNariz, ossos: NA_CABECA }];
    case 'velho':
      return [{ forma: tubo([naPele(1.246, -0.005), naPele(1.215, 0.022), [0, 1.17, naPele(1.17)[2] + 0.04]], [0.012, 0.022, 0.036], 8, 2), cor: corDoNariz, ossos: NA_CABECA }];
    case 'bonachao':
      return [{ forma: esfera(0.041, 10), cor: corDoNariz, posicao: naPele(1.198, 0.017), escala: [1.12, 0.96, 0.95], ossos: NA_CABECA }];
    case 'jovem':
      return [{ forma: esfera(0.0265, 9), cor: corDoNariz, posicao: naPele(1.203, 0.012), escala: [1.02, 0.95, 1.05], ossos: NA_CABECA }];
    case 'moca':
      return [{ forma: esfera(0.0185, 8), cor: corDoNariz, posicao: naPele(1.2, 0.008), escala: [1.02, 0.92, 1.1], traco: 0.75, ossos: NA_CABECA }];
    case 'dona':
      return [{ forma: esfera(0.0245, 9), cor: corDoNariz, posicao: naPele(1.2, 0.01), escala: [1.08, 0.95, 1.05], ossos: NA_CABECA }];
  }
}

/** Bochecha corada, sardas, rugas e cicatriz: o que conta a história de cada um. */
function marcasDoRosto(rosto: Rosto, tomDePele: string): Peca[] {
  const forma = FORMAS_DAS_CABECAS[rosto];
  const corDeRisco = misturarCores(tomDePele, '#4a1f1a', 0.55);
  /** Rodela pintada na pele. */
  const mancha = (horizontal: number, vertical: number, raios: readonly [number, number], cor: string): Peca => ({
    forma: grade(9, 1, true, (volta, raio) => {
      const angulo = volta * Math.PI * 2;
      return pontoNoRosto(horizontal + Math.cos(angulo) * raio * raios[0], vertical + Math.sin(angulo) * raio * raios[1], forma, 0.0016);
    }),
    cor,
    traco: 0,
    ossos: prenderNaCabeca,
  });
  const risco = (pontos: readonly (readonly [number, number])[], raio = 0.0032): Peca => ({
    forma: tubo(pontos.map(([horizontal, vertical]) => pontoNoRosto(horizontal, vertical, forma, 0.001)), [raio * 0.4, raio, raio * 0.4], 3, 3),
    cor: corDeRisco,
    traco: 0,
    ossos: prenderNaCabeca,
  });
  const corado = (cor: string): Peca[] => [-1, 1].map((lado) => mancha(lado * 0.098, 1.176, [0.027, 0.018], cor));
  switch (rosto) {
    case 'calejado':
      return [risco([[0.094, 1.215], [0.104, 1.188], [0.096, 1.156]], 0.0042), risco([[0.087, 1.194], [0.112, 1.183]], 0.0032), risco([[0.086, 1.177], [0.111, 1.166]], 0.0032)];
    case 'jovem':
      return [-1, 1].flatMap((lado) => ([[0.07, 1.186], [0.092, 1.192], [0.083, 1.172], [0.106, 1.176]] as const).map(([horizontal, vertical]) => mancha(lado * horizontal, vertical, [0.0052, 0.0046], corDeRisco)));
    case 'bonachao':
      return corado(misturarCores(tomDePele, '#e0503c', 0.4));
    case 'velho':
      return [
        ...[-1, 1].flatMap((lado) => [risco([[lado * 0.04, 1.198], [lado * 0.066, 1.188], [lado * 0.092, 1.196]]), risco([[lado * 0.054, 1.166], [lado * 0.074, 1.146], [lado * 0.078, 1.12]])]),
        risco([[-0.05, 1.338], [0, 1.344], [0.05, 1.338]]),
        risco([[-0.036, 1.358], [0, 1.363], [0.036, 1.358]]),
      ];
    case 'moca':
      return corado(misturarCores(tomDePele, '#ee5f63', 0.34));
    case 'dona':
      return [...corado(misturarCores(tomDePele, '#e0503c', 0.38)), mancha(0.05, 1.128, [0.0062, 0.0062], '#3a1a18')];
  }
}

// ---------------------------------------------------------------------------
// Cascas: a base de cabelos, barbas e lenços
// ---------------------------------------------------------------------------

interface OpcoesDaCasca {
  colunas?: number;
  linhas?: number;
  /** De onde a onde, em volta da cabeça; sem isso, dá a volta toda. */
  de?: number;
  ate?: number;
}

/**
 * Casca que acompanha o formato da cabeça, do começo até o fim de cada volta. A beirada encosta
 * na pele: é ela que faz a linha do cabelo aparecer desenhada.
 */
export function cascaDaCabeca(
  forma: FormaDaCabeca,
  comeco: (volta: number) => number,
  fim: (volta: number) => number,
  folga: (volta: number, fracao: number) => number,
  { colunas = 18, linhas = 5, de, ate }: OpcoesDaCasca = {},
): BufferGeometry {
  const daVolta = de !== undefined && ate !== undefined;
  return grade(colunas, linhas + 1, !daVolta, (coluna, linha) => {
    const volta = daVolta ? de + (ate - de) * coluna : coluna * Math.PI * 2;
    const passo = linha * (linhas + 1);
    const fracao = Math.min(1, passo / linhas);
    const descida = comeco(volta) + (fim(volta) - comeco(volta)) * fracao;
    const naBeirada = passo > linhas;
    const { x, y, z } = pontoDaCabeca(direcaoNaCabeca(volta, Math.max(0.001, descida)), forma, naBeirada ? -0.006 : folga(volta, fracao));
    return [x, y, z];
  });
}

export const LUGAR_DO_CHAPEU = REPOUSO.chapeu;
