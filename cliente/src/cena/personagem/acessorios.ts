import type { Acessorio, Rosto } from '@coiote/compartilhado';
import { disco, esfera, folha, grade, tubo, type Trio } from '../desenho/formas';
import { mudarBrilho, type Peca } from '../desenho/pecas';
import { FORMAS_DAS_CABECAS, direcaoNaCabeca, pontoDaCabeca, pontoNoRosto } from './cabeca';
import { prender } from './esqueleto';
import { OLHOS } from './rosto';
import { porCimaDaRoupa, type Traje } from './roupas';

const NA_CABECA = prender('cabeca');

export function pecasDoAcessorio(acessorio: Acessorio, rosto: Rosto, corDaRoupa: string, traje: Traje): Peca[] {
  switch (acessorio) {
    case 'nenhum':
      return [];
    case 'lenco':
      // O poncho começa na gola e taparia o lenço inteiro.
      return lenco(corDaRoupa, (ponto) => (traje === 'poncho' ? porCimaDaRoupa(traje, rosto, ponto, 0.013) : ponto));
    case 'oculos':
      return oculos(rosto);
    case 'tapaOlho':
      return tapaOlho(rosto);
    case 'palito':
      return palito(rosto);
  }
}

/** Lenço de vaqueiro: a volta no pescoço, a ponta no peito e o nó atrás. */
function lenco(corDaRoupa: string, assentar: (ponto: Trio) => Trio): Peca[] {
  // Vermelho combina com tudo, menos com roupa vermelha.
  const cor = corDaRoupa === '#c23b2e' ? '#2f6aa3' : '#c23b2e';
  const NO_PEITO = prender('peito');
  const noPano = (volta: number, descida: number) => assentar(pontoDoLenco(volta, descida));
  const bolinha = (volta: number, descida: number): Peca => {
    const [x, y, z] = noPano(volta, descida);
    return { forma: disco(0.0072, 0.004, 5), cor: '#fff3da', posicao: [x + Math.sin(volta) * 0.002, y, z + Math.cos(volta) * 0.002], rotacao: [-0.5, volta, 0], traco: 0, ossos: NO_PEITO };
  };
  const pontaDoNo = (pontos: readonly Trio[]): Peca => ({ forma: tubo(pontos.map(assentar), [0.014, 0.018, 0.004], 5, 2), cor, ossos: NO_PEITO });
  return [
    { forma: folha(16, 2, true, 0.006, (volta, descida) => noPano(volta * Math.PI * 2, descida), { verso: false, semBeiradaNoComeco: true, miolo: [0, 0.98, 0] }), cor, ossos: NO_PEITO },
    pontaDoNo([[-0.02, 1.012, -0.108], [-0.05, 0.975, -0.135], [-0.062, 0.925, -0.14]]),
    pontaDoNo([[0.02, 1.012, -0.108], [0.044, 0.968, -0.137], [0.04, 0.915, -0.142]]),
    ...([[0, 0.42], [-0.34, 0.62], [0.34, 0.62], [0, 0.8], [-0.7, 0.45], [0.7, 0.45]] as const).map(([volta, descida]) => bolinha(volta, descida)),
  ];
}

function pontoDoLenco(volta: number, descida: number): Trio {
  const frente = Math.max(0, Math.cos(volta));
  const ponta = frente ** 5;
  const abertura = 0.078 + 0.052 * Math.sin(Math.min(1, descida * 1.5) * (Math.PI / 2));
  const altura = 1.034 - descida * (0.052 + 0.088 * ponta) - 0.012 * frente;
  return [Math.sin(volta) * (abertura - 0.03 * ponta * descida), altura, 0.004 + Math.cos(volta) * (abertura - 0.006) + 0.026 * ponta * descida];
}

function oculos(rosto: Rosto): Peca[] {
  const { distancia, altura, largura, alto } = OLHOS[rosto];
  const forma = FORMAS_DAS_CABECAS[rosto];
  const raio = Math.max(largura, alto) + 0.0065;
  const frente = pontoNoRosto(distancia, altura, forma, 0.03)[2];
  const ouro = '#e8b13a';
  const naOrelha = pontoDaCabeca(direcaoNaCabeca(Math.PI / 2, 1.5), forma, 0.006);
  return [
    ...[-1, 1].flatMap((lado): Peca[] => [
      { forma: aro(raio, 0.0056), cor: ouro, posicao: [lado * distancia, altura, frente], rotacao: [0, lado * 0.2, 0], traco: 0.6, ossos: NA_CABECA },
      { forma: tubo([[lado * (distancia + raio), altura + 0.006, frente - 0.012], [lado * naOrelha.x, naOrelha.y + 0.012, 0.045]], [0.0045], 4, 1), cor: ouro, traco: 0.5, ossos: NA_CABECA },
    ]),
    { forma: tubo([[-(distancia - raio) - 0.002, altura + 0.004, frente + 0.004], [0, altura + 0.013, frente + 0.01], [distancia - raio + 0.002, altura + 0.004, frente + 0.004]], [0.0045], 4, 2), cor: ouro, traco: 0.5, ossos: NA_CABECA },
  ];
}

