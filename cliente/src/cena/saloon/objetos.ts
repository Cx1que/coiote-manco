import { caixa, cilindro, cone, disco, esfera, estrela, folha, grade, poligono, recorte, torneado, tubo, type Trio } from '../desenho/formas';
import { TINTA_DO_TRACO, misturarCores, moverPecas, mudarBrilho, type Peca } from '../desenho/pecas';
import { ShapeGeometry } from 'three';

/** Cada função devolve as peças de um objeto apoiado no chão, ou na prateleira, em y = 0. */

export const MADEIRA = { clara: '#c98a4e', media: '#a8643b', escura: '#6b3c28' };
export const LATAO = '#f4c542';
const FERRO = '#5a5560';
const CREME = '#fbeed2';
const VERMELHO = '#b5362e';

/** Quanto o traço das silhuetas passa da beirada, em metros. */
const TRACO_DA_SILHUETA = 0.0065;

/**
 * Figura chapada, como um recorte de papelão, com o traço em volta. Para o que só é visto de
 * frente: garrafas na prateleira, montanhas e cactos lá fora. Custa uma dúzia de triângulos.
 */
export function silhueta(pontos: readonly (readonly [number, number])[], cor: string, { traco = TRACO_DA_SILHUETA, brilho = 0 }: { traco?: number; brilho?: number } = {}): Peca[] {
  const desenho: Peca = { forma: new ShapeGeometry(poligono(pontos), 4), cor, traco: 0, brilho };
  if (traco === 0) return [desenho];
  return [{ forma: new ShapeGeometry(poligono(engordar(pontos, traco)), 4), cor: TINTA_DO_TRACO, posicao: [0, 0, -0.004], traco: 0, brilho: 1 }, desenho];
}

/** Afasta cada ponto do desenho para fora, na direção do meio dos dois lados vizinhos. */
function engordar(pontos: readonly (readonly [number, number])[], quanto: number): (readonly [number, number])[] {
  const area = pontos.reduce((soma, [x, y], indice) => {
    const [proximoX, proximoY] = pontos[(indice + 1) % pontos.length]!;
    return soma + x * proximoY - proximoX * y;
  }, 0);
  const paraFora = Math.sign(area);
  const normalDoLado = ([x, y]: readonly [number, number], [outroX, outroY]: readonly [number, number]) => {
    const comprimento = Math.max(0.0001, Math.hypot(outroX - x, outroY - y));
    return [((outroY - y) / comprimento) * paraFora, (-(outroX - x) / comprimento) * paraFora] as const;
  };
  return pontos.map((ponto, indice) => {
    const anterior = normalDoLado(pontos[(indice + pontos.length - 1) % pontos.length]!, ponto);
    const seguinte = normalDoLado(ponto, pontos[(indice + 1) % pontos.length]!);
    const [somaX, somaY] = [anterior[0] + seguinte[0], anterior[1] + seguinte[1]];
    // Em pontas finas o deslocamento cresceria sem limite.
    const alongar = quanto * Math.min(2.2, 2 / Math.max(0.4, somaX * anterior[0] + somaY * anterior[1])) * 0.5;
    return [ponto[0] + somaX * alongar, ponto[1] + somaY * alongar] as const;
  });
}

const retangulo = (largura: number, altura: number, base = 0): [number, number][] => [[-largura / 2, base], [largura / 2, base], [largura / 2, base + altura], [-largura / 2, base + altura]];

// ---------------------------------------------------------------------------
// Bar
// ---------------------------------------------------------------------------

const PERFIS_DE_GARRAFA = [
  // Uísque de ombro quadrado, garrafa comprida, garrafão e licor.
  { meio: [[0.045, 0], [0.047, 0.17], [0.036, 0.2], [0.016, 0.215], [0.016, 0.275]], rotulo: [0.05, 0.075] },
  { meio: [[0.034, 0], [0.036, 0.16], [0.018, 0.225], [0.014, 0.315]], rotulo: [0.045, 0.07] },
  { meio: [[0.058, 0.004], [0.066, 0.05], [0.062, 0.12], [0.034, 0.165], [0.017, 0.18], [0.017, 0.215]], rotulo: [0.045, 0.055] },
  { meio: [[0.04, 0], [0.028, 0.07], [0.046, 0.135], [0.03, 0.18], [0.013, 0.2], [0.013, 0.26]], rotulo: [0.012, 0.035] },
] as const;

