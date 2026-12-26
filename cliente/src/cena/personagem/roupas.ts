import type { Rosto, Roupa } from '@coiote/compartilhado';
import { caixa, cilindro, disco, esfera, estrela, faixa, folha, grade, poligono, recorte, torneado, tubo, zigueZague, type Trio } from '../desenho/formas';
import { misturarCores, mudarBrilho, type Ligacao, type Peca } from '../desenho/pecas';
import { CORPOS, DENTRO_DO_TRONCO, faixaNoBraco, pecasDasPernas, pecasDosBracos, pontoDoCorpo, prenderNoCorpo, vestir, type Corpo } from './corpo';
import { prender } from './esqueleto';

/** Roupas do editor e as que o jogo veste por conta própria. */
export type Traje = Roupa | 'dealer' | 'barril';

const CREME = '#fbeed2';
const BRANCO = '#fff8ea';
const PRETO = '#352a30';
const OURO = '#f4c542';
const COURO = '#8a5432';
const NO_PEITO = prender('peito');

/** Com lenço no pescoço, a gravata fica guardada. */
export function pecasDaRoupa(traje: Traje, rosto: Rosto, cor: string, tomDePele: string, usaLenco: boolean): Peca[] {
  const corpo = CORPOS[rosto];
  switch (traje) {
    case 'colete':
      return colete(corpo, cor, usaLenco);
    case 'dealer':
      return roupaDoDealer(corpo, cor);
    case 'sobretudo':
      return sobretudo(corpo, cor);
    case 'poncho':
      return poncho(corpo, cor);
    case 'jogador':
      return jogador(corpo, cor, usaLenco);
    case 'xerife':
      return xerife(corpo, cor, usaLenco);
    case 'vestido':
      return vestido(corpo, cor, tomDePele);
    case 'barril':
      return barril(corpo, tomDePele);
  }
}

// ---------------------------------------------------------------------------
// Peças que se repetem
// ---------------------------------------------------------------------------

const camisa = (corpo: Corpo, cor: string): Peca => ({ forma: vestir(corpo, { de: 0.5, ate: 1.035, folga: 0.002, linhas: 7 }), cor, traco: 0.8, ossos: prenderNoCorpo });

/** Decote em V: fechado embaixo e aberto até os ombros. */
const decote = (embaixo: number, emCima: number, comeco = 0.7) => (altura: number) => embaixo + (emCima - embaixo) * Math.min(1, Math.max(0, (altura - comeco) / (0.99 - comeco))) ** 1.15;

/** Peça pequena encostada no tronco, virada para fora. */
function noTronco(corpo: Corpo, forma: Peca['forma'], cor: string, volta: number, altura: number, folga: number, resto: Partial<Peca> = {}): Peca {
  const rotacao: Trio = [altura > 0.86 ? -0.45 : -0.06, volta * 0.9, 0];
  return { forma, cor, posicao: pontoDoCorpo(corpo, volta, altura, folga), rotacao, ossos: prenderNoCorpo, traco: 0.65, ...resto };
}

const botoes = (corpo: Corpo, cor: string, volta: number, alturas: readonly number[], folga: number): Peca[] =>
  alturas.map((altura) => noTronco(corpo, disco(0.0096, 0.006, 6), cor, volta, altura, folga, { traco: 0.45 }));

function colarinho(cor: string): Peca[] {
  const ponta = poligono([[0, 0], [0.056, 0.012], [0.05, -0.052], [0.008, -0.03]]);
  return [
    { forma: torneado([[0.064, 0.998], [0.0745, 1], [0.069, 1.037]], 12), cor, posicao: [0, 0, 0.002], ossos: NO_PEITO, traco: 0.7 },
    { forma: recorte(ponta, 0.007), cor, posicao: [0.007, 1.008, 0.074], rotacao: [-0.72, 0.42, -0.1], ossos: NO_PEITO, traco: 0.7 },
    { forma: recorte(ponta, 0.007), cor, posicao: [-0.007, 1.008, 0.074], rotacao: [0.72, Math.PI - 0.42, -0.1], ossos: NO_PEITO, traco: 0.7 },
  ];
}

