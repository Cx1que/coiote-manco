import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, type Texture } from 'three';
import { caixa, disco, folha, grade, tubo, type Trio } from '../desenho/formas';
import { criarSorteioFixo, juntarPecas, lerCor, moverPecas, mudarBrilho, type Peca } from '../desenho/pecas';
import { ambiente, criarTinta } from '../desenho/tinta';
import { POSICAO_DO_LUSTRE } from '../disposicao';
import * as objetos from './objetos';
import { LATAO, MADEIRA, silhueta } from './objetos';
import { montarPlacas, type Placa } from './placas';

/** O salão, em metros. A mesa de jogo fica na origem, o balcão atrás do dealer e a rua à esquerda dele. */
const METADE_DA_LARGURA = 4.4;
const FUNDO = -3.9;
const FRENTE = 4.7;
const PROFUNDIDADE = FRENTE - FUNDO;
const MEIO_EM_Z = (FRENTE + FUNDO) / 2;
const ALTURA_DO_TETO = 3.3;
const ALTURA_DO_LAMBRI = 1;

const PAREDE = ['#2f827c', '#388c85'] as const;
const LAMBRI = ['#a5623a', '#b06c41', '#99582f'] as const;
const TABUAS = ['#bd7f49', '#c78853', '#b1743f'] as const;
const CORTINA = '#b5362e';

export interface Saloon {
  grupo: Group;
  atualizar: (segundos: number) => void;
}

/** O saloon inteiro: uma malha para tudo o que é parado e mais uma para cada coisa que se mexe ou brilha. */
export function montarSaloon(imagemDasPlacas: Texture): Saloon {
  const tinta = criarTinta({ noFundo: true });
  const parado = new Mesh(juntarPecas([...cascaDoSalao(), ...paredeDoBar(), ...paredeDaRua(), ...paredeDaLareira(), ...paredeDoPiano(), ...meioDoSalao()]), tinta);
  const placas = new Mesh(montarPlacas(PLACAS), criarTinta({ noFundo: true, imagem: imagemDasPlacas }));
  const fogueira = new Mesh(juntarPecas(labaredas()), tinta);
  fogueira.position.set(...LUGAR_DO_FOGO);
  fogueira.rotation.y = Math.PI;
  const coiote = new Mesh(juntarPecas(objetos.coioteDormindo()), tinta);
  coiote.position.set(...LUGAR_DO_COIOTE);
  coiote.rotation.y = 0.5;
  const clarao = criarClaroes();
  const grupo = new Group().add(parado, placas, fogueira, coiote, clarao);
  for (const malha of [parado, placas]) malha.matrixAutoUpdate = false;
  return {
    grupo,
    atualizar: (segundos) => {
      const chama = 1 + 0.04 * Math.sin(segundos * 7.1) * Math.sin(segundos * 2.3 + 1) + 0.025 * Math.sin(segundos * 13.7);
      ambiente.chama.value = chama;
      fogueira.scale.set(1, 1 + 0.12 * Math.sin(segundos * 9.1) + 0.06 * Math.sin(segundos * 15.3), 1);
      // O coiote respira fundo e devagar.
      const folego = Math.sin(segundos * 1.7);
      coiote.scale.set(1, 1 + 0.028 * folego, 1 + 0.018 * folego);
      clarao.material.opacity = 0.82 + (chama - 1) * 3;
    },
  };
}

// ---------------------------------------------------------------------------
// Chão, paredes e teto
// ---------------------------------------------------------------------------

/** Cada parede é desenhada de frente, com x para a direita e z para dentro da sala, e depois vai para o lugar. */
const noBar = (pecas: readonly Peca[]) => moverPecas(pecas, [0, 0, FUNDO]);
const naRua = (pecas: readonly Peca[]) => moverPecas(pecas, [-METADE_DA_LARGURA, 0, MEIO_EM_Z], Math.PI / 2);
const noPiano = (pecas: readonly Peca[]) => moverPecas(pecas, [METADE_DA_LARGURA, 0, MEIO_EM_Z], -Math.PI / 2);
const naLareira = (pecas: readonly Peca[]) => moverPecas(pecas, [0, 0, FRENTE], Math.PI);

type Vao = readonly [esquerda: number, direita: number, base: number, topo: number];
const PORTA: Vao = [-0.78, 0.78, 0, 2.3];
const JANELAS: readonly Vao[] = [[-3, -1.6, 1.06, 2.35], [1.6, 3, 1.06, 2.35]];

const chapa = (esquerda: number, direita: number, base: number, topo: number, cor: string, z = 0): Peca => ({
  forma: new PlaneGeometry(direita - esquerda, topo - base), cor, posicao: [(esquerda + direita) / 2, (base + topo) / 2, z], traco: 0,
});

