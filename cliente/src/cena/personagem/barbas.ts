import type { Barba, Rosto } from '@coiote/compartilhado';
import { esfera, grade, tubo, type Trio } from '../desenho/formas';
import { misturarCores, mudarBrilho, type Ligacao, type Peca } from '../desenho/pecas';
import { FORMAS_DAS_CABECAS, cascaDaCabeca, pontoNoRosto, prenderNaCabeca, type FormaDaCabeca } from './cabeca';
import { prender } from './esqueleto';
import { pontoDaRoupa, type Traje } from './roupas';

const NO_QUEIXO = prender('queixo');
const NA_CABECA = prender('cabeca');
/** A barba comprida balança com o queixo em cima e descansa no peito embaixo. */
const descerNoPeito = ({ y }: { y: number }): Ligacao => (y > 1.08 ? prender('cabeca', 'queixo', 0.8) : prender('queixo', 'peito', Math.min(0.75, Math.max(0, (1.06 - y) / 0.16))));

/** De costeleta a costeleta, passando por baixo da boca. */
const VOLTA_DA_BARBA = 1.36;

export function pecasDaBarba(barba: Barba, rosto: Rosto, cor: string, tomDePele: string, traje: Traje): Peca[] {
  const forma = FORMAS_DAS_CABECAS[rosto];
  switch (barba) {
    case 'nenhuma':
      return [];
    case 'porFazer':
      return [{ ...cascaDaBarba(forma, misturarCores(tomDePele, cor, 0.34), () => 0.0018), traco: 0 }];
    case 'bigode':
      return bigodao(forma, cor, 1);
    case 'cavanhaque':
      return [
        ...bigodao(forma, cor, 0.62),
        { forma: tubo([pontoNoRosto(0, 1.108, forma, -0.004), pontoNoRosto(0, 1.082, forma, 0.014), [0, 1.03, pontoNoRosto(0, 1.07, forma)[2] + 0.012]], [0.026, 0.028, 0.005], 7, 3), cor, ossos: NO_QUEIXO },
      ];
    case 'cheia':
      return [cascaDaBarba(forma, cor, (volta, fracao) => 0.004 + (0.022 + 0.012 * Math.cos(volta) ** 2) * Math.sin(Math.min(1, fracao * 1.1) * Math.PI * 0.62)), ...pontasDaBarba(forma, cor), ...bigodao(forma, cor, 0.86)];
    case 'longa':
      return [cascaDaBarba(forma, cor, (_, fracao) => 0.004 + 0.018 * Math.sin(Math.min(1, fracao * 1.1) * Math.PI * 0.62)), ...barbaAteOPeito(cor, (altura) => pontoDaRoupa(traje, rosto, 0, altura)[2]), ...bigodao(forma, cor, 0.95)];
  }
}

function cascaDaBarba(forma: FormaDaCabeca, cor: string, folga: (volta: number, fracao: number) => number): Peca {
  // Sobe até a costeleta dos lados e deixa a boca de fora no meio.
  const comeco = (volta: number) => 1.52 + 0.4 * Math.cos(Math.min(1, Math.abs(volta) / VOLTA_DA_BARBA) * (Math.PI / 2)) ** 0.8;
  return {
    forma: cascaDaCabeca(forma, comeco, () => 2.86, folga, { colunas: 14, linhas: 4, de: -VOLTA_DA_BARBA, ate: VOLTA_DA_BARBA }),
    cor,
    ossos: prenderNaCabeca,
  };
}

/** Tufos na beirada de baixo, para a barba não terminar lisa como um capacete. */
function pontasDaBarba(forma: FormaDaCabeca, cor: string): Peca[] {
  return [-0.078, -0.027, 0.027, 0.078].map((horizontal, indice): Peca => {
    const raiz = pontoNoRosto(horizontal, 1.085 + Math.abs(horizontal) * 0.35, forma, 0.004);
    const comprimento = 0.05 + (indice % 2 ? 0.006 : 0.012) - Math.abs(horizontal) * 0.12;
    return { forma: tubo([raiz, [horizontal * 1.02, raiz[1] - comprimento * 0.6, raiz[2] + 0.012], [horizontal * 0.86, raiz[1] - comprimento * 1.25, raiz[2] - 0.004]], [0.026, 0.024, 0.003], 6, 3), cor, ossos: NO_QUEIXO };
  });
}

function barbaAteOPeito(cor: string, frenteDaRoupa: (altura: number) => number): Peca[] {
  const largura = (descida: number) => 0.112 * (1 - descida) ** 0.42 * (1 + 0.05 * Math.sin(descida * 19));
  const meioSolto = (altura: number) => 0.098 + 0.05 * Math.sin(Math.min(1, Math.max(0, (1.115 - altura) / 0.265)) * Math.PI * 0.8);
  /** Quanto a roupa empurra a barba para a frente em cada altura. */
  const avanco = (altura: number) => Math.max(0, frenteDaRoupa(altura) - meioSolto(altura));
  const miolo: Peca = {
    forma: grade(12, 6, true, (volta, linha) => {
      const angulo = volta * Math.PI * 2;
      const descida = linha;
      const franja = 1 + 0.07 * Math.sin(angulo * 5) * descida;
      const altura = 1.115 - descida * 0.265;
      return [Math.sin(angulo) * largura(descida * 0.985) * franja, altura, meioSolto(altura) + avanco(altura) + Math.cos(angulo) * largura(descida * 0.985) * 0.5 * franja];
    }),
    cor,
    ossos: descerNoPeito,
  };
  const fio = (horizontal: number, ate: number): Peca => ({
    forma: tubo([[horizontal, 1.07, 0.158 - Math.abs(horizontal) * 0.35], [horizontal * 0.8, 0.99, 0.193 - Math.abs(horizontal) * 0.4 + avanco(0.99)], [horizontal * 0.45, ate, 0.176 + avanco(ate)]], [0.001, 0.0048, 0.001], 3, 4),
    cor: mudarBrilho(cor, -0.11),
    traco: 0,
    ossos: descerNoPeito,
  });
  return [miolo, fio(-0.042, 0.925), fio(0.004, 0.9), fio(0.046, 0.93)];
}

/** Bigode de pontas viradas. O tamanho 1 é o do dono do saloon. */
function bigodao(forma: FormaDaCabeca, cor: string, tamanho: number): Peca[] {
  const naPele = (horizontal: number, vertical: number, afastamento: number): Trio => pontoNoRosto(horizontal, vertical, forma, afastamento);
  return [
    ...[-1, 1].flatMap((lado): Peca[] => [
      {
        forma: tubo(
          [
            naPele(lado * 0.004, 1.163, 0.012),
            naPele(lado * 0.038 * tamanho, 1.156, 0.017),
            naPele(lado * 0.076 * tamanho, 1.143, 0.014),
            naPele(lado * 0.108 * tamanho, 1.158, 0.012 + 0.012 * tamanho),
            naPele(lado * 0.112 * tamanho, 1.143 + 0.043 * tamanho, 0.016 + 0.014 * tamanho),
          ],
          [0.0165, 0.0215, 0.0155, 0.0085, 0.002].map((raio) => raio * (0.62 + 0.38 * tamanho)),
          7,
          7,
        ),
        cor,
        ossos: NA_CABECA,
      },
    ]),
    { forma: esfera(0.011, 5), cor, posicao: naPele(0, 1.166, 0.016), traco: 0, ossos: NA_CABECA },
  ];
}