function gravataBorboleta(cor: string): Peca[] {
  return [
    ...[-1, 1].map((lado): Peca => ({ forma: tubo([[0, 0.984, 0.094], [lado * 0.022, 0.986, 0.1], [lado * 0.046, 0.988, 0.096]], [0.007, 0.0155, 0.021], 6, 2), cor, ossos: NO_PEITO, traco: 0.75 })),
    { forma: esfera(0.0115, 6), cor: mudarBrilho(cor, 0.07), posicao: [0, 0.984, 0.104], ossos: NO_PEITO, traco: 0.6 },
  ];
}

/** Laço fino com as duas pontas soltas, de jogador de barco a vapor. */
function lacoDeFita(corpo: Corpo, cor: string): Peca[] {
  return [
    ...[-1, 1].flatMap((lado): Peca[] => [
      { forma: tubo([[0, 0.984, 0.096], [lado * 0.03, 1, 0.1], [lado * 0.038, 0.978, 0.103], [0, 0.982, 0.102]], [0.0068], 4, 6), cor, ossos: NO_PEITO, traco: 0.55 },
      { forma: tubo([[lado * 0.003, 0.98, 0.1], pontoDoCorpo(corpo, lado * 0.14, 0.93, 0.013), pontoDoCorpo(corpo, lado * 0.2, 0.862, 0.014)], [0.0068, 0.007, 0.006], 4, 2), cor, ossos: NO_PEITO, traco: 0.55 },
    ]),
    { forma: esfera(0.0105, 5), cor, posicao: [0, 0.982, 0.104], ossos: NO_PEITO, traco: 0.55 },
  ];
}

/** Lapela: a gola do casaco dobrada para fora, dos dois lados do decote. */
function lapelas(corpo: Corpo, cor: string, abertura: (altura: number) => number, folga: number, largura: number, de = 0.73): Peca[] {
  return [-1, 1].map((lado): Peca => ({
    forma: folha(1, 5, false, 0.006, (coluna, linha) => {
      const altura = de + (0.992 - de) * linha;
      // Mais larga perto do ombro, com o bico para fora.
      const abre = largura * Math.sin(Math.min(1, linha * 1.25 + 0.06) * Math.PI * 0.62) * (linha > 0.82 ? 0.72 : 1);
      return pontoDoCorpo(corpo, lado * (abertura(altura) - 0.02 + coluna * abre), altura, folga + 0.006 + 0.004 * coluna);
    }, { verso: false, miolo: DENTRO_DO_TRONCO }),
    cor,
    ossos: prenderNoCorpo,
    traco: 0.75,
  }));
}

const NO_PEITO_ESQUERDO = 0.56;

// ---------------------------------------------------------------------------
// Roupas
// ---------------------------------------------------------------------------

function colete(corpo: Corpo, cor: string, usaLenco: boolean): Peca[] {
  const abertura = decote(0.03, 0.62, 0.78);
  return [
    camisa(corpo, CREME),
    { forma: vestir(corpo, { de: 0.56, ate: 0.985, folga: 0.011, abertura, linhas: 5 }), cor, ossos: prenderNoCorpo },
    ...lapelas(corpo, mudarBrilho(cor, -0.07), abertura, 0.012, 0.3, 0.8),
    ...botoes(corpo, OURO, 0.09, [0.61, 0.67, 0.73, 0.79], 0.02),
    ...[-1, 1].map((lado) => noTronco(corpo, caixa(0.062, 0.011, 0.007), mudarBrilho(cor, -0.12), lado * 0.68, 0.685, 0.019, { traco: 0.5 })),
    // Corrente do relógio, do botão até o bolso.
    { forma: tubo([pontoDoCorpo(corpo, 0.12, 0.73, 0.024), pontoDoCorpo(corpo, 0.34, 0.676, 0.026), pontoDoCorpo(corpo, 0.62, 0.692, 0.022)], [0.0048], 3, 5), cor: OURO, ossos: prenderNoCorpo, traco: 0.45 },
    ...(usaLenco ? [] : [...colarinho(CREME), ...lacoDeFita(corpo, PRETO)]),
    ...pecasDosBracos({ cor: CREME, grossura: [0.066, 0.053, 0] }, { cor: CREME, grossura: [0, 0.052, 0.046] }),
    ...faixaNoBraco('braco', [0.6, 0.66], [0.0615], mudarBrilho(cor, -0.05)),
    ...faixaNoBraco('antebraco', [0.82, 0.92], [0.05], BRANCO),
    ...pecasDasPernas('#5b4a52', COURO),
  ];
}