/** Tábuas embaixo e papel listrado em cima, sem cobrir portas e janelas. */
function parede(largura: number, vaos: readonly Vao[] = []): Peca[] {
  const pecas: Peca[] = [];
  const cobrir = (esquerda: number, direita: number, base: number, topo: number, cor: string) => {
    // Corta a tira em volta de cada vão que ela encontra.
    const vao = vaos.find(([deLado, ateLado, deBaixo, ateEmCima]) => deLado < direita - 0.001 && ateLado > esquerda + 0.001 && deBaixo < topo - 0.001 && ateEmCima > base + 0.001);
    if (!vao) return void pecas.push(chapa(esquerda, direita, base, topo, cor));
    const [deLado, ateLado, deBaixo, ateEmCima] = vao;
    if (deLado > esquerda) cobrir(esquerda, deLado, base, topo, cor);
    if (ateLado < direita) cobrir(ateLado, direita, base, topo, cor);
    const [meioEsquerdo, meioDireito] = [Math.max(esquerda, deLado), Math.min(direita, ateLado)];
    if (deBaixo > base) cobrir(meioEsquerdo, meioDireito, base, deBaixo, cor);
    if (ateEmCima < topo) cobrir(meioEsquerdo, meioDireito, ateEmCima, topo, cor);
  };
  const listras = Math.round(largura / 0.34);
  for (let listra = 0; listra < listras; listra++) {
    const esquerda = -largura / 2 + (listra * largura) / listras;
    cobrir(esquerda, esquerda + largura / listras, ALTURA_DO_LAMBRI, ALTURA_DO_TETO, PAREDE[listra % 2]!);
  }
  const tabuas = Math.round(largura / 0.27);
  cobrir(-largura / 2, largura / 2, 0, ALTURA_DO_LAMBRI, '#5e3524');
  const FRESTA = 0.009;
  for (let tabua = 0; tabua < tabuas; tabua++) {
    const esquerda = -largura / 2 + (tabua * largura) / tabuas;
    const antes = pecas.length;
    cobrir(esquerda + FRESTA, esquerda + largura / tabuas - FRESTA, 0.12, ALTURA_DO_LAMBRI - 0.04, LAMBRI[(tabua * 7) % 3]!);
    for (const peca of pecas.slice(antes)) peca.posicao = [peca.posicao![0], peca.posicao![1], 0.012];
  }
  return [...pecas, ...frisos(largura, vaos)];
}

/** Rodapé e o friso que separa as tábuas do papel, interrompidos na porta. */
function frisos(largura: number, vaos: readonly Vao[]): Peca[] {
  const porta = vaos.find(([, , base]) => base === 0);
  const trechos: readonly (readonly [number, number])[] = porta ? [[-largura / 2, porta[0]], [porta[1], largura / 2]] : [[-largura / 2, largura / 2]];
  return trechos.flatMap(([esquerda, direita]): Peca[] => [
    { forma: caixa(direita - esquerda, 0.07, 0.06, 0.015), cor: MADEIRA.escura, posicao: [(esquerda + direita) / 2, ALTURA_DO_LAMBRI, 0.03] },
    { forma: caixa(direita - esquerda, 0.12, 0.04, 0.012), cor: MADEIRA.escura, posicao: [(esquerda + direita) / 2, 0.06, 0.02], traco: 0.8 },
  ]);
}

function cascaDoSalao(): Peca[] {
  return [
    ...assoalho(),
    ...tapete(),
    { forma: new PlaneGeometry(METADE_DA_LARGURA * 2, PROFUNDIDADE), cor: '#7a4a35', posicao: [0, ALTURA_DO_TETO, MEIO_EM_Z], rotacao: [Math.PI / 2, 0, 0], traco: 0 },
    ...[-2.6, -0.9, 0.8, 2.5].map((z): Peca => ({ forma: caixa(METADE_DA_LARGURA * 2, 0.2, 0.2, 0.02), cor: '#5e3526', posicao: [0, ALTURA_DO_TETO - 0.1, z] })),
    ...noBar(parede(METADE_DA_LARGURA * 2)),
    ...naRua(parede(PROFUNDIDADE, [PORTA, ...JANELAS])),
    ...noPiano(parede(PROFUNDIDADE)),
    ...naLareira(parede(METADE_DA_LARGURA * 2)),
    ...moverPecas(objetos.lustreDeRoda(), [POSICAO_DO_LUSTRE[0], POSICAO_DO_LUSTRE[1], POSICAO_DO_LUSTRE[2]]),
  ];
}

/** Tábuas largas de três tons, com as emendas desencontradas; a fresta é o chão escuro de baixo. */
function assoalho(): Peca[] {
  const sortear = criarSorteioFixo(21);
  const deitada = (esquerda: number, direita: number, comeco: number, fim: number, cor: string, altura: number): Peca => ({
    forma: new PlaneGeometry(direita - esquerda, fim - comeco), cor, posicao: [(esquerda + direita) / 2, altura, (comeco + fim) / 2], rotacao: [-Math.PI / 2, 0, 0], traco: 0,
  });
  const pecas = [deitada(-METADE_DA_LARGURA, METADE_DA_LARGURA, FUNDO, FRENTE, '#6b4029', -0.004)];
  const fileiras = 21;
  const largura = PROFUNDIDADE / fileiras;
  for (let fileira = 0; fileira < fileiras; fileira++) {
    let esquerda = -METADE_DA_LARGURA - 2 * sortear();
    while (esquerda < METADE_DA_LARGURA) {
      const direita = esquerda + 2 + sortear() * 1.4;
      pecas.push(deitada(Math.max(esquerda, -METADE_DA_LARGURA) + 0.007, Math.min(direita, METADE_DA_LARGURA) - 0.007, FUNDO + fileira * largura + 0.008, FUNDO + (fileira + 1) * largura - 0.008, TABUAS[Math.floor(sortear() * 3)]!, 0));
      esquerda = direita;
    }
  }
  return pecas;
}

