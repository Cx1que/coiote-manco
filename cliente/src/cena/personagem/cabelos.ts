import type { Cabelo, Rosto } from '@coiote/compartilhado';
import { CatmullRomCurve3, Vector3 } from 'three';
import { esfera, tubo, type Trio } from '../desenho/formas';
import { mudarBrilho, type Ligacao, type Peca } from '../desenho/pecas';
import { FORMAS_DAS_CABECAS, cascaDaCabeca, direcaoNaCabeca, pontoDaCabeca, type FormaDaCabeca } from './cabeca';
import { prender } from './esqueleto';
import { porCimaDaRoupa, type Traje } from './roupas';

const NA_CABECA = prender('cabeca');
/** Cabelo comprido e tranças: em cima seguem a cabeça e, embaixo, descansam no peito. */
const cairNoPeito = ({ y }: { y: number }): Ligacao => prender('cabeca', 'peito', Math.min(0.85, Math.max(0, (1.1 - y) / 0.16)));

/**
 * Até onde o cabelo desce em volta da cabeça: testa na frente, costeleta do lado e nuca atrás.
 * As medidas são o ângulo a partir do topo.
 */
function linhaDoCabelo(testa: number, costeleta: number, nuca: number): (volta: number) => number {
  return (volta) => {
    const lado = Math.abs(volta > Math.PI ? volta - Math.PI * 2 : volta);
    if (lado < 0.75) return testa + 0.05 * (lado / 0.75) ** 2;
    if (lado < 1.2) return testa + 0.05 + (costeleta - testa - 0.05) * ((lado - 0.75) / 0.45) ** 1.4;
    if (lado < 1.62) return costeleta - 0.24 * Math.sin(((lado - 1.2) / 0.42) * Math.PI) ** 0.7;
    return costeleta + (nuca - costeleta) * Math.min(1, (lado - 1.62) / 0.6);
  };
}

const TOPO = () => 0;

