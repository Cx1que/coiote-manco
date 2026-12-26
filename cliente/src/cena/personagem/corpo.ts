import type { Rosto } from '@coiote/compartilhado';
import type { BufferGeometry } from 'three';
import { esfera, faixa, folha, grade, tubo, type Trio } from '../desenho/formas';
import type { Ligacao, Peca } from '../desenho/pecas';
import { LADOS, REPOUSO, prender, type Lado } from './esqueleto';

/** Medidas do tronco em cada altura: meia largura, quanto vai para a frente e quanto vai para trás. */
type Medida = readonly [altura: number, largura: number, frente: number, costas: number];
export type Corpo = readonly Medida[];

const HOMEM: Corpo = [[0.5, 0.15, 0.1, 0.12], [0.56, 0.158, 0.114, 0.12], [0.64, 0.156, 0.118, 0.112], [0.74, 0.168, 0.126, 0.114], [0.84, 0.184, 0.13, 0.12], [0.92, 0.178, 0.112, 0.112], [0.975, 0.128, 0.084, 0.092], [1.01, 0.078, 0.06, 0.068], [1.035, 0.062, 0.056, 0.056]];
const MAGRO: Corpo = [[0.5, 0.138, 0.094, 0.114], [0.56, 0.144, 0.104, 0.112], [0.64, 0.136, 0.102, 0.1], [0.74, 0.146, 0.108, 0.106], [0.84, 0.164, 0.112, 0.114], [0.92, 0.164, 0.1, 0.108], [0.975, 0.12, 0.078, 0.09], [1.01, 0.074, 0.058, 0.066], [1.035, 0.06, 0.054, 0.056]];
const GORDO: Corpo = [[0.5, 0.18, 0.15, 0.13], [0.56, 0.206, 0.196, 0.134], [0.64, 0.22, 0.222, 0.132], [0.74, 0.216, 0.212, 0.13], [0.84, 0.202, 0.172, 0.126], [0.92, 0.182, 0.126, 0.114], [0.975, 0.134, 0.09, 0.094], [1.01, 0.084, 0.066, 0.07], [1.035, 0.068, 0.06, 0.058]];
const MULHER: Corpo = [[0.5, 0.17, 0.112, 0.126], [0.56, 0.164, 0.11, 0.12], [0.64, 0.126, 0.092, 0.092], [0.74, 0.13, 0.102, 0.092], [0.84, 0.156, 0.142, 0.104], [0.92, 0.152, 0.104, 0.1], [0.975, 0.114, 0.074, 0.086], [1.01, 0.07, 0.054, 0.062], [1.035, 0.056, 0.05, 0.052]];
const CHEINHA: Corpo = [[0.5, 0.19, 0.13, 0.134], [0.56, 0.186, 0.134, 0.13], [0.64, 0.154, 0.124, 0.104], [0.74, 0.156, 0.136, 0.104], [0.84, 0.176, 0.17, 0.114], [0.92, 0.162, 0.118, 0.106], [0.975, 0.12, 0.08, 0.09], [1.01, 0.074, 0.058, 0.064], [1.035, 0.06, 0.054, 0.054]];

export const CORPOS: Record<Rosto, Corpo> = { calejado: HOMEM, jovem: MAGRO, bonachao: GORDO, velho: MAGRO, moca: MULHER, dona: CHEINHA };

function medirNaAltura(corpo: Corpo, altura: number): readonly [largura: number, frente: number, costas: number] {
  const acima = Math.max(1, corpo.findIndex((medida) => medida[0] >= altura));
  const indice = altura >= corpo[corpo.length - 1]![0] ? corpo.length - 1 : acima;
  const [deBaixo, deCima] = [corpo[indice - 1]!, corpo[indice]!];
  const fracao = Math.min(1, Math.max(0, (altura - deBaixo[0]) / (deCima[0] - deBaixo[0])));
  const passar = fracao * fracao * (3 - 2 * fracao) * 0.5 + fracao * 0.5;
  const entre = (medida: 1 | 2 | 3) => deBaixo[medida] + (deCima[medida] - deBaixo[medida]) * passar;
  return [entre(1), entre(2), entre(3)];
}

/** Ponto sobre o tronco. A volta é zero na frente e cresce para a esquerda da pessoa. */
export function pontoDoCorpo(corpo: Corpo, volta: number, altura: number, folga = 0): Trio {
  const [largura, frente, costas] = medirNaAltura(corpo, altura);
  const [lado, deFrente] = [Math.sin(volta), Math.cos(volta)];
  const arredondar = (medida: number) => Math.sign(medida) * Math.abs(medida) ** 0.88;
  return [arredondar(lado) * (largura + folga), altura, -0.008 + arredondar(deFrente) * ((deFrente > 0 ? frente : costas) + folga)];
}

/** Um ponto dentro do tronco, para nenhuma roupa sair do avesso. */
export const DENTRO_DO_TRONCO: Trio = [0, 0.8, -0.01];