/** Tapete redondo debaixo da mesa. O miolo já fica na sombra dela. */
function tapete(): Peca[] {
  const aro = (deDentro: number, deFora: number, cor: string, altura: number, brilho = 0): Peca => ({
    forma: grade(32, 1, true, (volta, linha) => {
      const raio = deDentro + (deFora - deDentro) * linha;
      return [Math.cos(volta * Math.PI * 2) * raio, altura, Math.sin(volta * Math.PI * 2) * raio];
    }, [0, -1, 0]),
    cor,
    brilho,
    traco: 0,
  });
  return [
    aro(0.02, 1.02, '#a5302b', 0.012, -1),
    aro(1.02, 1.5, '#b5362e', 0.012),
    aro(1.5, 1.6, '#f3dcae', 0.012),
    aro(1.6, 1.82, '#2b4a6b', 0.012),
    aro(1.82, 1.9, '#f3dcae', 0.012),
    aro(1.9, 1.925, '#2a1614', 0.011, 1),
    ...Array.from({ length: 24 }, (_, losango): Peca => {
      const volta = (losango / 24) * Math.PI * 2;
      return { forma: new PlaneGeometry(0.1, 0.1).rotateZ(Math.PI / 4).rotateX(-Math.PI / 2), cor: '#f0b43c', posicao: [Math.cos(volta) * 1.71, 0.014, Math.sin(volta) * 1.71], rotacao: [0, -volta, 0], traco: 0 };
    }),
  ];
}

// ---------------------------------------------------------------------------
// O bar, atrás do dealer
// ---------------------------------------------------------------------------

const LARGURA_DO_BALCAO = 5;
const ALTURA_DO_BALCAO = 1.08;

function paredeDoBar(): Peca[] {
  const frenteDoBalcao = 1.42;
  const paineis = 8;
  const larguraDoPainel = LARGURA_DO_BALCAO / paineis;
  const balcao: Peca[] = [
    { forma: caixa(LARGURA_DO_BALCAO, ALTURA_DO_BALCAO, 0.56, 0.02), cor: '#8f4d2b', posicao: [0, ALTURA_DO_BALCAO / 2, frenteDoBalcao - 0.3] },
    { forma: caixa(LARGURA_DO_BALCAO + 0.18, 0.075, 0.8, 0.025), cor: '#6e3626', posicao: [0, ALTURA_DO_BALCAO + 0.03, frenteDoBalcao - 0.27] },
    // Um risco claro corre pelo tampo encerado.
    { forma: new PlaneGeometry(LARGURA_DO_BALCAO, 0.03), cor: '#c98a62', posicao: [0, ALTURA_DO_BALCAO + 0.069, frenteDoBalcao + 0.02], rotacao: [-Math.PI / 2, 0, 0], traco: 0 },
    ...Array.from({ length: paineis }, (_, painel): Peca[] => {
      const meio = -LARGURA_DO_BALCAO / 2 + (painel + 0.5) * larguraDoPainel;
      return [
        { forma: caixa(larguraDoPainel - 0.1, 0.68, 0.03, 0.012), cor: '#b9693a', posicao: [meio, 0.58, frenteDoBalcao - 0.012], traco: 0.8 },
        { forma: caixa(larguraDoPainel - 0.26, 0.5, 0.03, 0.012), cor: '#cb7b46', posicao: [meio, 0.58, frenteDoBalcao + 0.008], traco: 0.6 },
      ];
    }).flat(),
    { forma: tubo([[-LARGURA_DO_BALCAO / 2, 0.2, frenteDoBalcao + 0.14], [LARGURA_DO_BALCAO / 2, 0.2, frenteDoBalcao + 0.14]], [0.024], 6, 1), cor: LATAO },
    ...[-2.1, -0.7, 0.7, 2.1].map((x): Peca => ({ forma: tubo([[x, 0.2, frenteDoBalcao], [x, 0.2, frenteDoBalcao + 0.13]], [0.014], 4, 1), cor: '#c68f38', traco: 0.7 })),
    ...[-2.05, -1.2, 1.2, 2.05].flatMap((x, indice) => moverPecas(objetos.banquinho(), [x, 0, frenteDoBalcao + 0.55], indice * 0.7)),
    ...moverPecas(objetos.caixaRegistradora(), [1.55, ALTURA_DO_BALCAO + 0.07, frenteDoBalcao - 0.35], -0.12),
    ...moverPecas(objetos.torneiraDeCerveja(), [-1.45, ALTURA_DO_BALCAO + 0.07, frenteDoBalcao - 0.3]),
    ...moverPecas(objetos.caneca(), [-1.1, ALTURA_DO_BALCAO + 0.07, frenteDoBalcao - 0.14], 0.6),
    ...moverPecas(objetos.caneca(), [-1.92, ALTURA_DO_BALCAO + 0.07, frenteDoBalcao - 0.12], 2.4),
    ...moverPecas(objetos.garrafa('#3c7a56'), [2.18, ALTURA_DO_BALCAO + 0.07, frenteDoBalcao - 0.2]),
    ...moverPecas(objetos.lampiao(), [-2.3, ALTURA_DO_BALCAO + 0.07, frenteDoBalcao - 0.3], 0, 1.25),
    ...moverPecas(objetos.lampiao(), [0.95, ALTURA_DO_BALCAO + 0.07, frenteDoBalcao - 0.38], 0, 1.25),
  ];
  return noBar([...balcao, ...estante(), ...moverPecas(objetos.barrilDePe(), [3.35, 0, 0.5]), ...moverPecas(objetos.barrilDePe('#a8643b'), [3.95, 0, 0.75], 0.8), ...moverPecas(objetos.sacoDeFarinha(), [3.45, 0, 1.22], -0.3), ...moverPecas(objetos.cacto(), [-3.7, 0, 0.6], 0.3, 1.15)]);
}