/** Debaixo do chapéu, o cabelo fica rente e só aparece da aba para baixo. */
export function pecasDoCabelo(cabelo: Cabelo, rosto: Rosto, cor: string, usaChapeu: boolean, traje: Traje): Peca[] {
  const forma = FORMAS_DAS_CABECAS[rosto];
  /** Base de todo cabelo. O volume diz quanto ele sobe da cabeça em cada ponto. */
  const casca = (linha: (volta: number) => number, volume: (volta: number, fracao: number) => number): Peca => ({
    forma: cascaDaCabeca(forma, TOPO, linha, (volta, fracao) => {
      if (usaChapeu) return 0.002 + 0.005 * Math.min(1, Math.max(0, (fracao * linha(volta) - 0.8) / 0.2));
      return 0.006 + volume(volta, fracao) * Math.sin(Math.min(1, 0.32 + fracao * 0.72) * Math.PI) ** 0.6;
    }),
    cor,
    ossos: NA_CABECA,
  });
  const cacho = (raio: number, posicao: Trio, escala: Trio | number = 1): Peca => ({ forma: esfera(raio, 8), cor, posicao, escala, ossos: NA_CABECA });
  const semChapeu = (pecas: () => Peca[]): Peca[] => (usaChapeu ? [] : pecas());
  const naCabeca = (volta: number, descida: number, folga: number): Trio => {
    const { x, y, z } = pontoDaCabeca(direcaoNaCabeca(volta, descida), forma, folga);
    return [x, y, z];
  };
  type NaCabeca = readonly [volta: number, descida: number, folga: number];
  /** Risco pintado por cima do cabelo: claro é brilho, escuro é a marca do pente. */
  const risco = (pontos: readonly NaCabeca[], raio: number, tom: number): Peca => ({
    forma: tubo(pontos.map((ponto) => naCabeca(...ponto)), [raio * 0.3, raio, raio * 0.3], 3, 4), cor: mudarBrilho(cor, tom), traco: 0, brilho: tom > 0 ? 0.35 : 0, ossos: NA_CABECA,
  });
  /** Mecha pontuda, da raiz até a ponta. */
  const mecha = (pontos: readonly NaCabeca[], raio: number): Peca => ({ forma: tubo(pontos.map((ponto) => naCabeca(...ponto)), [raio * 0.7, raio, raio * 0.08], 6, 4), cor, ossos: NA_CABECA });

  switch (cabelo) {
    case 'careca':
      return [];

    case 'curto':
      // Despenteado de propósito: as pontas da frente caem na testa.
      return [
        casca(linhaDoCabelo(0.84, 1.5, 2.05), () => 0.014),
        ...semChapeu(() => [
          mecha([[-0.5, 0.42, 0.016], [-0.62, 0.72, 0.026], [-0.72, 1, 0.012]], 0.036),
          mecha([[-0.2, 0.36, 0.02], [-0.16, 0.68, 0.034], [-0.3, 0.98, 0.016]], 0.038),
          mecha([[0.2, 0.34, 0.02], [0.26, 0.66, 0.034], [0.1, 0.97, 0.016]], 0.038),
          mecha([[0.62, 0.42, 0.016], [0.72, 0.72, 0.026], [0.55, 1.02, 0.012]], 0.036),
          mecha([[2.8, 0.2, 0.014], [2.3, 0.1, 0.05], [1.2, 0.2, 0.075]], 0.026),
          risco([[-0.34, 0.5, 0.05], [-0.36, 0.66, 0.058], [-0.42, 0.8, 0.046]], 0.0052, 0.13),
          risco([[0.36, 0.48, 0.054], [0.36, 0.64, 0.06], [0.28, 0.8, 0.048]], 0.0052, 0.13),
        ]),
      ];

    case 'penteado': {
      // Repartido do lado e assentado com brilhantina: o volume fica todo para um lado.
      const REPARTIDO = -0.62;
      const volume = (volta: number) => 0.012 + 0.034 * Math.max(0, Math.cos(volta - 0.5)) ** 1.2;
      return [
        casca(linhaDoCabelo(0.8, 1.42, 1.98), volume),
        ...semChapeu(() => [
          risco([[REPARTIDO, 0.82, 0.021], [REPARTIDO - 0.12, 0.5, 0.024], [REPARTIDO - 0.6, 0.2, 0.02]], 0.0058, -0.12),
          risco([[-0.3, 0.55, 0.045], [0.2, 0.5, 0.053], [0.75, 0.7, 0.048]], 0.0042, -0.1),
          risco([[0.05, 0.82, 0.036], [0.55, 0.82, 0.042], [1.02, 1.02, 0.026]], 0.0042, -0.1),
          risco([[-0.14, 0.68, 0.046], [0.22, 0.64, 0.052], [0.58, 0.74, 0.05]], 0.0068, 0.15),
          risco([[0.55, 0.36, 0.044], [0.9, 0.5, 0.044], [1.15, 0.68, 0.036]], 0.0055, 0.15),
        ]),
      ];
    }

    case 'comprido':
      // Repartido no meio e solto até o peito.
      return [
        casca(linhaDoCabelo(0.84, 1.62, 2.1), (volta) => 0.014 + 0.02 * Math.abs(Math.sin(volta))),
        ...cabeleiraSolta(cor, usaChapeu),
        ...semChapeu(() => [
          risco([[0, 0.86, 0.018], [0, 0.5, 0.021], [3, 0.2, 0.02]], 0.0056, -0.12),
          risco([[-0.45, 0.52, 0.027], [-0.76, 0.72, 0.033], [-1.05, 0.98, 0.034]], 0.0066, 0.13),
          risco([[0.45, 0.52, 0.027], [0.76, 0.72, 0.033], [1.05, 0.98, 0.034]], 0.0066, 0.13),
          risco([[-0.16, 0.74, 0.019], [-0.5, 0.88, 0.025], [-0.86, 1.1, 0.025]], 0.004, -0.09),
          risco([[0.16, 0.74, 0.019], [0.5, 0.88, 0.025], [0.86, 1.1, 0.025]], 0.004, -0.09),
        ]),
      ];

    case 'trancas':
      return [
        casca(linhaDoCabelo(0.82, 1.5, 2.05), () => 0.011),
        ...[-1, 1].flatMap((lado) => tranca(lado, cor, rosto, traje)),
        ...semChapeu(() => [
          risco([[0, 0.84, 0.013], [0, 0.5, 0.016], [3.1, 0.25, 0.016]], 0.0056, -0.1),
          risco([[-0.65, 0.42, 0.018], [-0.95, 0.62, 0.018], [-1.2, 0.85, 0.016]], 0.0062, 0.13),
          risco([[0.65, 0.42, 0.018], [0.95, 0.62, 0.018], [1.2, 0.85, 0.016]], 0.0062, 0.13),
        ]),
      ];

    case 'coque':
      return [
        casca(linhaDoCabelo(0.8, 1.46, 1.9), () => 0.012),
        // Com chapéu, o coque desce para a nuca.
        cacho(0.068, usaChapeu ? [0, 1.2, -0.17] : [0, 1.437, -0.045], [1.05, 0.88, 1]),
        cacho(0.04, usaChapeu ? [0, 1.2, -0.215] : [0, 1.488, -0.05], [1.1, 0.7, 1.1]),
        ...semChapeu(() => [{ forma: tubo([[-0.105, 1.475, -0.02], [0.1, 1.405, -0.07]], [0.0062], 4, 1), cor: '#d9a441', traco: 0.6, ossos: NA_CABECA }]),
        // Um fio solto de cada lado do rosto.
        ...[-1, 1].map((lado): Peca => ({ forma: tubo([naCabeca(lado * 1.12, 1.22, 0.006), naCabeca(lado * 1.16, 1.66, 0.017), naCabeca(lado * 1.02, 2.02, 0.012)], [0.011, 0.0085, 0.002], 5, 3), cor, traco: 0.7, ossos: NA_CABECA })),
        ...semChapeu(() => [risco([[-0.5, 0.5, 0.019], [-0.2, 0.38, 0.02], [0.15, 0.4, 0.019]], 0.0062, 0.13)]),
      ];

    case 'crespo':
      return [
        casca(linhaDoCabelo(0.8, 1.55, 2.05), () => 0.026),
        ...(usaChapeu ? cachosEmVolta(cor, forma, [1.66], 0.054) : cachosEmVolta(cor, forma, [0.05, 0.66, 1.3], 0.062)),
      ];
  }
}