function roupaDoDealer(corpo: Corpo, cor: string): Peca[] {
  const abertura = decote(0.03, 0.56, 0.76);
  return [
    camisa(corpo, BRANCO),
    { forma: vestir(corpo, { de: 0.55, ate: 0.985, folga: 0.011, abertura, linhas: 5 }), cor, ossos: prenderNoCorpo },
    ...lapelas(corpo, mudarBrilho(cor, -0.08), abertura, 0.012, 0.26, 0.78),
    ...botoes(corpo, OURO, 0.075, [0.6, 0.66, 0.72, 0.78], 0.02),
    ...[-1, 1].map((lado) => noTronco(corpo, caixa(0.07, 0.012, 0.007), mudarBrilho(cor, -0.12), lado * 0.6, 0.7, 0.019, { traco: 0.5 })),
    // Um ás de reserva no bolso, só de enfeite.
    noTronco(corpo, caixa(0.036, 0.05, 0.004, 0.0015), BRANCO, 0.6, 0.735, 0.018, { rotacao: [-0.1, 0.55, -0.16], traco: 0.6 }),
    ...colarinho(BRANCO),
    ...gravataBorboleta(PRETO),
    ...pecasDosBracos({ cor: BRANCO, grossura: [0.07, 0.056, 0] }, { cor: BRANCO, grossura: [0, 0.055, 0.047] }),
    ...faixaNoBraco('braco', [0.58, 0.66], [0.065], PRETO),
    ...faixaNoBraco('antebraco', [0.82, 0.92], [0.052], BRANCO),
    ...pecasDasPernas('#453a42', PRETO),
  ];
}

function sobretudo(corpo: Corpo, cor: string): Peca[] {
  const abertura = decote(0.2, 0.66, 0.66);
  const escuro = mudarBrilho(cor, -0.08);
  return [
    camisa(corpo, misturarCores(cor, CREME, 0.72)),
    ...botoes(corpo, PRETO, 0, [0.62, 0.7, 0.78, 0.86], 0.005),
    { forma: vestir(corpo, { de: 0.5, ate: 0.995, folga: (altura) => 0.022 + Math.max(0, 0.62 - altura) * 0.25, abertura, linhas: 6 }), cor, ossos: prenderNoCorpo },
    ...lapelas(corpo, escuro, abertura, 0.024, 0.42, 0.72),
    // Sobrecapa curta nos ombros e a gola levantada contra a poeira.
    { forma: folha(12, 2, false, 0.007, (coluna, linha) => pontoDoCorpo(corpo, 0.95 + (Math.PI * 2 - 1.9) * coluna, 0.848 + 0.138 * linha, 0.034 - 0.008 * linha), { verso: false, miolo: DENTRO_DO_TRONCO }), cor: escuro, ossos: NO_PEITO },
    {
      forma: folha(10, 1, false, 0.007, (coluna, linha) => {
        const volta = 0.8 + (Math.PI * 2 - 1.6) * coluna;
        const raio = 0.082 + 0.028 * linha;
        return [Math.sin(volta) * raio, 0.985 + linha * (0.05 + 0.018 * Math.abs(Math.sin(volta / 2))), 0.004 + Math.cos(volta) * raio];
      }),
      cor: escuro,
      ossos: NO_PEITO,
    },
    noTronco(corpo, caixa(0.05, 0.034, 0.014), OURO, 0, 0.575, 0.012, { traco: 0.7 }),
    ...pecasDosBracos({ cor, grossura: [0.078, 0.064, 0] }, { cor, grossura: [0, 0.063, 0.057] }),
    ...faixaNoBraco('antebraco', [0.68, 0.92], [0.0635, 0.066], escuro),
    ...pecasDasPernas('#4d4148', '#5a3a28'),
  ];
}

const CORES_DO_BORDADO = ['#fbeed2', '#f0b43c', '#2f8f8a'];

/** Altura do pano a cada passo da gola (0) até a barra (1). É quadrado, com um furo no meio: cai em bico na frente e atrás. */
const alturaDoPoncho = (volta: number, descida: number) => 1.036 - 0.018 * descida - (0.235 + 0.165 * Math.abs(Math.cos(volta)) ** 1.6) * descida ** 1.35;