const CORES_DOS_VIDROS = ['#8a4a22', '#3c7a56', '#c65f3a', '#2f6aa3', '#d79f2a', '#7b4a8f', '#5a3322'];
const CORES_DOS_ROTULOS = ['#fbeed2', '#f0b43c', '#fff6e3', '#e0573f'];

/** Prateleiras dos dois lados e, no meio, o vão da placa com o nome da casa. */
function estante(): Peca[] {
  const sortear = criarSorteioFixo(12);
  const montante = (x: number): Peca => ({ forma: caixa(0.13, 2.02, 0.3, 0.02), cor: '#7a3f28', posicao: [x, 1.98, 0.16] });
  const pecas: Peca[] = [
    { forma: caixa(5.2, 0.16, 0.36, 0.03), cor: '#6b3224', posicao: [0, 3.03, 0.18] },
    ...[-2.52, -1.18, 1.18, 2.52].map(montante),
    { ...chapa(-2.46, 2.46, 1, 2.96, '#54281f', 0.02) },
  ];
  for (const lado of [-1, 1]) {
    for (const altura of [1.28, 1.76, 2.24]) {
      const [de, ate] = lado < 0 ? [-2.44, -1.26] : [1.26, 2.44];
      pecas.push({ forma: caixa(ate - de, 0.045, 0.26, 0.01), cor: '#a8643b', posicao: [(de + ate) / 2, altura, 0.15], traco: 0.8 });
      for (let x = de + 0.085; x < ate - 0.06; x += 0.135 + sortear() * 0.035) {
        const modelo = objetos.garrafaDePrateleira(Math.floor(sortear() * 4), CORES_DOS_VIDROS[Math.floor(sortear() * CORES_DOS_VIDROS.length)]!, CORES_DOS_ROTULOS[Math.floor(sortear() * CORES_DOS_ROTULOS.length)]!);
        pecas.push(...moverPecas(modelo, [x, altura + 0.024, 0.2 + sortear() * 0.02], 0, 1.08));
      }
    }
  }
  // Copos enfileirados embaixo da placa.
  for (let copo = 0; copo < 9; copo++) pecas.push(...moverPecas(silhueta([[-0.034, 0], [0.034, 0], [0.043, 0.1], [-0.043, 0.1]], copo % 3 === 1 ? '#f0b056' : '#cfe6e4'), [-0.96 + copo * 0.24, 1.31, 0.2]));
  pecas.push({ forma: caixa(2.24, 0.045, 0.26, 0.01), cor: '#a8643b', posicao: [0, 1.28, 0.15], traco: 0.8 });
  return pecas;
}

// ---------------------------------------------------------------------------
// A rua: porta de vaivém, janelas e o fim de tarde no deserto
// ---------------------------------------------------------------------------

function paredeDaRua(): Peca[] {
  const batente = ([esquerda, direita, base, topo]: Vao): Peca[] => [
    ...[esquerda, direita].map((x): Peca => ({ forma: caixa(0.13, topo - base + 0.1, 0.2, 0.02), cor: MADEIRA.escura, posicao: [x, (base + topo) / 2, 0.02] })),
    { forma: caixa(direita - esquerda + 0.3, 0.15, 0.22, 0.02), cor: MADEIRA.escura, posicao: [(esquerda + direita) / 2, topo + 0.05, 0.02] },
  ];
  const cortina = (x: number, lado: number, topo: number, base: number): Peca => ({
    forma: folha(8, 3, false, 0.012, (coluna, linha) => {
      // Presa no meio, a cortina afina e abre de novo embaixo.
      const cintura = 1 - 0.5 * Math.sin(Math.min(1, linha * 1.5) * Math.PI) ** 2;
      return [x + lado * (coluna * 0.42 * cintura), topo + (base - topo) * linha, 0.12 + 0.03 * Math.sin(coluna * Math.PI * 4)];
    }, { miolo: [x, 1.6, -1] }),
    cor: CORTINA,
  });
  return naRua([
    ...batente(PORTA),
    ...JANELAS.flatMap((janela) => {
      const [esquerda, direita, base, topo] = janela;
      const meio = (esquerda + direita) / 2;
      return [
        ...batente(janela),
        { forma: caixa(direita - esquerda + 0.34, 0.08, 0.26, 0.02), cor: MADEIRA.media, posicao: [meio, base - 0.02, 0.06] } satisfies Peca,
        { forma: caixa(0.05, topo - base, 0.05, 0.01), cor: MADEIRA.media, posicao: [meio, (base + topo) / 2, 0], traco: 0.8 } satisfies Peca,
        { forma: caixa(direita - esquerda, 0.05, 0.05, 0.01), cor: MADEIRA.media, posicao: [meio, base + (topo - base) * 0.6, 0], traco: 0.8 } satisfies Peca,
        cortina(esquerda - 0.06, 1, topo + 0.06, base - 0.18),
        cortina(direita + 0.06, -1, topo + 0.06, base - 0.18),
        { forma: tubo([[esquerda - 0.2, topo + 0.09, 0.13], [direita + 0.2, topo + 0.09, 0.13]], [0.02], 5, 1), cor: LATAO, traco: 0.8 } satisfies Peca,
      ];
    }),
    ...folhaDeVaivem(-1),
    ...folhaDeVaivem(1),
    ...moverPecas(objetos.ferradura(), [0, 2.62, 0.05], [0, 0, 0], 1.25),
    ...moverPecas(objetos.arandela(), [-1.2, 1.72, 0.02]),
    ...moverPecas(objetos.arandela(), [1.2, 1.72, 0.02]),
    ...moverPecas(objetos.escarradeira(), [1.15, 0, 0.35]),
    ...moverPecas(objetos.rodaDeCarroca(), [-3.62, 0.56, 0.22], [-0.2, 0, 0.35]),
    ...paisagem(),
  ]);
}

