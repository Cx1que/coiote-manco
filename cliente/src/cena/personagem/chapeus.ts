import type { Chapeu } from '@coiote/compartilhado';
import { disco, esfera, estrela, folha, grade, poligono, recorte, torneado, tubo, zigueZague, type Trio } from '../desenho/formas';
import { misturarCores, moverPecas, mudarBrilho, type Peca } from '../desenho/pecas';
import { LUGAR_DO_CHAPEU } from './cabeca';
import { prender } from './esqueleto';

const OSSO_DO_CHAPEU = prender('chapeu');
/** Boca do chapéu: larga o bastante para qualquer cabeça do jogo. */
const BOCA = { largura: 0.152, comprimento: 0.15 };
const INCLINACAO = -0.1;

/** Todo chapéu é desenhado com a boca na origem e depois vai para a cabeça. */
export function pecasDoChapeu(chapeu: Chapeu, cor: string): Peca[] {
  const { x, y, z } = LUGAR_DO_CHAPEU;
  return moverPecas(desenharChapeu(chapeu, cor), [x, y - 0.012, z], [INCLINACAO, 0, 0]).map((peca) => ({ ...peca, ossos: OSSO_DO_CHAPEU }));
}

function desenharChapeu(chapeu: Chapeu, cor: string): Peca[] {
  const corDaFita = misturarCores(cor, '#2a1614', 0.55);
  switch (chapeu) {
    case 'nenhum':
      return [];

    case 'vaqueiro':
      return [
        aba(cor, 0.312, (lado, frente, fora) => fora ** 1.7 * (0.118 * lado ** 3 - 0.026 * Math.abs(frente) ** 3)),
        copa(cor, 0.178, (volta, subida) => {
          // Um vinco no alto e dois amassados na frente, onde os dedos pegam.
          const deLado = Math.sin(volta);
          const deFrente = Math.cos(volta);
          return {
            raio: 1 - 0.2 * subida ** 1.6 - 0.1 * Math.exp(-(((Math.abs(volta > Math.PI ? volta - Math.PI * 2 : volta) - 0.62) / 0.32) ** 2)) * subida ** 1.5,
            altura: 1 + 0.1 * deFrente * subida + 0.06 * Math.abs(deLado) * subida,
          };
        }, 0.052),
        fita(corDaFita, 0.026),
        { forma: recorte(estrela(5, 0.023, 0.0105), 0.006), cor: '#f4c542', posicao: [0, 0.028, BOCA.comprimento + 0.008], rotacao: [-0.08, 0, 0], traco: 0.7 },
      ];

    case 'abaReta':
      return [aba(cor, 0.288, (_, __, fora) => 0.012 * fora), copa(cor, 0.128, (_, subida) => ({ raio: 1 - 0.06 * subida, altura: 1 }), 0.02), fita(mudarBrilho(corDaFita, 0.02), 0.04), laco('#c23b2e')];

    case 'surrado':
      return [
        // Aba mole e mordida, com um remendo na copa.
        aba(cor, 0.295, (lado, frente, fora) => fora ** 1.4 * (-0.058 + 0.03 * Math.sin(lado * 5 + frente * 3) + 0.03 * lado ** 2), 0.05),
        copa(cor, 0.165, (volta, subida) => ({ raio: 1.03 - 0.25 * subida ** 1.6 + 0.02 * Math.sin(volta * 3) * subida, altura: 1 + 0.12 * Math.sin(volta * 2 + 0.6) * subida }), 0.03),
        { ...fita('#c9a878', 0.02), escala: [1.035, 1, 1.03] },
        ...moverPecas(
          [
            { forma: recorte(poligono([[-0.025, -0.02], [0.022, -0.024], [0.026, 0.019], [-0.02, 0.023]]), 0.005), cor: misturarCores(cor, '#d8c7a4', 0.45), traco: 0.6 },
            ...([[-0.027, 0], [0.026, -0.002], [0, 0.024], [-0.002, -0.025]] as const).map(([horizontal, vertical]): Peca => ({ forma: disco(0.0034, 0.003, 4), cor: '#2a1614', posicao: [horizontal, vertical, 0.004], traco: 0 })),
          ],
          [0.1035, 0.085, 0.101],
          [-0.17, 0.8, 0.12],
        ),
      ];

    case 'coco':
      return [
        aba(cor, 0.218, (lado, _, fora) => fora ** 2 * (0.03 + 0.022 * lado ** 2)),
        { forma: torneado([[0, 0.142], [0.05, 0.138], [0.096, 0.121], [0.132, 0.088], [0.15, 0.04], [0.153, 0]], 16), cor, escala: [1, 1, BOCA.comprimento / BOCA.largura] },
        fita(corDaFita, 0.03),
        brilhoDoFeltro([[-0.085, 0.112, 0.07], [-0.105, 0.09, 0.083], [-0.118, 0.062, 0.088]], cor),
      ];

    case 'cartola':
      return [
        aba(cor, 0.236, (lado, _, fora) => fora ** 2 * (0.012 + 0.034 * lado ** 2)),
        copa(cor, 0.232, (_, subida) => ({ raio: 0.965 + 0.1 * (subida - 0.35) ** 2 + 0.03 * subida, altura: 1 }), 0),
        fita('#a8303a', 0.042),
        brilhoDoFeltro([[-0.062, 0.2, 0.128], [-0.064, 0.14, 0.126], [-0.063, 0.075, 0.127]], cor),
      ];

    case 'sombrero': {
      const corDoBordado = '#c23b2e';
      const RAIO = 0.44;
      const subidaDaAba = (fora: number) => 0.115 * Math.max(0, fora - 0.35) ** 1.5;
      const naAba = (volta: number, fora: number, acima: number): Trio => {
        const raio = BOCA.largura + (RAIO - BOCA.largura) * fora;
        return [Math.sin(volta) * raio, subidaDaAba(fora) + acima, Math.cos(volta) * raio];
      };
      return [
        aba(cor, RAIO, (_, __, fora) => subidaDaAba(fora), 0, 24),
        copa(cor, 0.215, (_, subida) => ({ raio: 1 - 0.5 * subida ** 1.25, altura: 1 }), 0),
        fita(corDoBordado, 0.03),
        // Bordado em zigue-zague, em cima e embaixo da aba, e a beirada dourada.
        ...[0.005, -0.0145].map((acima): Peca => ({ forma: zigueZague(13, 0.22, (volta, distancia) => naAba(volta * Math.PI * 2, 0.58 + 0.3 * distancia, acima)), cor: corDoBordado, traco: 0 })),
        { forma: torneado([[RAIO - 0.006, 0.05], [RAIO + 0.007, 0.052], [RAIO + 0.007, 0.066], [RAIO - 0.006, 0.068]], 24), cor: '#f4c542', traco: 0.6 },
      ];
    }
  }
}