/** Garrafa de prateleira: silhueta, rótulo, rolha e um risco de brilho. */
export function garrafaDePrateleira(modelo: number, corDoVidro: string, corDoRotulo: string): Peca[] {
  const { meio, rotulo } = PERFIS_DE_GARRAFA[modelo % PERFIS_DE_GARRAFA.length]!;
  const [topo, gargalo] = [meio[meio.length - 1]![1], meio[meio.length - 1]![0]];
  const contorno = [...meio, ...[...meio].reverse().map(([lado, altura]) => [-lado, altura] as const)];
  const barriga = Math.max(...meio.map(([lado]) => lado));
  return [
    ...silhueta(retangulo(gargalo * 1.7, 0.028, topo - 0.004), '#d9a566'),
    ...silhueta(contorno, corDoVidro),
    { forma: new ShapeGeometry(poligono(retangulo(barriga * 1.7, rotulo[1], rotulo[0]))), cor: corDoRotulo, posicao: [0, 0, 0.003], traco: 0 },
    { forma: new ShapeGeometry(poligono(retangulo(0.007, topo * 0.45, topo * 0.28))), cor: misturarCores(corDoVidro, '#ffffff', 0.55), posicao: [-barriga * 0.62, 0, 0.004], traco: 0, brilho: 0.5 },
  ];
}

/** Garrafa inteira, para o que é visto de todos os lados. */
export function garrafa(corDoVidro = '#8a4a22', corDoRotulo = CREME): Peca[] {
  return [
    { forma: torneado([[0, 0], [0.038, 0], [0.04, 0.15], [0.017, 0.2], [0.0155, 0.27], [0, 0.27]], 8), cor: corDoVidro },
    { forma: cilindro(0.0412, 0.0412, 0.07, 8), cor: corDoRotulo, posicao: [0, 0.085, 0], traco: 0 },
    { forma: cilindro(0.014, 0.014, 0.03, 6), cor: '#d9a566', posicao: [0, 0.28, 0], traco: 0.7 },
  ];
}

export function banquinho(): Peca[] {
  return [
    { forma: cilindro(0.175, 0.165, 0.07, 12), cor: VERMELHO, posicao: [0, 0.72, 0] },
    { forma: cilindro(0.182, 0.182, 0.025, 12), cor: LATAO, posicao: [0, 0.69, 0], traco: 0 },
    ...[0, 1, 2, 3].map((perna): Peca => {
      const angulo = (perna * Math.PI) / 2 + Math.PI / 4;
      return { forma: tubo([[Math.cos(angulo) * 0.1, 0.68, Math.sin(angulo) * 0.1], [Math.cos(angulo) * 0.17, 0.01, Math.sin(angulo) * 0.17]], [0.02, 0.016], 4, 1), cor: MADEIRA.escura };
    }),
    { forma: torneado([[0.142, 0.235], [0.156, 0.25], [0.142, 0.265]], 10), cor: MADEIRA.media, traco: 0.7 },
  ];
}

export function caixaRegistradora(): Peca[] {
  return [
    { forma: caixa(0.42, 0.16, 0.32), cor: '#a8752c', posicao: [0, 0.08, 0] },
    { forma: caixa(0.36, 0.2, 0.2), cor: '#c68f38', posicao: [0, 0.25, -0.04] },
    { forma: caixa(0.28, 0.1, 0.05), cor: CREME, posicao: [0, 0.4, -0.05] },
    ...[0, 1, 2].flatMap((linha) => [0, 1, 2, 3].map((coluna): Peca => ({ forma: disco(0.013, 0.012, 6), cor: linha % 2 ? VERMELHO : CREME, posicao: [-0.11 + coluna * 0.073, 0.175 + linha * 0.048, 0.075 + (2 - linha) * 0.022], rotacao: [-0.7, 0, 0], traco: 0 }))),
    { forma: tubo([[0.2, 0.22, 0], [0.26, 0.22, 0], [0.26, 0.32, 0]], [0.011], 4, 2), cor: FERRO },
  ];
}