/** Meia porta de saloon, com venezianas e um pouco entreaberta. */
function folhaDeVaivem(lado: -1 | 1): Peca[] {
  const [LARGURA, BASE, ALTURA] = [0.68, 0.62, 1.05];
  const madeira = '#c87b3f';
  const emVolta: Peca[] = [
    { forma: caixa(0.08, ALTURA, 0.05, 0.012), cor: madeira, posicao: [0.04, BASE + ALTURA / 2, 0] },
    { forma: caixa(0.08, ALTURA - 0.12, 0.05, 0.012), cor: madeira, posicao: [LARGURA - 0.04, BASE + (ALTURA - 0.12) / 2, 0] },
    { forma: caixa(LARGURA, 0.09, 0.05, 0.012), cor: madeira, posicao: [LARGURA / 2, BASE + 0.045, 0] },
    { forma: caixa(LARGURA, 0.08, 0.05, 0.012), cor: madeira, posicao: [LARGURA / 2, BASE + 0.5, 0] },
    { forma: tubo([[0.03, BASE + ALTURA, 0], [LARGURA * 0.45, BASE + ALTURA - 0.02, 0], [LARGURA * 0.8, BASE + ALTURA - 0.15, 0], [LARGURA - 0.02, BASE + ALTURA - 0.14, 0]], [0.042], 5, 6), cor: madeira },
  ];
  const venezianas = [0.15, 0.24, 0.33, 0.42, 0.59, 0.68, 0.77, 0.86].map((altura): Peca => ({ forma: caixa(LARGURA - 0.12, 0.062, 0.022, 0.006), cor: mudarBrilho(madeira, 0.07), posicao: [LARGURA / 2, BASE + altura, 0], rotacao: [0.5, 0, 0], traco: 0.6 }));
  // A dobradiça fica no batente; a da direita é o espelho da outra.
  return moverPecas([...emVolta, ...venezianas], [lado * PORTA[1] - lado * 0.06, 0, 0.02], [0, lado * -0.42 + (lado > 0 ? Math.PI : 0), 0]);
}