function pontoDoPoncho(corpo: Corpo, volta: number, descida: number, folga = 0): Trio {
  const [lado, frente] = [Math.sin(volta), Math.cos(volta)];
  const [largura, naFrente] = [0.07 + 0.255 * Math.sin(Math.min(1, descida * 1.12) * Math.PI * 0.5) ** 0.52, 0.062 + 0.19 * Math.sin(Math.min(1, descida * 1.1) * Math.PI * 0.5)];
  const ondas = 0.007 * Math.sin(volta * 8) * descida ** 2;
  const altura = alturaDoPoncho(volta, descida);
  const doCorpo = pontoDoCorpo(corpo, volta, Math.max(0.56, altura), 0.03);
  const [deLado, deFundo] = [lado * (largura + ondas + folga), frente * (naFrente + ondas + folga)];
  // Quem tem barriga empurra o pano.
  const barriga = doCorpo[2] * Math.min(1, descida * 2);
  return [Math.abs(deLado) < Math.abs(doCorpo[0]) ? doCorpo[0] : deLado, altura, frente > 0 ? Math.max(deFundo, barriga) : Math.min(deFundo, barriga)];
}

/** Empurra para fora o que entraria na roupa: trança, lenço e barba descansam por cima dela. */
export function porCimaDaRoupa(traje: Traje, rosto: Rosto, [x, y, z]: Trio, folga: number): Trio {
  const [deLado, , deFrente] = pontoDaRoupa(traje, rosto, Math.atan2(x, z), y);
  const empurrao = Math.max(1, (Math.hypot(deLado, deFrente) + folga) / Math.hypot(x, z));
  return [x * empurrao, y, z * empurrao];
}

/** Até onde a roupa chega em cada direção. */
export function pontoDaRoupa(traje: Traje, rosto: Rosto, volta: number, altura: number): Trio {
  const corpo = CORPOS[rosto];
  if (traje !== 'poncho') return pontoDoCorpo(corpo, volta, altura, traje === 'sobretudo' ? 0.034 : 0.014);
  let [emCima, embaixo] = [0, 1];
  for (let tentativa = 0; tentativa < 8; tentativa++) {
    const meio = (emCima + embaixo) / 2;
    if (alturaDoPoncho(volta, meio) > altura) emCima = meio;
    else embaixo = meio;
  }
  return pontoDoPoncho(corpo, volta, emCima);
}

function poncho(corpo: Corpo, cor: string): Peca[] {
  const escuro = mudarBrilho(cor, -0.09);
  const enfeites = CORES_DO_BORDADO.filter((bordado) => bordado !== cor);
  const lugar = (volta: number, descida: number, folga?: number) => pontoDoPoncho(corpo, volta, descida, folga);
  /** Os lados do pano sobem um pouco junto com os braços. */
  const prenderNoPoncho = (ponto: { x: number; y: number }): Ligacao => prender('peito', ponto.x > 0 ? 'bracoE' : 'bracoD', Math.min(0.5, Math.max(0, (Math.abs(ponto.x) - 0.1) * 3)) * Math.min(1, Math.max(0, (1 - ponto.y) / 0.12)));
  const COLUNAS = 20;
  const listra = (de: number, ate: number, corDaListra: string, linhas = 1): Peca => ({
    forma: grade(COLUNAS, linhas, true, (coluna, linha) => lugar(coluna * Math.PI * 2, de + (ate - de) * linha)), cor: corDaListra, ossos: prenderNoPoncho, traco: 0,
  });
  return [
    { ...camisa(corpo, CREME), traco: 0 },
    // Uma malha só para o contorno; as listras coloridas formam o pano.
    { forma: folha(COLUNAS, 5, true, 0.006, (coluna, linha) => lugar(coluna * Math.PI * 2, linha), { verso: false, semBeiradaNoComeco: true, miolo: DENTRO_DO_TRONCO }), cor: escuro, ossos: prenderNoPoncho, soContorno: true },
    { forma: folha(COLUNAS, 1, true, 0.012, (coluna, linha) => lugar(coluna * Math.PI * 2, 0.9 + 0.1 * linha, -0.001), { semBeiradaNoComeco: true }), cor: escuro, ossos: prenderNoPoncho, traco: 0 },
    listra(0, 0.36, cor, 3),
    listra(0.36, 0.42, enfeites[0]!),
    listra(0.42, 0.5, enfeites[1]!),
    listra(0.5, 0.56, enfeites[0]!),
    listra(0.56, 0.8, escuro, 2),
    listra(0.8, 0.86, enfeites[1]!),
    listra(0.86, 1, cor),
    { forma: zigueZague(13, 0.3, (volta, distancia) => lugar(volta * Math.PI * 2, 0.6 + 0.16 * distancia, 0.004)), cor: enfeites[0]!, ossos: prenderNoPoncho, traco: 0 },
    ...pecasDosBracos({ cor: CREME, grossura: [0.036, 0.042, 0] }, { cor: CREME, grossura: [0, 0.046, 0.045] }),
    ...faixaNoBraco('antebraco', [0.74, 0.92], [0.05], COURO),
    ...pecasDasPernas('#6b5648', COURO),
  ];
}