export function torneiraDeCerveja(): Peca[] {
  return [
    { forma: cilindro(0.075, 0.095, 0.05, 10), cor: LATAO, posicao: [0, 0.025, 0] },
    { forma: cilindro(0.045, 0.055, 0.3, 10), cor: LATAO, posicao: [0, 0.2, 0] },
    { forma: esfera(0.062, 8), cor: LATAO, posicao: [0, 0.38, 0] },
    { forma: tubo([[0, 0.29, 0.04], [0, 0.3, 0.12], [0, 0.24, 0.13]], [0.014], 5, 3), cor: '#d79f2a' },
    { forma: tubo([[0, 0.32, 0.1], [0, 0.45, 0.13]], [0.013, 0.02], 5, 1), cor: MADEIRA.escura },
  ];
}

export function caneca(): Peca[] {
  return [
    { forma: cilindro(0.043, 0.04, 0.1, 9), cor: '#e9a23a', posicao: [0, 0.05, 0] },
    { forma: esfera(0.047, 8), cor: '#fffaf0', posicao: [0, 0.105, 0], escala: [1, 0.5, 1] },
    { forma: tubo([[0.04, 0.085, 0], [0.078, 0.07, 0], [0.072, 0.03, 0], [0.04, 0.02, 0]], [0.009], 4, 4), cor: '#d5ecea' },
  ];
}

// ---------------------------------------------------------------------------
// Móveis
// ---------------------------------------------------------------------------

/** Cadeira de encosto redondo. O encosto fica para trás, em z negativo. */
export function cadeira(cor = MADEIRA.media): Peca[] {
  const escura = mudarBrilho(cor, -0.09);
  const perna = (de: Trio, ate: Trio): Peca => ({ forma: tubo([de, ate], [0.021, 0.017], 4, 1), cor: escura, traco: 0.9 });
  const doArco = (angulo: number): Trio => [Math.sin(angulo) * 0.2, 0.62 + Math.cos(angulo) * 0.36, -0.21 - Math.cos(angulo) * 0.075];
  return [
    { forma: cilindro(0.215, 0.205, 0.045, 12), cor, posicao: [0, 0.455, 0], escala: [1, 1, 0.96] },
    perna([0.14, 0.44, 0.13], [0.18, 0.01, 0.17]),
    perna([-0.14, 0.44, 0.13], [-0.18, 0.01, 0.17]),
    perna([0.14, 0.44, -0.13], [0.18, 0.01, -0.19]),
    perna([-0.14, 0.44, -0.13], [-0.18, 0.01, -0.19]),
    { forma: tubo([[-0.172, 0.47, -0.12], doArco(-1.45), doArco(-0.75), doArco(0), doArco(0.75), doArco(1.45), [0.172, 0.47, -0.12]], [0.021], 5, 9), cor: escura },
    ...[-0.085, 0, 0.085].map((lado): Peca => ({ forma: tubo([[lado * 0.9, 0.47, -0.17], [lado * 1.15, 0.965 - Math.abs(lado) * 0.35, -0.28]], [0.011], 4, 1), cor, traco: 0.7 })),
  ];
}

export function mesinha(): Peca[] {
  return [
    { forma: cilindro(0.46, 0.45, 0.045, 16), cor: MADEIRA.media, posicao: [0, 0.72, 0] },
    { forma: cilindro(0.045, 0.06, 0.62, 7), cor: MADEIRA.escura, posicao: [0, 0.4, 0] },
    ...[0, 1, 2].map((pe): Peca => {
      const angulo = (pe * Math.PI * 2) / 3;
      return { forma: tubo([[0, 0.17, 0], [Math.cos(angulo) * 0.18, 0.1, Math.sin(angulo) * 0.18], [Math.cos(angulo) * 0.32, 0.025, Math.sin(angulo) * 0.32]], [0.03, 0.026], 4, 3), cor: MADEIRA.escura };
    }),
  ];
}