function cabeleiraSolta(cor: string, usaChapeu: boolean): Peca[] {
  const mecha = (pontos: readonly Trio[], raios: readonly number[]): Peca => ({ forma: tubo(pontos, raios, 7, 4), cor, ossos: cairNoPeito });
  // Com chapéu, o volume começa mais embaixo, para não furar a aba.
  const raiz = usaChapeu ? 1.185 : 1.27;
  return [
    mecha([[0, raiz, -0.125], [0, 1.11, -0.165], [0, 0.955, -0.155], [0, 0.89, -0.13]], [usaChapeu ? 0.07 : 0.09, 0.105, 0.085, 0.03]),
    ...[-1, 1].flatMap((lado) => [
      mecha([[lado * 0.095, raiz, -0.095], [lado * 0.142, 1.12, -0.105], [lado * 0.128, 0.965, -0.105], [lado * 0.104, 0.885, -0.085]], [0.066, 0.072, 0.058, 0.014]),
      mecha([[lado * 0.146, 1.245, 0.01], [lado * 0.171, 1.13, 0.008], [lado * 0.158, 1.015, 0.03], [lado * 0.134, 0.945, 0.052]], [0.034, 0.041, 0.034, 0.007]),
    ]),
  ];
}

/** Gomos alternados, descendo de trás da orelha até a frente do peito, sempre por cima da roupa. */
function tranca(lado: number, cor: string, rosto: Rosto, traje: Traje): Peca[] {
  const PASSOS = 12;
  const caminho = new CatmullRomCurve3(
    Array.from({ length: PASSOS + 1 }, (_, passo) => {
      const fracao = (passo / PASSOS) * 1.35;
      const solta: Trio = [lado * (0.158 - 0.03 * fracao), 1.135 - fracao * 0.225, -0.03 + 0.155 * Math.sin(Math.min(1.16, fracao) * 1.35)];
      return new Vector3(...porCimaDaRoupa(traje, rosto, solta, 0.022));
    }),
  );
  const comprimento = caminho.getLength();
  const noCaminho = (distancia: number): Trio => caminho.getPointAt(Math.min(1, distancia / comprimento)).toArray();
  const GOMOS = 5;
  const ENTRE_GOMOS = 0.062;
  const fim = (GOMOS - 1) * ENTRE_GOMOS;
  return [
    ...Array.from({ length: GOMOS }, (_, gomo): Peca => ({
      forma: esfera(0.04 - (gomo / (GOMOS - 1)) * 0.011, 7),
      cor: mudarBrilho(cor, gomo % 2 ? 0.035 : 0),
      posicao: noCaminho(gomo * ENTRE_GOMOS),
      rotacao: [0.35, 0, lado * (gomo % 2 ? 0.55 : -0.55)],
      escala: [1, 0.84, 0.95],
      ossos: cairNoPeito,
    })),
    { forma: esfera(0.02, 6), cor: '#c23b2e', posicao: noCaminho(fim + 0.028), escala: [1.25, 0.6, 1.2], traco: 0.8, ossos: cairNoPeito },
    { forma: esfera(0.02, 6), cor, posicao: noCaminho(fim + 0.05), escala: [0.9, 1.3, 0.8], ossos: cairNoPeito },
  ];
}

function cachosEmVolta(cor: string, forma: FormaDaCabeca, descidas: readonly number[], raio: number): Peca[] {
  return descidas.flatMap((descida, fileira) => {
    // Encostados um no outro, sem deixar falha.
    const quantidade = Math.max(1, Math.round(Math.sin(descida) / (raio * 1.52)));
    return Array.from({ length: quantidade }, (_, indice): Peca | null => {
      const volta = ((indice + (fileira % 2) * 0.5) / quantidade) * Math.PI * 2;
      const naTesta = Math.cos(volta) > 0.42;
      // Os cachos param na testa, mas descem até a nuca.
      if (naTesta && descida > 0.95) return null;
      const { x, y, z } = pontoDaCabeca(direcaoNaCabeca(volta, descida), forma, 0.022);
      const tamanho = raio + 0.008 * Math.sin(indice * 2.3 + fileira);
      return { forma: esfera(tamanho, 7), cor: mudarBrilho(cor, indice % 3 === 0 ? 0.03 : 0), posicao: [x, y, z], ossos: NA_CABECA };
    }).filter((peca) => peca !== null);
  });
}