function jogador(corpo: Corpo, cor: string, usaLenco: boolean): Peca[] {
  const abertura = decote(0.16, 0.6, 0.64);
  const cetim = misturarCores(cor, '#1d1420', 0.42);
  const corDoColete = cor === '#e0a12f' ? '#7b4a8f' : '#e0a12f';
  return [
    camisa(corpo, BRANCO),
    { forma: vestir(corpo, { de: 0.55, ate: 0.94, folga: 0.008, abertura: decote(0.02, 0.6, 0.8), linhas: 5 }), cor: corDoColete, ossos: prenderNoCorpo, traco: 0.7 },
    ...botoes(corpo, PRETO, 0.05, [0.62, 0.68, 0.74, 0.8], 0.016),
    { forma: vestir(corpo, { de: 0.5, ate: 0.99, folga: 0.019, abertura, linhas: 6 }), cor, ossos: prenderNoCorpo },
    ...lapelas(corpo, cetim, abertura, 0.02, 0.36, 0.68),
    ...(usaLenco ? [] : [...colarinho(BRANCO), ...lacoDeFita(corpo, '#a8303a')]),
    // O lenço no bolso e o alfinete de espadas.
    noTronco(corpo, recorte(poligono([[-0.024, 0], [-0.017, 0.032], [-0.002, 0.012], [0.011, 0.034], [0.024, 0]]), 0.006), BRANCO, NO_PEITO_ESQUERDO + 0.14, 0.846, 0.026, { traco: 0.6 }),
    noTronco(corpo, caixa(0.056, 0.01, 0.007), cetim, NO_PEITO_ESQUERDO + 0.14, 0.845, 0.028, { traco: 0.5 }),
    ...pecasDosBracos({ cor, grossura: [0.074, 0.058, 0] }, { cor, grossura: [0, 0.057, 0.05] }),
    ...faixaNoBraco('antebraco', [0.86, 0.95], [0.047], BRANCO),
    ...faixaNoBraco('antebraco', [0.77, 0.83], [0.0535], cetim),
    ...pecasDasPernas('#453a42', PRETO),
  ];
}

function xerife(corpo: Corpo, cor: string, usaLenco: boolean): Peca[] {
  const couro = cor === '#8a5432' ? '#5e3a26' : COURO;
  const abertura = decote(0.24, 0.6, 0.6);
  const costura = (lado: number): Peca => ({
    forma: tubo([0.6, 0.72, 0.84, 0.94].map((altura) => pontoDoCorpo(corpo, lado * (abertura(altura) + 0.1), altura, 0.0205)), [0.0032], 3, 4), cor: '#e8c48a', traco: 0, ossos: prenderNoCorpo,
  });
  return [
    camisa(corpo, cor),
    ...botoes(corpo, CREME, 0, [0.62, 0.7, 0.78, 0.86, 0.93], 0.006),
    { forma: vestir(corpo, { de: 0.57, ate: 0.985, folga: 0.0145, abertura, linhas: 7 }), cor: couro, ossos: prenderNoCorpo },
    costura(1),
    costura(-1),
    noTronco(corpo, recorte(estrela(5, 0.045, 0.021), 0.01), OURO, NO_PEITO_ESQUERDO + 0.06, 0.852, 0.0235, { rotacao: [-0.25, 0.56, 0.06], traco: 0.9 }),
    ...(usaLenco ? [] : [...colarinho(cor), ...gravataDeCordao(corpo)]),
    { forma: torneado([[0.98, -0.02], [1.05, -0.02], [1.05, 0.02], [0.98, 0.02]], 14), cor: '#5e3a26', posicao: [0, 0.565, 0.002], escala: [corpo[1]![1] + 0.008, 1, (corpo[1]![2] + corpo[1]![3]) / 2 + 0.01], ossos: prender('quadril'), traco: 0.8 },
    { forma: caixa(0.062, 0.05, 0.016), cor: OURO, posicao: [0, 0.565, corpo[1]![2] + 0.014], ossos: prender('quadril'), traco: 0.8 },
    ...pecasDosBracos({ cor, grossura: [0.069, 0.055, 0] }, { cor, grossura: [0, 0.054, 0.046] }),
    ...faixaNoBraco('antebraco', [0.62, 0.92], [0.0535, 0.052], couro),
    ...pecasDasPernas('#4c5a78', couro),
  ];
}