export function barrilDePe(corDaMadeira = '#b9753c'): Peca[] {
  const perfil = [[0, 0], [0.235, 0], [0.285, 0.2], [0.295, 0.4], [0.285, 0.6], [0.235, 0.8], [0, 0.8]] as const;
  const aro = (altura: number, raio: number): Peca => ({ forma: torneado([[raio, altura - 0.022], [raio + 0.012, altura - 0.02], [raio + 0.012, altura + 0.02], [raio, altura + 0.022]], 14), cor: FERRO, traco: 0.8 });
  return [
    { forma: torneado(perfil, 14), cor: corDaMadeira },
    aro(0.14, 0.27),
    aro(0.66, 0.27),
    ...Array.from({ length: 7 }, (_, tabua): Peca => {
      const angulo = (tabua / 7) * Math.PI * 2 + 0.2;
      const na = (raio: number, altura: number): Trio => [Math.sin(angulo) * raio, altura, Math.cos(angulo) * raio];
      return { forma: tubo([na(0.242, 0.03), na(0.298, 0.4), na(0.242, 0.77)], [0.0038], 3, 3), cor: mudarBrilho(corDaMadeira, -0.16), traco: 0 };
    }),
    { forma: cilindro(0.2, 0.2, 0.01, 14), cor: mudarBrilho(corDaMadeira, 0.08), posicao: [0, 0.8, 0], traco: 0 },
  ];
}

export function pianoDeArmario(): Peca[] {
  const corpo = '#7a3b2b';
  return [
    { forma: caixa(1.5, 1.24, 0.5, 0.03), cor: corpo, posicao: [0, 0.62, 0] },
    { forma: caixa(1.62, 0.055, 0.6, 0.015), cor: mudarBrilho(corpo, -0.08), posicao: [0, 1.265, 0.01] },
    { forma: caixa(1.5, 0.09, 0.34, 0.02), cor: mudarBrilho(corpo, -0.06), posicao: [0, 0.72, 0.36] },
    { forma: caixa(1.32, 0.03, 0.2, 0.006), cor: CREME, posicao: [0, 0.778, 0.4], traco: 0.6 },
    ...Array.from({ length: 15 }, (_, tecla): Peca | null => (tecla % 7 === 2 || tecla % 7 === 6 ? null : { forma: caixa(0.036, 0.03, 0.12, 0.005), cor: '#2a1d22', posicao: [-0.6 + tecla * 0.085, 0.795, 0.365], traco: 0 })).filter((tecla) => tecla !== null),
    ...[-0.62, 0.62].map((lado): Peca => ({ forma: caixa(0.09, 0.7, 0.09), cor: mudarBrilho(corpo, -0.06), posicao: [lado, 0.35, 0.45] })),
    { forma: caixa(1.24, 0.34, 0.02, 0.008), cor: mudarBrilho(corpo, 0.07), posicao: [0, 1.03, 0.255], traco: 0.7 },
    // Partitura na estante e uma vela de cada lado.
    { forma: caixa(0.36, 0.27, 0.012, 0.003), cor: '#fff6e3', posicao: [0, 1.0, 0.285], rotacao: [-0.12, 0, 0], traco: 0.7 },
    ...[0.075, 0.03, -0.015, -0.06].map((altura): Peca => ({ forma: caixa(0.28, 0.006, 0.004, 0.001), cor: '#6b4a4a', posicao: [0, 1.0 + altura, 0.294 - altura * 0.12], rotacao: [-0.12, 0, 0], traco: 0 })),
    ...[-0.5, 0.5].flatMap((lado) => moverPecas(vela(), [lado, 1.29, 0.12])),
    ...moverPecas(banquinho(), [0.05, 0, 0.98], 0.3, [1.2, 0.66, 1.2]),
  ];
}

export function vela(): Peca[] {
  return [
    { forma: cilindro(0.05, 0.055, 0.016, 8), cor: LATAO, posicao: [0, 0.008, 0], traco: 0.7 },
    { forma: cilindro(0.019, 0.021, 0.1, 7), cor: '#fff6e3', posicao: [0, 0.065, 0], traco: 0.7 },
    { forma: cone(0.0135, 0.05, 6), cor: '#ffc94d', posicao: [0, 0.148, 0], brilho: 1, traco: 0.4 },
  ];
}

/** Lampião de parede ou de mesa: vidro aceso entre duas peças de latão. */
export function lampiao(): Peca[] {
  return [
    { forma: cilindro(0.055, 0.075, 0.05, 9), cor: '#c68f38', posicao: [0, 0.025, 0] },
    { forma: torneado([[0.03, 0.05], [0.062, 0.1], [0.05, 0.17], [0.03, 0.23]], 9), cor: '#ffe39a', brilho: 1 },
    { forma: cone(0.02, 0.085, 6), cor: '#ff9a3c', posicao: [0, 0.112, 0.045], brilho: 1, traco: 0 },
    { forma: cilindro(0.034, 0.04, 0.028, 9), cor: '#c68f38', posicao: [0, 0.24, 0] },
  ];
}