/** Deserto em camadas chapadas, cada uma mais longe e mais clara que a outra. */
function paisagem(): Peca[] {
  const longe = (pecas: readonly Peca[], x: number, y: number, z: number, tamanho = 1) => moverPecas(pecas, [x, y, z], 0, tamanho);
  const FAIXAS_DO_CEU = ['#ffd98a', '#ffbf6b', '#fb9a5b', '#ee745f', '#c9587a', '#8a4a8c', '#54407e'];
  const ceu = FAIXAS_DO_CEU.map((cor, faixa): Peca => {
    const [base, topo] = [faixa === 0 ? -1.5 : 0.35 + faixa * 0.95, faixa === FAIXAS_DO_CEU.length - 1 ? 13 : 0.35 + (faixa + 1) * 0.95];
    // A beirada de cada faixa ondula um pouco, como pincelada larga.
    return { forma: grade(12, 1, false, (coluna, linha) => [(coluna - 0.5) * 34, linha === 0 ? base - 0.12 : topo + 0.16 * Math.sin(coluna * 17 + faixa * 1.9), -11 - faixa * 0.02], [0, 0, -40]), cor, brilho: 1, traco: 0 };
  });
  const circulo = (raio: number, cor: string): Peca => ({ forma: disco(raio, 0.01, 26), cor, brilho: 1, traco: 0 });
  const mesa = (largura: number, altura: number): [number, number][] => [[-largura * 0.62, 0], [-largura * 0.47, altura * 0.55], [-largura * 0.42, altura * 0.62], [-largura * 0.38, altura], [largura * 0.36, altura * 0.98], [largura * 0.41, altura * 0.6], [largura * 0.5, altura * 0.5], [largura * 0.66, 0]];
  const cactoDeLonge: [number, number][] = [[-0.07, 0], [-0.07, 0.42], [-0.26, 0.42], [-0.26, 0.75], [-0.17, 0.75], [-0.17, 0.53], [-0.07, 0.53], [-0.07, 1.15], [0, 1.22], [0.07, 1.15], [0.07, 0.68], [0.18, 0.68], [0.18, 0.95], [0.27, 0.95], [0.27, 0.56], [0.07, 0.56], [0.07, 0]];
  const nuvem: [number, number][] = [[-0.9, 0], [-0.62, 0.12], [-0.3, 0.13], [-0.1, 0.27], [0.25, 0.25], [0.42, 0.12], [0.75, 0.1], [0.95, 0]];
  return [
    ...ceu,
    ...longe([circulo(1.5, '#ffe9ad'), { ...circulo(1.18, '#fffbe3'), posicao: [0, 0, 0.02] }], 0.9, 1.7, -10.7),
    ...longe(silhueta(nuvem, '#ffd0a0', { traco: 0, brilho: 1 }), -2.9, 3.5, -10.6, 1.5),
    ...longe(silhueta(nuvem, '#f7a58c', { traco: 0, brilho: 1 }), 3.6, 4.3, -10.6, 1.8),
    ...longe(silhueta(mesa(4.6, 2.1), '#c9687a', { traco: 0, brilho: 1 }), -4.6, 0, -10.2),
    ...longe(silhueta(mesa(3.6, 1.5), '#c9687a', { traco: 0, brilho: 1 }), 5.6, 0, -10.2),
    ...longe(silhueta(mesa(3.4, 1.65), '#96477a', { traco: 0, brilho: 1 }), -1.7, 0, -9.4),
    ...longe(silhueta(mesa(5, 1.2), '#96477a', { traco: 0, brilho: 1 }), 3.7, 0, -9.4),
    { forma: grade(16, 1, false, (coluna, linha) => [(coluna - 0.5) * 30, linha === 0 ? -1 : 0.42 + 0.13 * Math.sin(coluna * 14), -8.6], [0, 0, -30]), cor: '#e08a4c', brilho: 1, traco: 0 },
    { forma: grade(16, 1, false, (coluna, linha) => [(coluna - 0.5) * 30, linha === 0 ? -1 : 0.16 + 0.1 * Math.sin(coluna * 19 + 2), -6.4], [0, 0, -30]), cor: '#c46a3c', brilho: 1, traco: 0 },
    ...longe(silhueta(cactoDeLonge, '#5a3a5e', { traco: 0, brilho: 1 }), 1.9, 0.3, -7.6, 1.25),
    ...longe(silhueta(cactoDeLonge, '#4a2f4e', { traco: 0, brilho: 1 }), -2.3, 0.05, -5.6, 1.5),
    ...longe(silhueta(cactoDeLonge, '#5a3a5e', { traco: 0, brilho: 1 }), -0.5, 0.36, -8.2, 0.8),
    ...longe(silhueta(cactoDeLonge, '#4a2f4e', { traco: 0, brilho: 1 }), 3.9, 0.05, -5.8, 1.2),
    // Varanda do saloon: tábuas, corrimão e dois postes.
    { forma: new PlaneGeometry(PROFUNDIDADE, 2.2), cor: '#8a5232', posicao: [0, -0.02, -1.15], rotacao: [-Math.PI / 2, 0, 0], brilho: 0.6, traco: 0 },
    ...[-2.1, 2.1].map((x): Peca => ({ forma: caixa(0.14, 3.2, 0.14, 0.02), cor: '#6b3c28', posicao: [x, 1.6, -1.95], brilho: 0.5 })),
    ...[-1, 1].map((lado): Peca => ({ forma: caixa(2.6, 0.09, 0.09, 0.015), cor: '#7a4630', posicao: [lado * 2.6, 0.86, -1.95], brilho: 0.5 })),
  ];
}

// ---------------------------------------------------------------------------
// A lareira, de frente para o dealer
// ---------------------------------------------------------------------------

const LUGAR_DO_FOGO: Trio = [0, 0.13, FRENTE - 0.56];

function paredeDaLareira(): Peca[] {
  const sortear = criarSorteioFixo(5);
  const PEDRAS = ['#9a8f98', '#b0a3a6', '#857a88', '#a59a90'];
  const pedras: Peca[] = [];
  for (let fileira = 0; fileira < 11; fileira++) {
    const base = 0.04 + fileira * 0.295;
    let x = -0.94 - (fileira % 2) * 0.12;
    while (x < 0.9) {
      const largura = 0.27 + sortear() * 0.2;
      const naBoca = base < 0.86 && x + largura > -0.56 && x < 0.56;
      const [esquerda, direita] = [Math.max(x, -0.96), Math.min(x + largura, 0.96)];
      if (!naBoca && direita - esquerda > 0.1) pedras.push({ forma: caixa(direita - esquerda - 0.025, 0.265, 0.07, 0.035), cor: PEDRAS[Math.floor(sortear() * PEDRAS.length)]!, posicao: [(esquerda + direita) / 2, base + 0.14, 0.52], traco: 0.7 });
      x += largura;
    }
  }
  return naLareira([
    { forma: caixa(1.96, ALTURA_DO_TETO, 0.5, 0.02), cor: '#5f5560', posicao: [0, ALTURA_DO_TETO / 2, 0.25], traco: 0.8 },
    ...pedras,
    { forma: caixa(1.12, 0.88, 0.05, 0.01), cor: '#2a1a20', posicao: [0, 0.46, 0.5], traco: 0, brilho: 0.4 },
    { forma: caixa(2.2, 0.14, 0.5, 0.03), cor: MADEIRA.escura, posicao: [0, 1.36, 0.46] },
    { forma: caixa(1.7, 0.07, 0.6, 0.02), cor: '#857a88', posicao: [0, 0.035, 0.78], traco: 0.8 },
    ...[-0.2, 0.16].map((x, indice): Peca => ({ forma: tubo([[x - 0.24, 0.12, 0.62], [x + 0.26, 0.15 + indice * 0.07, 0.6]], [0.055], 6, 1), cor: '#7a4630' })),
    ...moverPecas(objetos.caveiraDeBoi(), [0, 2.3, 0.6], 0, 1.05),
    ...moverPecas(objetos.lampiao(), [-0.86, 1.43, 0.5], 0, 1.15),
    ...moverPecas(objetos.vela(), [0.62, 1.43, 0.52], 0, 1.3),
    ...moverPecas(objetos.vela(), [0.8, 1.43, 0.46], 0, 0.95),
    ...moverPecas(objetos.garrafa('#2f6aa3', '#fbeed2'), [0.38, 1.43, 0.48]),
    ...moverPecas(objetos.relogioDeParede(), [1.75, 2.02, 0]),
    ...moverPecas(objetos.cacto('#4a9a5c'), [2.6, 0, 0.7], 0.5, 1.2),
    ...moverPecas(objetos.cadeira('#b9693a'), [-1.85, 0, 1.05], 0.7),
    ...moverPecas(objetos.arandela(), [-1.75, 1.8, 0.02]),
    ...moverPecas(objetos.barrilDePe(), [-3.85, 0, 0.55]),
  ]);
}