/** Cordão com presilha de prata. */
function gravataDeCordao(corpo: Corpo): Peca[] {
  return [
    ...[-1, 1].map((lado): Peca => ({ forma: tubo([[lado * 0.026, 1.0, 0.084], pontoDoCorpo(corpo, lado * 0.02, 0.945, 0.012), pontoDoCorpo(corpo, lado * 0.075, 0.855, 0.012)], [0.005], 4, 2), cor: PRETO, traco: 0.4, ossos: NO_PEITO })),
    { forma: disco(0.0175, 0.009, 8).scale(1, 1.25, 1), cor: '#cfd6da', posicao: pontoDoCorpo(corpo, 0, 0.945, 0.017), ossos: NO_PEITO, traco: 0.6 },
  ];
}

function vestido(corpo: Corpo, cor: string, tomDePele: string): Peca[] {
  const escuro = mudarBrilho(cor, -0.11);
  const renda = cor === '#3b3038' ? '#a8303a' : PRETO;
  const babado = (altura: number, folga: number, tamanho: number, corDoBabado: string, ondas: number): Peca => ({
    forma: folha(ondas * 2, 1, true, 0.005, (coluna, linha) => {
      const volta = coluna * Math.PI * 2;
      const [lado, , fundo] = pontoDoCorpo(corpo, volta, altura - tamanho * linha * 0.8, folga + tamanho * 0.42 * linha);
      const onda = Math.sin(volta * ondas + Math.PI / 4) * 0.012 * linha;
      return [lado * (1 + onda), altura - tamanho * linha + onda, fundo * (1 + onda)];
    }, { verso: false, miolo: DENTRO_DO_TRONCO }),
    cor: corDoBabado,
    ossos: prenderNoCorpo,
    traco: 0.75,
  });
  return [
    // Colo e ombros à mostra.
    { forma: vestir(corpo, { de: 0.8, ate: 1.035, folga: 0, linhas: 6 }), cor: tomDePele, ossos: prenderNoCorpo },
    { forma: vestir(corpo, { de: 0.55, ate: 0.885, folga: 0.007, linhas: 6 }), cor, ossos: prenderNoCorpo },
    { forma: folha(4, 4, false, 0.005, (coluna, linha) => pontoDoCorpo(corpo, (coluna - 0.5) * (0.62 + 0.4 * linha), 0.57 + 0.305 * linha, 0.0125), { verso: false, miolo: DENTRO_DO_TRONCO }), cor: escuro, ossos: prenderNoCorpo, traco: 0.7 },
    ...[0.63, 0.7, 0.77, 0.84].flatMap((altura) => [-1, 1].map((lado): Peca => ({ forma: tubo([pontoDoCorpo(corpo, lado * 0.17, altura - 0.018, 0.021), pontoDoCorpo(corpo, lado * -0.17, altura + 0.018, 0.022)], [0.0042], 3, 1), cor: CREME, ossos: prenderNoCorpo, traco: 0 }))),
    babado(0.912, 0.012, 0.045, renda, 10),
    babado(0.575, 0.012, 0.06, renda, 10),
    // Saia rodada, que cobre as pernas.
    {
      forma: grade(16, 3, true, (coluna, linha) => {
        const volta = coluna * Math.PI * 2;
        const abre = Math.sin(linha * Math.PI * 0.5);
        return [Math.sin(volta) * (0.16 + 0.12 * abre + 0.01 * Math.sin(volta * 8 + 0.7) * linha), 0.565 - 0.33 * linha ** 1.3, 0.02 + Math.cos(volta) * (0.12 + 0.12 * abre) + 0.2 * linha * Math.max(0, Math.cos(volta))];
      }),
      cor,
      ossos: prender('quadril'),
    },
    // Gargantilha com pedra.
    { forma: faixa([0, 1.014, 0.004], [0, 1.034, 0.002], 0.0715, 0.0695, 12), cor: renda, ossos: prender('peito', 'pescoco', 0.6), traco: 0.6 },
    { forma: esfera(0.0125, 6), cor: OURO, posicao: [0, 1.006, 0.078], escala: [1, 1.25, 0.6], ossos: prender('peito', 'pescoco', 0.5), traco: 0.6 },
    ...pecasDosBracos({ cor: tomDePele, grossura: [0.052, 0.042, 0] }, { cor: tomDePele, grossura: [0, 0.041, 0.035] }),
    // Manga bufante caída no ombro e luva de renda.
    ...faixaNoBraco('braco', [0.16, 0.34], [0.066, 0.068], cor, 1),
    ...faixaNoBraco('braco', [0.46, 0.5], [0.056], renda, 0.6),
    ...faixaNoBraco('antebraco', [0.24, 0.94], [0.0445, 0.0395], renda),
  ];
}