/** O tronco dobra no meio: a barriga segue o quadril e o peito vai junto com os ombros. */
export function prenderNoCorpo({ y }: { y: number }): Ligacao {
  if (y < 0.64) return prender('quadril', 'tronco', Math.min(1, Math.max(0, (y - 0.54) / 0.1)));
  return prender('tronco', 'peito', Math.min(1, Math.max(0, (y - 0.7) / 0.14)));
}

interface Vestimenta {
  de: number;
  ate: number;
  folga: number | ((altura: number, volta: number) => number);
  /** Meia abertura na frente, em radianos. Sem ela, a roupa é fechada. */
  abertura?: (altura: number) => number;
  colunas?: number;
  linhas?: number;
}

/** Roupa que acompanha o tronco. Aberta na frente, ela ganha espessura e a beirada aparece. */
export function vestir(corpo: Corpo, { de, ate, folga, abertura, colunas = 14, linhas = 5 }: Vestimenta): BufferGeometry {
  const folgaEm = (altura: number, volta: number) => (typeof folga === 'number' ? folga : folga(altura, volta));
  if (!abertura) {
    return grade(colunas, linhas, true, (coluna, linha) => {
      const altura = de + (ate - de) * linha;
      return pontoDoCorpo(corpo, coluna * Math.PI * 2, altura, folgaEm(altura, coluna * Math.PI * 2));
    });
  }
  return folha(colunas, linhas, false, 0.007, (coluna, linha) => {
    const altura = de + (ate - de) * linha;
    const metade = abertura(altura);
    const volta = metade + (Math.PI * 2 - metade * 2) * coluna;
    return pontoDoCorpo(corpo, volta, altura, folgaEm(altura, volta));
  }, { verso: false, miolo: DENTRO_DO_TRONCO });
}

// ---------------------------------------------------------------------------
// Braços e pernas
// ---------------------------------------------------------------------------

export interface Manga {
  cor: string;
  /** Grossura no ombro, no cotovelo e no pulso. */
  grossura: readonly [ombro: number, cotovelo: number, pulso: number];
}

const noOsso = (junta: 'braco' | 'antebraco' | 'mao', lado: Lado): Trio => REPOUSO[`${junta}${lado}`].toArray();
const entrePontos = (de: Trio, ate: Trio, fracao: number): Trio => [de[0] + (ate[0] - de[0]) * fracao, de[1] + (ate[1] - de[1]) * fracao, de[2] + (ate[2] - de[2]) * fracao];

/** Braço em dois gomos, com a mesma cor nos dois ou com a pele à mostra do cotovelo para baixo. */
export function pecasDosBracos(emCima: Manga, embaixo: Manga): Peca[] {
  return LADOS.flatMap((lado): Peca[] => {
    const [ombro, cotovelo, pulso] = [noOsso('braco', lado), noOsso('antebraco', lado), noOsso('mao', lado)];
    return [
      { forma: tubo([ombro, cotovelo], [emCima.grossura[0], (emCima.grossura[0] + emCima.grossura[1]) * 0.515, emCima.grossura[1]], 8, 2), cor: emCima.cor, ossos: prender(`braco${lado}`) },
      { forma: tubo([cotovelo, entrePontos(cotovelo, pulso, 0.9)], [embaixo.grossura[1], embaixo.grossura[2]], 8, 1), cor: embaixo.cor, ossos: prender(`antebraco${lado}`) },
    ];
  });
}

/** Faixa em volta do braço: liga de camisa, punho, bracelete. */
export function faixaNoBraco(parte: 'braco' | 'antebraco', lugar: readonly [de: number, ate: number], [raioNoComeco, raioNoFim]: readonly [number, number?], cor: string, traco = 0.8): Peca[] {
  return LADOS.map((lado): Peca => {
    const [comeco, fim] = parte === 'braco' ? [noOsso('braco', lado), noOsso('antebraco', lado)] : [noOsso('antebraco', lado), noOsso('mao', lado)];
    return { forma: faixa(entrePontos(comeco, fim, lugar[0]), entrePontos(comeco, fim, lugar[1]), raioNoComeco, raioNoFim), cor, traco, ossos: prender(`${parte}${lado}`) };
  });
}

/** Ficam embaixo da mesa: bastam poucos lados e nenhum contorno. */
export function pecasDasPernas(corDaCalca: string, corDaBota: string): Peca[] {
  const noQuadril = prender('quadril');
  return [-1, 1].flatMap((lado): Peca[] => [
    { forma: tubo([[lado * 0.082, 0.535, 0.03], [lado * 0.105, 0.53, 0.38]], [0.078, 0.062], 5, 1), cor: corDaCalca, traco: 0, ossos: noQuadril },
    { forma: tubo([[lado * 0.105, 0.52, 0.385], [lado * 0.11, 0.3, 0.42]], [0.06, 0.05], 5, 1), cor: corDaCalca, traco: 0, ossos: noQuadril },
    { forma: tubo([[lado * 0.11, 0.33, 0.42], [lado * 0.112, 0.08, 0.425]], [0.06, 0.045], 5, 1), cor: corDaBota, traco: 0, ossos: noQuadril },
    { forma: esfera(0.05, 6), cor: corDaBota, posicao: [lado * 0.115, 0.045, 0.475], escala: [0.95, 0.85, 2], traco: 0, ossos: noQuadril },
  ]);
}