/** Três línguas de fogo, uma dentro da outra, na boca da lareira. */
function labaredas(): Peca[] {
  const lingua = (largura: number, altura: number): [number, number][] => [[-largura, 0], [-largura * 0.92, altura * 0.36], [-largura * 0.52, altura * 0.3], [-largura * 0.42, altura * 0.74], [-largura * 0.06, altura * 0.52], [largura * 0.16, altura], [largura * 0.44, altura * 0.46], [largura * 0.72, altura * 0.62], [largura, 0]];
  return [
    ...silhueta(lingua(0.4, 0.56), '#e5502d', { brilho: 1 }),
    ...moverPecas(silhueta(lingua(0.29, 0.42), '#ff9a3c', { traco: 0, brilho: 1 }), [0, 0, 0.01]),
    ...moverPecas(silhueta(lingua(0.17, 0.27), '#ffe07a', { traco: 0, brilho: 1 }), [0.02, 0, 0.02]),
  ];
}

// ---------------------------------------------------------------------------
// O piano e o meio do salão
// ---------------------------------------------------------------------------

function paredeDoPiano(): Peca[] {
  return noPiano([
    ...moverPecas(objetos.pianoDeArmario(), [0.5, 0, 0.32]),
    ...moverPecas(objetos.arandela(), [-0.95, 1.85, 0.02]),
    ...moverPecas(objetos.arandela(), [2.1, 1.85, 0.02]),
    ...moverPecas(objetos.barrilDePe('#a8643b'), [2.75, 0, 0.5], 0.4),
    ...moverPecas(objetos.sacoDeFarinha(), [3.35, 0, 0.45], 0.4),
    ...moverPecas(objetos.sacoDeFarinha(), [3.7, 0, 0.8], -0.5, 0.85),
    ...moverPecas(objetos.cacto(), [-3.3, 0, 0.55], -0.4, 1.05),
  ]);
}

function meioDoSalao(): Peca[] {
  const conjunto = (corDasCadeiras: string): Peca[] => [
    ...objetos.mesinha(),
    ...moverPecas(objetos.cadeira(corDasCadeiras), [0, 0, -0.72]),
    ...moverPecas(objetos.cadeira(corDasCadeiras), [0.68, 0, 0.32], -2.05),
    ...moverPecas(objetos.garrafa(), [0.06, 0.745, 0.05]),
    ...moverPecas(objetos.caneca(), [-0.2, 0.745, 0.12], 2),
    ...moverPecas(objetos.caneca(), [0.22, 0.745, -0.14], 0.3),
  ];
  return [...moverPecas(conjunto('#b9693a'), [-2.95, 0, 2.95], 0.5), ...moverPecas(conjunto('#a8643b'), [2.95, 0, 3], -0.7), ...moverPecas(objetos.barrilDePe(), [-2.95, 0, -1.55]), ...cartasNoBarril([-2.95, 0.812, -1.55])];
}

/** Um jogo largado no meio, em cima do barril. */
function cartasNoBarril([x, y, z]: Trio): Peca[] {
  return [[-0.07, 0.03, 0.4], [0.04, -0.05, -0.3], [0.08, 0.07, 1.1]].map(([lado, fundo, giro], indice): Peca => ({ forma: caixa(0.09, 0.004, 0.13, 0.001), cor: indice === 1 ? '#c2453a' : '#fffaf0', posicao: [x + lado!, y + indice * 0.003, z + fundo!], rotacao: [0, giro!, 0], traco: 0.6 }));
}

/** Entre a porta e o balcão, onde quase todo mundo o enxerga. */
const LUGAR_DO_COIOTE: Trio = [-1.75, 0, -1.75];

// ---------------------------------------------------------------------------
// Placas, quadros e cartazes
// ---------------------------------------------------------------------------