export function arandela(): Peca[] {
  return [
    { forma: disco(0.075, 0.02, 10), cor: '#c68f38', posicao: [0, 0.02, 0.012] },
    { forma: tubo([[0, 0, 0.02], [0, -0.03, 0.1], [0, 0.04, 0.14]], [0.012], 5, 3), cor: '#a8752c' },
    ...moverPecas(lampiao(), [0, 0.04, 0.14]),
  ];
}

/** Roda de carroça pendurada, com um lampião em cada canto. */
export function lustreDeRoda(): Peca[] {
  const RAIO = 0.5;
  return [
    { forma: torneado([[RAIO - 0.03, -0.03], [RAIO + 0.03, -0.03], [RAIO + 0.03, 0.03], [RAIO - 0.03, 0.03], [RAIO - 0.03, -0.03]], 20), cor: MADEIRA.media },
    { forma: cilindro(0.09, 0.09, 0.11, 9), cor: MADEIRA.escura },
    ...[0, 1, 2, 3].map((raio): Peca => ({ forma: caixa(RAIO * 2, 0.036, 0.045, 0.006), cor: MADEIRA.clara, rotacao: [0, (raio * Math.PI) / 4, 0], traco: 0.9 })),
    ...[0, 1, 2].map((corrente): Peca => {
      const angulo = (corrente * Math.PI * 2) / 3 + 0.3;
      return { forma: tubo([[Math.cos(angulo) * RAIO, 0.03, Math.sin(angulo) * RAIO], [0, 0.72, 0]], [0.009], 3, 1), cor: '#3a2d30', traco: 0 };
    }),
    { forma: tubo([[0, 0.7, 0], [0, 1.1, 0]], [0.012], 4, 1), cor: '#3a2d30', traco: 0 },
    ...[0, 1, 2, 3].flatMap((canto) => {
      const angulo = (canto * Math.PI) / 2 + Math.PI / 8;
      return moverPecas(lampiao(), [Math.cos(angulo) * RAIO, 0.03, Math.sin(angulo) * RAIO], 0, 0.9);
    }),
  ];
}

// ---------------------------------------------------------------------------
// Enfeites
// ---------------------------------------------------------------------------

/** Cacto de braços, em vaso ou plantado no deserto. */
export function cacto(cor = '#3f8f57', comVaso = true): Peca[] {
  const base = comVaso ? 0.26 : 0;
  const espinho = (posicao: Trio): Peca => ({ forma: cone(0.0065, 0.03, 3), cor: '#f3e6b8', posicao, rotacao: [Math.PI / 2, 0, 0], traco: 0 });
  return [
    ...(comVaso ? [{ forma: torneado([[0, 0], [0.13, 0], [0.17, 0.24], [0.2, 0.24], [0.2, 0.3], [0, 0.3]], 10), cor: '#c65f3a' } satisfies Peca] : []),
    { forma: tubo([[0, base, 0], [0, base + 0.86, 0]], [0.1, 0.105, 0.088], 9, 2), cor },
    { forma: tubo([[0.06, base + 0.42, 0], [0.23, base + 0.45, 0], [0.245, base + 0.7, 0]], [0.052, 0.055, 0.05], 7, 4), cor },
    { forma: tubo([[-0.06, base + 0.3, 0], [-0.21, base + 0.34, 0], [-0.22, base + 0.56, 0]], [0.047, 0.05, 0.044], 7, 4), cor },
    ...([[0, 0.25], [0.045, 0.42], [-0.05, 0.56], [0.02, 0.7], [-0.03, 0.12]] as const).map(([lado, altura]) => espinho([lado, base + altura, 0.105])),
    { forma: esfera(0.035, 6), cor: '#ef6f8b', posicao: [0.03, base + 0.955, 0.02], escala: [1.2, 0.8, 1.2] },
  ];
}