/** Aba em volta da boca. A curva recebe quanto o ponto está de lado, de frente e para fora, de 0 a 1. */
function aba(cor: string, raio: number, curva: (lado: number, frente: number, fora: number) => number, mordida = 0, colunas = 20): Peca {
  return {
    forma: folha(colunas, 3, true, 0.009, (volta, fora) => {
      const angulo = volta * Math.PI * 2;
      const [lado, frente] = [Math.sin(angulo), Math.cos(angulo)];
      const falha = mordida * Math.max(0, Math.sin(angulo * 7 + 1)) ** 3 * fora ** 4;
      const distancia = BOCA.largura * 0.86 + (raio * (1 - falha) - BOCA.largura * 0.86) * fora;
      return [lado * distancia, curva(Math.abs(lado), frente, fora), frente * distancia * (1 - 0.02 * fora)];
    }, { semBeiradaNoComeco: true }),
    cor,
  };
}

type MoldeDaCopa = (volta: number, subida: number) => { raio: number; altura: number };

/** Copa: sobe da boca seguindo o molde e fecha em cima, com um vinco da frente para trás. */
function copa(cor: string, altura: number, molde: MoldeDaCopa, vinco: number): Peca {
  const linhasDoLado = 3;
  const linhas = linhasDoLado + 2;
  return {
    forma: grade(16, linhas, true, (volta, linha) => {
      const angulo = volta * Math.PI * 2;
      const passo = linha * linhas;
      const subida = Math.min(1, passo / linhasDoLado);
      const { raio, altura: quantoSobe } = molde(angulo, subida);
      // Depois do lado, as últimas linhas correm para o meio, que é mais fundo.
      const paraOMeio = passo <= linhasDoLado ? 1 : [0.8, 0][Math.round(passo) - linhasDoLado - 1]!;
      const [lado, frente] = [Math.sin(angulo), Math.cos(angulo)];
      const noVinco = passo <= linhasDoLado ? 0 : vinco * (1 - Math.abs(lado) * paraOMeio) ** 1.5 * (1 - 0.35 * paraOMeio);
      const quina = passo > linhasDoLado ? 0.006 : 0;
      return [lado * BOCA.largura * raio * paraOMeio, altura * subida * quantoSobe + quina - noVinco, frente * BOCA.comprimento * raio * paraOMeio];
    }),
    cor,
  };
}

function fita(cor: string, altura: number): Peca {
  return { forma: torneado([[0.147, altura + 0.004], [0.1575, altura], [0.1595, 0]], 16), cor, escala: [1, 1, 0.99], traco: 0.6 };
}

function laco(cor: string): Peca {
  return { forma: esfera(0.017, 6), cor, posicao: [0.156, 0.024, 0.02], escala: [0.5, 1.15, 1.5], traco: 0.7 };
}

function brilhoDoFeltro(pontos: readonly Trio[], cor: string): Peca {
  return { forma: tubo(pontos, [0.002, 0.0072, 0.002], 3, 3), cor: mudarBrilho(cor, 0.22), traco: 0, brilho: 0.6 };
}