/** Aro de óculos: um anel de quatro lados. */
function aro(raio: number, grossura: number) {
  const beiradas = [[grossura, 0], [0, grossura], [-grossura, 0], [0, -grossura], [grossura, 0]] as const;
  return grade(16, 4, true, (volta, linha) => {
    const [paraFora, paraFrente] = beiradas[Math.round(linha * 4)]!;
    const angulo = volta * Math.PI * 2;
    return [Math.cos(angulo) * (raio + paraFora), Math.sin(angulo) * (raio + paraFora), paraFrente];
  });
}

function tapaOlho(rosto: Rosto): Peca[] {
  const { distancia, altura, largura, alto } = OLHOS[rosto];
  const forma = FORMAS_DAS_CABECAS[rosto];
  const couro = '#33262a';
  const daFaixa = (volta: number, descida: number): Trio => {
    const { x, y, z } = pontoDaCabeca(direcaoNaCabeca(volta, descida), forma, 0.0045);
    return [x, y, z];
  };
  return [
    {
      // Estufado no meio, para o olho não furar o couro.
      forma: grade(14, 3, true, (volta, linha) => {
        const angulo = volta * Math.PI * 2;
        const raio = Math.min(1, linha * 1.5);
        // Mais reto em cima e redondo embaixo.
        const deAltura = Math.sin(angulo) > 0 ? Math.min(0.72, Math.sin(angulo)) * 1.35 : Math.sin(angulo) * 1.22;
        return pontoNoRosto(distancia + Math.cos(angulo) * largura * 1.2 * raio, altura + deAltura * alto * raio, forma, linha === 1 ? 0 : 0.0165 + 0.008 * (1 - raio ** 2));
      }),
      cor: couro,
      traco: 0.9,
      ossos: NA_CABECA,
    },
    { forma: tubo([[distancia - 0.022, altura + 0.02, 0], [distancia, altura + 0.024, 0], [distancia + 0.02, altura + 0.018, 0]].map(([horizontal, vertical]) => pontoNoRosto(horizontal!, vertical!, forma, 0.0245)), [0.001, 0.0046, 0.001], 3, 2), cor: mudarBrilho(couro, 0.2), traco: 0, brilho: 0.4, ossos: NA_CABECA },
    // A tira sobe da testa e dá a volta por cima da orelha.
    { forma: tubo([daFaixa(0.36, 1.18), daFaixa(-0.2, 0.92), daFaixa(-0.85, 0.86), daFaixa(-1.6, 1.05), daFaixa(-2.5, 1.3), daFaixa(-3.14, 1.42)], [0.0068], 4, 8), cor: couro, traco: 0.5, ossos: NA_CABECA },
    { forma: tubo([daFaixa(0.6, 1.3), daFaixa(1.1, 1.3), daFaixa(1.62, 1.34), daFaixa(2.4, 1.4), daFaixa(3.14, 1.42)], [0.0068], 4, 7), cor: couro, traco: 0.5, ossos: NA_CABECA },
  ];
}

/** Talo de capim no canto da boca. */
function palito(rosto: Rosto): Peca[] {
  const forma = FORMAS_DAS_CABECAS[rosto];
  const naBoca = pontoNoRosto(-0.024, 1.128, forma, -0.004);
  const ponta: Trio = [naBoca[0] - 0.075, naBoca[1] + 0.012, naBoca[2] + 0.085];
  const meio: Trio = [naBoca[0] - 0.034, naBoca[1] + 0.012, naBoca[2] + 0.046];
  const NO_QUEIXO = prender('queixo');
  return [
    { forma: tubo([naBoca, meio, ponta], [0.0038, 0.0036, 0.0032], 4, 2), cor: '#d9c25a', traco: 0.5, ossos: NO_QUEIXO },
    ...[0, 1, 2].map((folhinha): Peca => ({ forma: esfera(0.0085, 5), cor: '#e8cf6a', posicao: [ponta[0] - 0.007 * folhinha, ponta[1] + 0.003 * folhinha + (folhinha % 2 ? 0.006 : -0.002), ponta[2] + 0.009 * folhinha], escala: [0.7, 0.8, 1.2], traco: 0.5, ossos: NO_QUEIXO })),
  ];
}