/** Caveira de boi de chifre comprido, olhando para a sala. */
export function caveiraDeBoi(): Peca[] {
  const osso = '#f6ead0';
  return [
    { forma: esfera(0.17, 10), cor: osso, escala: [1.1, 0.95, 0.6], posicao: [0, 0.05, 0.06] },
    { forma: tubo([[0, 0.02, 0.1], [0, -0.2, 0.15], [0, -0.36, 0.15]], [0.12, 0.085, 0.068], 8, 3), cor: osso },
    ...[-1, 1].flatMap((lado): Peca[] => [
      { forma: esfera(0.048, 8), cor: '#3a2226', posicao: [lado * 0.105, -0.005, 0.15], escala: [1, 1.15, 0.5], traco: 0 },
      { forma: esfera(0.02, 6), cor: '#3a2226', posicao: [lado * 0.028, -0.36, 0.208], escala: [0.8, 1.3, 0.5], traco: 0 },
      { forma: tubo([[lado * 0.13, 0.13, 0.04], [lado * 0.4, 0.17, 0.05], [lado * 0.62, 0.11, 0.08], [lado * 0.76, 0.3, 0.1]], [0.05, 0.046, 0.032, 0.006], 7, 7), cor: '#e8cf9c' },
      { forma: tubo([[lado * 0.7, 0.2, 0.09], [lado * 0.76, 0.3, 0.1]], [0.026, 0.005], 6, 1), cor: '#6b4634', traco: 0 },
    ]),
  ];
}

export function rodaDeCarroca(): Peca[] {
  const RAIO = 0.55;
  return [
    { forma: torneado([[RAIO - 0.045, -0.035], [RAIO + 0.02, -0.035], [RAIO + 0.02, 0.035], [RAIO - 0.045, 0.035], [RAIO - 0.045, -0.035]], 20).rotateX(Math.PI / 2), cor: MADEIRA.media },
    { forma: cilindro(0.09, 0.09, 0.15, 9).rotateX(Math.PI / 2), cor: MADEIRA.escura },
    ...[0, 1, 2, 3].map((raio): Peca => ({ forma: caixa(RAIO * 2 - 0.05, 0.05, 0.035, 0.006), cor: MADEIRA.clara, rotacao: [0, 0, (raio * Math.PI) / 4], traco: 0.9 })),
  ];
}

export function ferradura(cor = LATAO): Peca[] {
  const meiaVolta = Array.from({ length: 11 }, (_, passo): Trio => {
    const angulo = -0.62 + (passo / 10) * (Math.PI + 1.24);
    return [Math.cos(angulo) * 0.1, Math.sin(angulo) * 0.11, 0];
  });
  return [{ forma: tubo(meiaVolta, [0.02, 0.026, 0.02], 5, 12), cor }];
}

/** Escarradeira de latão, que nenhum saloon dispensa. */
export function escarradeira(): Peca[] {
  return [{ forma: torneado([[0, 0], [0.1, 0], [0.15, 0.07], [0.12, 0.14], [0.06, 0.17], [0.13, 0.22], [0.12, 0.225], [0.05, 0.175], [0, 0.17]], 12), cor: '#d79f2a' }];
}

export function sacoDeFarinha(): Peca[] {
  return [
    { forma: esfera(0.2, 9), cor: '#e3cfa2', posicao: [0, 0.19, 0], escala: [1, 1.05, 0.8] },
    { forma: tubo([[0, 0.36, 0], [0.01, 0.47, 0]], [0.055, 0.085], 7, 1), cor: '#e3cfa2' },
    { forma: torneado([[0.055, 0.365], [0.07, 0.375], [0.055, 0.39]], 8), cor: '#a8643b', traco: 0.6 },
    { forma: recorte(estrela(5, 0.06, 0.027), 0.004), cor: '#a8303a', posicao: [0, 0.21, 0.161], traco: 0 },
  ];
}

