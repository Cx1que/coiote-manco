import type { Aparencia, Rosto } from '@coiote/compartilhado';
import { BufferAttribute, Shape, Vector3, type BufferGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { disco, esfera, grade, recorte, torneado, tubo, type Trio } from '../desenho/formas';
import { TINTA_DO_TRACO, juntarPecas, misturarCores, mudarBrilho, type Peca } from '../desenho/pecas';
import { FORMAS_DAS_CABECAS, colarNoRosto, pontoNoRosto, type FormaDaCabeca } from './cabeca';

export const EXPRESSOES = ['piscar', 'sorriso', 'abrir', 'surpresa', 'brava', 'triste'] as const;
export type Expressao = (typeof EXPRESSOES)[number];

/** Para onde vai, no rosto visto de frente, cada ponto da peça quando a expressão está completa. */
type Movimento = (horizontal: number, vertical: number) => readonly [horizontal: number, vertical: number];

interface PecaDoRosto extends Peca {
  movimentos?: Partial<Record<Expressao, Movimento>>;
  /** Centro do olho e o que é o ponto, do jeito que a tinta lê. */
  papel?: Trio;
}

const PAPEL = { comum: 0, olho: 1, tomate: 2, lagrima: 3 } as const;

export interface DesenhoDosOlhos {
  distancia: number;
  altura: number;
  largura: number;
  alto: number;
  /** Quanto da parte de cima a pálpebra cobre em descanso. */
  palpebra: number;
  menina: number;
  corDaIris: string;
}

export const OLHOS: Record<Rosto, DesenhoDosOlhos> = {
  calejado: { distancia: 0.058, altura: 1.25, largura: 0.043, alto: 0.045, palpebra: 0.52, menina: 0.0195, corDaIris: '#6b4423' },
  jovem: { distancia: 0.06, altura: 1.252, largura: 0.047, alto: 0.054, palpebra: 0, menina: 0.0215, corDaIris: '#3f6b4a' },
  bonachao: { distancia: 0.059, altura: 1.253, largura: 0.043, alto: 0.047, palpebra: 0, menina: 0.0205, corDaIris: '#6b4423' },
  velho: { distancia: 0.054, altura: 1.251, largura: 0.039, alto: 0.04, palpebra: 0.42, menina: 0.0175, corDaIris: '#4a6d8c' },
  moca: { distancia: 0.059, altura: 1.25, largura: 0.047, alto: 0.056, palpebra: 0, menina: 0.0245, corDaIris: '#7a4b25' },
  dona: { distancia: 0.06, altura: 1.25, largura: 0.045, alto: 0.05, palpebra: 0.44, menina: 0.0215, corDaIris: '#4b7a4a' },
};

const BOCAS: Record<Rosto, { altura: number; largura: number; corDosLabios: string; grossura: number }> = {
  calejado: { altura: 1.128, largura: 0.047, corDosLabios: TINTA_DO_TRACO, grossura: 0.0036 },
  jovem: { altura: 1.133, largura: 0.043, corDosLabios: TINTA_DO_TRACO, grossura: 0.0033 },
  bonachao: { altura: 1.13, largura: 0.047, corDosLabios: TINTA_DO_TRACO, grossura: 0.0035 },
  velho: { altura: 1.12, largura: 0.04, corDosLabios: TINTA_DO_TRACO, grossura: 0.0034 },
  moca: { altura: 1.137, largura: 0.032, corDosLabios: '#b02a3c', grossura: 0.0062 },
  dona: { altura: 1.132, largura: 0.037, corDosLabios: '#c2222e', grossura: 0.0078 },
};

const COR_DA_BOCA = '#6e1a20';
const COR_DA_LINGUA = '#e56f72';
const COR_DOS_DENTES = '#fff6e3';
const COR_DO_OLHO = '#fffaf0';
const COR_DOS_CILIOS = '#2a1614';

/** Olhos, sobrancelhas e boca, em uma malha que se deforma. */
export function montarRosto({ rosto, corDoCabelo, barba, tomDePele }: Aparencia): BufferGeometry {
  const forma = FORMAS_DAS_CABECAS[rosto];
  // Com barba fechada, a boca fica por cima dos pelos.
  const barbaNaBoca = barba === 'cheia' || barba === 'longa' ? 0.017 : barba === 'cavanhaque' ? 0.004 : 0.0022;
  return montarMalhaDoRosto(forma, [...LADOS_DO_ROSTO.flatMap((lado) => [...olho(rosto, forma, tomDePele, lado), sobrancelha(rosto, forma, corDoCabelo, lado)]), ...boca(rosto, forma, barbaNaBoca)]);
}

/** Lágrimas e a mancha de tomate: só são desenhadas na hora do aperto. */
export function montarApuros(rosto: Rosto): BufferGeometry {
  const forma = FORMAS_DAS_CABECAS[rosto];
  return montarMalhaDoRosto(forma, [...lagrimas(), ...manchaDeTomate(forma)]);
}

function montarMalhaDoRosto(forma: FormaDaCabeca, pecas: readonly PecaDoRosto[]): BufferGeometry {
  const malhas = pecas.map((peca) => comMovimentos(peca, forma));
  const geometria = mergeGeometries(malhas);
  malhas.forEach((malha) => malha.dispose());
  return geometria;
}

const LADOS_DO_ROSTO = [-1, 1] as const;

function comMovimentos({ movimentos = {}, papel = [0, 0, PAPEL.comum], ...peca }: PecaDoRosto, forma: FormaDaCabeca): BufferGeometry {
  const malha = juntarPecas([peca]);
  const posicoes = malha.getAttribute('position');
  const lugar = new Vector3();
  for (const expressao of EXPRESSOES) {
    const deslocamentos = new Float32Array(posicoes.count * 3);
    const movimento = movimentos[expressao];
    for (let vertice = 0; movimento && vertice < posicoes.count; vertice++) {
      lugar.fromBufferAttribute(posicoes, vertice);
      const [horizontal, vertical] = movimento(lugar.x, lugar.y);
      // Continua à mesma distância da pele, onde quer que vá parar.
      const pele = pontoNoRosto(horizontal, vertical, forma)[2] - pontoNoRosto(lugar.x, lugar.y, forma)[2];
      deslocamentos.set([horizontal - lugar.x, vertical - lugar.y, pele], vertice * 3);
    }
    malha.setAttribute(expressao, new BufferAttribute(deslocamentos, 3));
  }
  const papeis = new Float32Array(posicoes.count * 3);
  for (let vertice = 0; vertice < posicoes.count; vertice++) papeis.set(papel, vertice * 3);
  malha.setAttribute('papel', new BufferAttribute(papeis, 3));
  return malha;
}

// ---------------------------------------------------------------------------
// Olhos
// ---------------------------------------------------------------------------

function olho(rosto: Rosto, forma: FormaDaCabeca, tomDePele: string, lado: -1 | 1): PecaDoRosto[] {
  const { distancia, altura, largura, alto, palpebra } = OLHOS[rosto];
  const meio = lado * distancia;
  const movimentos = movimentosDoOlho(meio, altura, largura, alto, lado);
  const lugarNoOlho = (horizontal: number, vertical: number, afastamento: number): Trio => {
    const doCentro = Math.min(1, horizontal ** 2 + vertical ** 2);
    return pontoNoRosto(meio + horizontal * largura, altura + vertical * alto, forma, afastamento + 0.011 * (1 - doCentro));
  };
  // A última volta entra na pele: é essa beirada que dá o contorno do olho.
  const voltasDoOlho = [[0, 0.0015], [0.6, 0.0015], [1, 0.0015], [1.01, -0.012]] as const;
  const branco: PecaDoRosto = {
    forma: grade(18, voltasDoOlho.length - 1, true, (volta, linha) => {
      const [raio, afastamento] = voltasDoOlho[Math.round(linha * (voltasDoOlho.length - 1))]!;
      return lugarNoOlho(Math.cos(volta * Math.PI * 2) * raio, Math.sin(volta * Math.PI * 2) * raio, afastamento);
    }),
    cor: COR_DO_OLHO,
    brilho: 0.5,
    traco: 0.85,
    movimentos,
    papel: [meio, altura, PAPEL.olho],
  };
  const pecas = [branco];

  if (palpebra > 0) {
    const maquiagem = rosto === 'dona' ? '#7d5a9c' : misturarCores(tomDePele, '#8a3a2c', 0.24);
    pecas.push({
      // Da beirada de cima do olho até a linha da pálpebra, meio palmo na frente do branco.
      forma: grade(9, 2, false, (coluna, linha) => {
        const horizontal = (coluna * 2 - 1) * 1.02;
        const deCima = Math.sqrt(Math.max(0, 1.06 - horizontal ** 2)) * 1.03;
        const deBaixo = Math.min(deCima, 1 - palpebra * 1.6 + 0.1 * (1 - horizontal ** 2) - (rosto === 'calejado' ? horizontal * lado * -0.12 : horizontal * lado * 0.14));
        return lugarNoOlho(horizontal, deCima + (deBaixo - deCima) * linha, 0.0045);
      }),
      cor: maquiagem,
      traco: 0.62,
      movimentos,
    });
  }
  if (rosto === 'moca' || rosto === 'dona') {
    const cilio = (angulo: number, comprimento: number): PecaDoRosto => {
      const naBeirada = (distanciaDoCentro: number, subida: number) => lugarNoOlho(lado * Math.cos(angulo) * distanciaDoCentro, Math.sin(angulo) * distanciaDoCentro + subida, 0.007);
      return { forma: tubo([naBeirada(0.98, 0), naBeirada(1 + comprimento * 0.55, 0.05), naBeirada(1 + comprimento, 0.2)], [0.0052, 0.004, 0.0012], 3, 2), cor: COR_DOS_CILIOS, traco: 0, movimentos };
    };
    pecas.push(cilio(0.32, 0.36), cilio(0.68, 0.36), cilio(1.02, 0.3));
  }
  return pecas;
}

function movimentosDoOlho(meio: number, altura: number, largura: number, alto: number, lado: number): Partial<Record<Expressao, Movimento>> {
  const medir = (horizontal: number, vertical: number) => {
    const deLado = (horizontal - meio) / largura;
    const deAltura = (vertical - altura) / alto;
    return { deLado, deAltura, emCima: Math.max(0, deAltura), embaixo: Math.max(0, -deAltura), paraFora: Math.min(1, Math.max(0, (1 + deLado * lado) / 2)) };
  };
  return {
    // Fechado, o olho vira só o próprio traço, um pouco curvado para baixo.
    piscar: (horizontal, vertical) => {
      const { deLado, deAltura } = medir(horizontal, vertical);
      return [horizontal, altura - alto * (0.1 + 0.22 * Math.max(0, 1 - deLado ** 2)) + deAltura * alto * 0.05];
    },
    // As bochechas empurram a pálpebra de baixo.
    sorriso: (horizontal, vertical) => [horizontal, vertical + medir(horizontal, vertical).embaixo * alto * 0.42],
    surpresa: (horizontal, vertical) => [meio + (horizontal - meio) * 1.1, altura + (vertical - altura) * 1.17],
    brava: (horizontal, vertical) => {
      const { emCima, paraFora } = medir(horizontal, vertical);
      return [horizontal, vertical - emCima * alto * (0.18 + 0.72 * (1 - paraFora))];
    },
    triste: (horizontal, vertical) => {
      const { emCima, paraFora } = medir(horizontal, vertical);
      return [horizontal, vertical - emCima * alto * (0.12 + 0.6 * paraFora)];
    },
  };
}

const GROSSURA_DA_SOBRANCELHA: Record<Rosto, number> = { calejado: 0.0118, jovem: 0.0082, bonachao: 0.0095, velho: 0.0135, moca: 0.0058, dona: 0.006 };

function sobrancelha(rosto: Rosto, forma: FormaDaCabeca, corDoCabelo: string, lado: -1 | 1): PecaDoRosto {
  const { distancia, altura, alto } = OLHOS[rosto];
  const grossura = GROSSURA_DA_SOBRANCELHA[rosto];
  const base = altura + alto + 0.012 + grossura * 0.5;
  const [porDentro, porFora] = [lado * (distancia - 0.034), lado * (distancia + 0.042)];
  const desenho = ([[0, -0.004, 0.75], [0.35, 0.007, 1], [0.72, 0.008, 0.85], [1, -0.005, 0.35]] as const).map(([avanco, subida, corpo]) => ({
    ponto: pontoNoRosto(porDentro + (porFora - porDentro) * avanco, base + subida, forma, grossura * 0.45),
    raio: grossura * corpo,
  }));
  const paraFora = (horizontal: number) => Math.min(1.1, Math.max(-0.1, (horizontal - porDentro) / (porFora - porDentro)));
  return {
    forma: tubo(desenho.map(({ ponto }) => ponto), desenho.map(({ raio }) => raio), 5, 5),
    // Pelo branco quase some na pele clara; a sobrancelha fica um tom abaixo.
    cor: mudarBrilho(corDoCabelo, corDoCabelo === '#efe7d6' ? -0.12 : 0),
    traco: rosto === 'moca' || rosto === 'dona' ? 0.35 : 0.6,
    movimentos: {
      piscar: (horizontal, vertical) => [horizontal, vertical - 0.005],
      sorriso: (horizontal, vertical) => [horizontal, vertical + 0.006],
      surpresa: (horizontal, vertical) => [horizontal, vertical + 0.024],
      brava: (horizontal, vertical) => [horizontal - lado * 0.007, vertical - 0.026 + 0.034 * paraFora(horizontal)],
      triste: (horizontal, vertical) => [horizontal, vertical + 0.018 - 0.032 * paraFora(horizontal)],
    },
  };
}

// ---------------------------------------------------------------------------
// Boca
// ---------------------------------------------------------------------------

/** Fechada, a boca é uma fresta: sobra só a linha dos lábios. */
const FRESTA = 0.0014;
const ABERTURA = 0.052;

function boca(rosto: Rosto, forma: FormaDaCabeca, afastamento: number): PecaDoRosto[] {
  const { altura, largura, corDosLabios, grossura } = BOCAS[rosto];
  const curva = (deLado: number) => 0.0085 * deLado ** 2;
  /** Quanto o ponto está para o lado, se é do lábio de cima (0) ou de baixo (1) e quão perto está do meio. */
  const medir = (horizontal: number, vertical: number) => {
    const deLado = Math.min(1, Math.max(-1, horizontal / largura));
    const descida = Math.min(1, Math.max(0, (altura + curva(deLado) - vertical) / FRESTA + 0.5));
    return { deLado, descida, noMeio: Math.sqrt(Math.max(0, 1 - deLado ** 2)) };
  };
  const movimentos: Partial<Record<Expressao, Movimento>> = {
    abrir: (horizontal, vertical) => {
      const { descida, noMeio } = medir(horizontal, vertical);
      return [horizontal * 0.92, vertical + 0.005 * noMeio - ABERTURA * noMeio ** 0.8 * descida];
    },
    sorriso: (horizontal, vertical) => [horizontal * 1.34, vertical + 0.022 * medir(horizontal, vertical).deLado ** 2 - 0.005],
    surpresa: (horizontal, vertical) => {
      const { descida, noMeio } = medir(horizontal, vertical);
      return [horizontal * 0.62, vertical + 0.007 * noMeio * (1 - descida) - 0.012 * noMeio * descida];
    },
    // Dentes à mostra e os cantos para baixo.
    brava: (horizontal, vertical) => {
      const { deLado, descida } = medir(horizontal, vertical);
      return [horizontal * 1.12, vertical - 0.014 * deLado ** 2 + 0.004 - 0.017 * descida * (1 - deLado ** 6)];
    },
    triste: (horizontal, vertical) => [horizontal * 0.94, vertical - 0.0255 * medir(horizontal, vertical).deLado ** 2 + 0.008],
  };
  /** Faixa da boca entre duas alturas; `alcance` é até onde ela vai para os lados. */
  const faixa = (de: (deLado: number) => number, ate: (deLado: number) => number, cor: string, naFrente: number, alcance = 1): PecaDoRosto => ({
    forma: grade(10, 1, false, (coluna, linha) => {
      const deLado = (coluna * 2 - 1) * alcance;
      return pontoNoRosto(deLado * largura, altura + curva(deLado) + (linha === 0 ? de(deLado) : ate(deLado)), forma, afastamento + naFrente);
    }),
    cor,
    brilho: 0.45,
    traco: 0,
    movimentos,
  });
  const [emCima, embaixo] = [FRESTA / 2, -FRESTA / 2];
  const doLabio = (deLado: number) => grossura * Math.sqrt(Math.max(0, 1.05 - deLado ** 4));
  return [
    faixa(() => emCima, () => embaixo, COR_DA_BOCA, 0),
    faixa(() => emCima, () => emCima - FRESTA * 0.27, COR_DOS_DENTES, 0.0006, 0.94),
    // A língua é mais estreita que a boca: nos cantos ela some.
    faixa((deLado) => embaixo + FRESTA * 0.34 * Math.sqrt(Math.max(0, 1 - (deLado / 0.66) ** 2)), () => embaixo, COR_DA_LINGUA, 0.0009, 0.66),
    faixa((deLado) => emCima + doLabio(deLado), () => emCima, corDosLabios, 0.0018, 1.02),
    faixa(() => embaixo, (deLado) => embaixo - doLabio(deLado), corDosLabios, 0.0018, 1.02),
  ];
}

// ---------------------------------------------------------------------------
// Lágrimas e tomate
// ---------------------------------------------------------------------------

/** Desenhadas na origem; quem as leva para o olho e as faz voar é a tinta. */
function lagrimas(): PecaDoRosto[] {
  const gota = torneado([[0, -0.013], [0.0098, -0.006], [0.0085, 0.004], [0, 0.021]], 6);
  return LADOS_DO_ROSTO.flatMap((lado) => [0, 0.27, 0.51, 0.78].map((fase, indice): PecaDoRosto => ({ forma: gota, cor: '#7fcdf2', brilho: 0.7, traco: 0.5, papel: [lado * (0.3 + indice * 0.23), fase, PAPEL.lagrima] })));
}

const POLPA = '#e8432a';
const POLPA_ESCURA = '#b92a1b';
const SEMENTE = '#ffd98a';

/** Molho que gruda na cara de quem levou a tomatada. */
function manchaDeTomate(forma: FormaDaCabeca): PecaDoRosto[] {
  const papel: Trio = [0, 1.2, PAPEL.tomate];
  const contorno = new Shape();
  const pontas = 9;
  for (let ponta = 0; ponta <= pontas; ponta++) {
    const angulo = (ponta / pontas) * Math.PI * 2;
    const raio = 0.094 + Math.sin(ponta * 2.7) * 0.016;
    const [horizontal, vertical] = [Math.cos(angulo) * raio, 1.215 + Math.sin(angulo) * raio * 0.95] as const;
    const anguloDoVale = angulo - Math.PI / pontas;
    if (ponta === 0) contorno.moveTo(horizontal, vertical);
    else contorno.quadraticCurveTo(Math.cos(anguloDoVale) * 0.044, 1.215 + Math.sin(anguloDoVale) * 0.044, horizontal, vertical);
  }
  const escorrido = (horizontal: number, comeco: number, comprimento: number): PecaDoRosto => ({
    forma: colarNoRosto(tubo([[horizontal, comeco, 0], [horizontal, comeco - comprimento, 0]], [0.009, 0.0125], 6, 1), forma, 0.014),
    cor: POLPA,
    papel,
    traco: 0.7,
  });
  return [
    { forma: colarNoRosto(recorte(contorno, 0.006, 0, 3), forma, 0.022), cor: POLPA, papel, traco: 0.8 },
    { forma: esfera(0.038, 8).scale(1.15, 0.92, 0.75), cor: POLPA_ESCURA, posicao: pontoNoRosto(0.004, 1.205, forma, 0.03), papel, traco: 0.7 },
    escorrido(-0.05, 1.18, 0.062),
    escorrido(0.028, 1.15, 0.05),
    escorrido(0.074, 1.19, 0.045),
    ...([[-0.034, 1.246], [0.046, 1.24], [-0.056, 1.196], [0.052, 1.19], [0.004, 1.268]] as const).map(([horizontal, vertical]): PecaDoRosto => ({
      forma: colarNoRosto(disco(0.0078, 0.006, 5).scale(0.85, 1.25, 1).translate(horizontal, vertical, 0), forma, 0.03),
      cor: SEMENTE,
      papel,
      traco: 0,
    })),
  ];
}

export const corDaIrisDe = (rosto: Rosto): string => misturarCores(OLHOS[rosto].corDaIris, '#ffffff', 0.05);