const PLACAS: readonly Placa[] = [
  { recorte: 'letreiro', posicao: [0, 2.23, FUNDO + 0.09], largura: 2.2, inclinacao: 0.05 },
  { recorte: 'procurado1', posicao: [METADE_DA_LARGURA - 0.03, 1.95, -1.75], giro: -Math.PI / 2, largura: 0.62, tombo: 0.05 },
  { recorte: 'procurado2', posicao: [METADE_DA_LARGURA - 0.035, 2.02, -2.55], giro: -Math.PI / 2, largura: 0.6, tombo: -0.06 },
  { recorte: 'procurado3', posicao: [-3.1, 1.95, FUNDO + 0.03], largura: 0.62, tombo: -0.05 },
  { recorte: 'quadro', posicao: [METADE_DA_LARGURA - 0.05, 2.1, 1.05], giro: -Math.PI / 2, largura: 1.15 },
  { recorte: 'cardapio', posicao: [3.2, 2.0, FUNDO + 0.04], largura: 0.78 },
  { recorte: 'aviso', posicao: [-2.75, 2.05, FRENTE - 0.04], giro: Math.PI, largura: 0.95, tombo: 0.03 },
  { recorte: 'procurado1', posicao: [3.0, 2.0, FRENTE - 0.03], giro: Math.PI, largura: 0.6, tombo: -0.07 },
];

// ---------------------------------------------------------------------------
// Luz pintada: o sol entrando e o clarão dos lampiões
// ---------------------------------------------------------------------------

type PontoDeLuz = readonly [x: number, y: number, z: number, forca: number];

function criarClaroes(): Mesh<BufferGeometry, MeshBasicMaterial> {
  const posicoes: number[] = [];
  const cores: number[] = [];
  const triangulo = (pontos: readonly PontoDeLuz[], cor: string) => {
    for (const [x, y, z, forca] of pontos) {
      posicoes.push(x, y, z);
      cores.push(...lerCor(cor), forca);
    }
  };
  const quadrado = (cantos: readonly [PontoDeLuz, PontoDeLuz, PontoDeLuz, PontoDeLuz], cor: string) => {
    triangulo([cantos[0], cantos[1], cantos[2]], cor);
    triangulo([cantos[0], cantos[2], cantos[3]], cor);
  };
  const halo = (x: number, y: number, z: number, tamanho: number, forca: number) => {
    // Virado para a mesa, que é de onde todo mundo olha.
    const comprimento = Math.hypot(x, z);
    const [ladoX, ladoZ] = [-z / comprimento, x / comprimento];
    const FATIAS = 12;
    const naBeirada = (fatia: number): PontoDeLuz => {
      const angulo = (fatia / FATIAS) * Math.PI * 2;
      return [x + ladoX * Math.cos(angulo) * tamanho, y + Math.sin(angulo) * tamanho, z + ladoZ * Math.cos(angulo) * tamanho, 0];
    };
    for (let fatia = 0; fatia < FATIAS; fatia++) triangulo([[x, y, z, forca], naBeirada(fatia), naBeirada(fatia + 1)], '#ff9d3f');
  };
  // Pela porta e pelas janelas, o sol baixo risca o chão.
  for (const [de, ate, topo, base, alcance] of [[-0.62, 0.62, 2.2, 0.05, 2.5], [1.68, 2.92, 2.28, 1.1, 2.7], [-2.92, -1.68, 2.28, 1.1, 2.7]] as const) {
    const [comeco, fim] = [MEIO_EM_Z - de, MEIO_EM_Z - ate];
    const xDaParede = -METADE_DA_LARGURA + 0.05;
    const [perto, longe] = [xDaParede + (base > 1 ? 1.35 : 0.1), xDaParede + alcance];
    quadrado([[perto, 0.02, comeco, 0.3], [perto, 0.02, fim, 0.3], [longe, 0.02, fim, 0.02], [longe, 0.02, comeco, 0.02]], '#ff8a3a');
    for (const z of [comeco, (comeco + fim) / 2, fim]) quadrado([[xDaParede, topo, z, 0.14], [xDaParede, base, z, 0.14], [perto, 0.03, z, 0.03], [longe, 0.03, z, 0]], '#ff9a4a');
  }
  const naParedeDaRua = (x: number): Trio => [-METADE_DA_LARGURA + 0.18, 1.9, MEIO_EM_Z - x];
  const naParedeDoPiano = (x: number): Trio => [METADE_DA_LARGURA - 0.18, 2.03, MEIO_EM_Z + x];
  for (const [x, y, z] of [naParedeDaRua(-1.2), naParedeDaRua(1.2), naParedeDoPiano(-0.95), naParedeDoPiano(2.1), [1.75, 1.98, FRENTE - 0.18], [-2.3, 1.36, FUNDO + 1.1], [0.95, 1.36, FUNDO + 1.02], [0.86, 1.64, FRENTE - 0.5]] as const) halo(x, y, z, 0.62, 0.42);
  halo(LUGAR_DO_FOGO[0], 0.5, FRENTE - 0.75, 1.25, 0.34);

  const geometria = new BufferGeometry();
  geometria.setAttribute('position', new BufferAttribute(new Float32Array(posicoes), 3));
  geometria.setAttribute('color', new BufferAttribute(new Float32Array(cores), 4));
  const material = new MeshBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, toneMapped: false });
  const malha = new Mesh(geometria, material);
  malha.matrixAutoUpdate = false;
  return malha;
}