/** O Coiote Manco: dorme do lado do balcão, com a pata enfaixada. */
export function coioteDormindo(): Peca[] {
  const pelo = '#c08a55';
  const peloClaro = '#efd2a0';
  const escuro = '#3a2226';
  return [
    { forma: esfera(0.19, 11), cor: pelo, posicao: [-0.02, 0.15, 0], escala: [1.65, 0.82, 1] },
    { forma: esfera(0.13, 9), cor: peloClaro, posicao: [0.08, 0.1, 0.1], escala: [1.5, 0.7, 0.8], traco: 0 },
    // Patas da frente; a da direita leva a faixa.
    { forma: tubo([[0.2, 0.1, 0.12], [0.36, 0.045, 0.2], [0.47, 0.04, 0.22]], [0.045, 0.036, 0.034], 6, 3), cor: pelo },
    { forma: tubo([[0.2, 0.09, 0.02], [0.38, 0.045, 0.1], [0.5, 0.04, 0.1]], [0.045, 0.036, 0.034], 6, 3), cor: pelo },
    { forma: tubo([[0.38, 0.046, 0.202], [0.455, 0.042, 0.216]], [0.043], 7, 1), cor: '#fffaf0', traco: 0.8 },
    { forma: tubo([[-0.26, 0.1, 0.06], [-0.2, 0.04, 0.19], [-0.08, 0.035, 0.22]], [0.06, 0.042, 0.034], 6, 3), cor: pelo },
    // Rabo enrolado, de ponta escura.
    { forma: tubo([[-0.31, 0.12, -0.04], [-0.44, 0.07, 0.04], [-0.44, 0.055, 0.2], [-0.32, 0.055, 0.29]], [0.036, 0.055, 0.058, 0.03], 7, 7), cor: pelo },
    { forma: tubo([[-0.38, 0.055, 0.262], [-0.28, 0.055, 0.31]], [0.047, 0.008], 6, 1), cor: escuro },
    // Cabeça deitada, com o focinho sobre as patas.
    { forma: esfera(0.115, 10), cor: pelo, posicao: [0.32, 0.17, 0.09], escala: [1.05, 0.92, 1] },
    { forma: tubo([[0.38, 0.15, 0.115], [0.52, 0.115, 0.15]], [0.062, 0.036], 7, 1), cor: peloClaro },
    { forma: esfera(0.024, 7), cor: escuro, posicao: [0.558, 0.128, 0.162] },
    ...[-1, 1].flatMap((lado): Peca[] => {
      const [x, z] = [0.3 + lado * 0.028, 0.09 + lado * -0.075];
      return [
        { forma: folha(3, 3, false, 0.012, (coluna, linha) => [x + (coluna - 0.5) * 0.085 * (1 - linha), 0.245 + linha * (lado > 0 ? 0.13 : 0.1), z + 0.03 * Math.sin(coluna * Math.PI) * (1 - linha) - linha * 0.02]), cor: pelo },
        { forma: tubo([[0.4 + lado * 0.012, 0.2, 0.115 + lado * -0.055], [0.425 + lado * 0.012, 0.187, 0.122 + lado * -0.058], [0.45 + lado * 0.012, 0.19, 0.13 + lado * -0.055]], [0.0062], 3, 3), cor: escuro, traco: 0 },
      ];
    }),
    // Coleira com o número da casa.
    { forma: torneado([[0.1, -0.014], [0.112, -0.012], [0.112, 0.012], [0.1, 0.014]], 12), cor: VERMELHO, posicao: [0.225, 0.155, 0.06], rotacao: [0, 0.4, 1.25], traco: 0.7 },
  ];
}

export function relogioDeParede(): Peca[] {
  return [
    { forma: caixa(0.34, 0.62, 0.12, 0.03), cor: '#7a3b2b', posicao: [0, 0, 0.06] },
    { forma: recorte(poligono([[-0.22, 0], [0.22, 0], [0, 0.17]]), 0.13), cor: '#6b3224', posicao: [0, 0.31, 0.065] },
    { forma: disco(0.13, 0.02, 14), cor: '#fff6e3', posicao: [0, 0.13, 0.125], traco: 0.8 },
    ...[0, 1, 2, 3].map((hora): Peca => ({ forma: disco(0.01, 0.006, 4), cor: '#3a2226', posicao: [Math.sin((hora * Math.PI) / 2) * 0.082, 0.13 + Math.cos((hora * Math.PI) / 2) * 0.082, 0.137], traco: 0 })),
    { forma: caixa(0.012, 0.075, 0.006, 0.002), cor: '#3a2226', posicao: [0, 0.165, 0.139], traco: 0 },
    { forma: caixa(0.055, 0.012, 0.006, 0.002), cor: '#3a2226', posicao: [0.025, 0.13, 0.139], traco: 0 },
    { forma: grade(8, 1, true, (volta, raio) => [Math.cos(volta * Math.PI * 2) * 0.042 * raio, -0.17 + Math.sin(volta * Math.PI * 2) * 0.042 * raio, 0.128]), cor: LATAO, traco: 0 },
    { forma: caixa(0.01, 0.13, 0.006, 0.002), cor: LATAO, posicao: [0, -0.08, 0.126], traco: 0 },
  ];
}