/** Quem zera as fichas perde até a roupa do corpo. */
function barril(corpo: Corpo, tomDePele: string): Peca[] {
  const TABUAS = 11;
  const perfil = (altura: number) => 0.236 + 0.03 * Math.sin(Math.min(1, Math.max(0, (altura - 0.5) / 0.4)) * Math.PI);
  const madeira = ['#c88a4a', '#b97a3d', '#d3985a'];
  return [
    { forma: vestir(corpo, { de: 0.72, ate: 1.035, folga: 0, linhas: 7 }), cor: tomDePele, ossos: prenderNoCorpo },
    ...Array.from({ length: TABUAS }, (_, tabua): Peca => ({
      forma: folha(1, 3, false, 0.016, (coluna, linha) => {
        const volta = ((tabua + 0.04 + coluna * 0.92) / TABUAS) * Math.PI * 2;
        const altura = 0.47 + 0.425 * linha;
        return [Math.sin(volta) * perfil(altura), altura, Math.cos(volta) * perfil(altura) * 0.98];
      }, { verso: false, miolo: DENTRO_DO_TRONCO }),
      cor: madeira[tabua % 3]!,
      ossos: prender('tronco'),
      traco: 0.8,
    })),
    { forma: cilindro(0.225, 0.225, 0.01, 11), cor: '#5a3726', posicao: [0, 0.86, 0], ossos: prender('tronco'), traco: 0 },
    ...[0.555, 0.8].map((altura): Peca => ({ forma: torneado([[0.99, -0.016], [1.03, -0.016], [1.03, 0.016], [0.99, 0.016]], 22), cor: '#7d828c', posicao: [0, altura, 0], escala: [perfil(altura) + 0.003, 1, perfil(altura) * 0.98 + 0.003], ossos: prender('tronco'), traco: 0.8 })),
    // Suspensórios de corda.
    ...[-1, 1].map((lado): Peca => ({
      forma: tubo([[lado * 0.115, 0.868, 0.216], pontoDoCorpo(corpo, lado * 0.75, 0.955, 0.014), [lado * 0.118, 0.995, 0], pontoDoCorpo(corpo, lado * 2.35, 0.95, 0.014), [lado * 0.115, 0.868, -0.212]], [0.0145], 4, 8),
      cor: '#c23b2e',
      ossos: ({ y }) => prender('tronco', 'peito', y > 0.9 ? 1 : 0),
      traco: 0.8,
    })),
    ...pecasDosBracos({ cor: tomDePele, grossura: [0.058, 0.046, 0] }, { cor: tomDePele, grossura: [0, 0.045, 0.036] }),
    ...pecasDasPernas(tomDePele, tomDePele),
  ];
}
