import { BufferAttribute, BufferGeometry, Color, Euler, Matrix3, Matrix4, Quaternion, SRGBColorSpace, Vector3 } from 'three';
import type { Trio } from './formas';

/** Escolhe a cor de cada ponto da peça: listras, estampas e manchas. */
export type Pintor = (ponto: Vector3) => string;

/** A que ossos um ponto obedece: o primeiro, o segundo e quanto o segundo manda, de 0 a 1. */
export type Ligacao = readonly [osso: number, outroOsso: number, mistura: number];

/** Um pedaço colorido de um objeto. Vários pedaços viram uma malha só, desenhada de uma vez. */
export interface Peca {
  forma: BufferGeometry;
  cor: string | Pintor;
  posicao?: Trio | undefined;
  rotacao?: Trio | undefined;
  escala?: Trio | number | undefined;
  /** Espessura do contorno: 1 é a normal e 0 deixa a peça sem contorno. */
  traco?: number | undefined;
  /** Só o contorno: o miolo é desenhado por outras peças. */
  soContorno?: boolean | undefined;
  /** Sem ela, o traço é a tinta escura do desenho todo. */
  corDoTraco?: string | undefined;
  /** 0 segue a luz do lampião; 1 brilha sozinha; -1 fica sempre na sombra. */
  brilho?: number | ((ponto: Vector3) => number) | undefined;
  /** Só para personagens. */
  ossos?: Ligacao | ((ponto: Vector3) => Ligacao) | undefined;
}

export const TINTA_DO_TRACO = '#2a1614';
/** O traço puxa um pouco para a cor da peça, como no desenho feito à mão. */
const QUANTO_O_TRACO_PUXA = 0.2;

interface Malha {
  posicoes: number[];
  /** Normal e, no quarto número, a espessura do contorno. */
  direcoes: number[];
  cores: number[];
  ossos: number[];
  triangulos: number[];
}

/**
 * Junta as peças em uma geometria só, já com o contorno: cada peça aparece de novo, virada do
 * avesso e na cor do traço, e o material a incha na hora de desenhar.
 */
export function juntarPecas(pecas: readonly Peca[]): BufferGeometry {
  const malha: Malha = { posicoes: [], direcoes: [], cores: [], ossos: [], triangulos: [] };
  for (const peca of pecas) acrescentarPeca(malha, peca);
  const geometria = new BufferGeometry();
  const quantidade = malha.posicoes.length / 3;
  geometria.setAttribute('position', new BufferAttribute(new Float32Array(malha.posicoes), 3));
  geometria.setAttribute('direcao', new BufferAttribute(Int8Array.from(malha.direcoes, (valor) => Math.round(valor * 127)), 4, true));
  geometria.setAttribute('cor', new BufferAttribute(Uint8Array.from(malha.cores, (valor) => Math.round(valor * 255)), 4, true));
  if (malha.ossos.length > 0) geometria.setAttribute('ligacao', new BufferAttribute(Uint8Array.from(malha.ossos), 4));
  geometria.setIndex(new BufferAttribute(quantidade > 65535 ? new Uint32Array(malha.triangulos) : new Uint16Array(malha.triangulos), 1));
  return geometria;
}

const ponto = new Vector3();
const normal = new Vector3();

function acrescentarPeca(malha: Malha, peca: Peca): void {
  const { forma, cor, traco = 1, soContorno = false, corDoTraco = TINTA_DO_TRACO, brilho = 0, ossos } = peca;
  const matriz = montarMatriz(peca);
  const matrizDasNormais = new Matrix3().getNormalMatrix(matriz);
  const estaEspelhada = matriz.determinant() < 0;
  const posicoes = forma.getAttribute('position');
  const normais = forma.getAttribute('normal');
  const quantidade = posicoes.count;
  const primeiro = malha.posicoes.length / 3;
  const corUnica = typeof cor === 'string' ? lerCor(cor) : null;
  const pontos: Vector3[] = [];

  for (let vertice = 0; vertice < quantidade; vertice++) {
    ponto.fromBufferAttribute(posicoes, vertice);
    // Quem pinta enxerga a peça como foi desenhada, antes de ir para o lugar.
    const [vermelho, verde, azul] = corUnica ?? lerCor((cor as Pintor)(ponto));
    const claridade = typeof brilho === 'number' ? brilho : brilho(ponto);
    ponto.applyMatrix4(matriz);
    normal.fromBufferAttribute(normais, vertice).applyMatrix3(matrizDasNormais).normalize();
    pontos.push(ponto.clone());
    malha.posicoes.push(ponto.x, ponto.y, ponto.z);
    malha.direcoes.push(normal.x, normal.y, normal.z, 0);
    malha.cores.push(vermelho, verde, azul, 0.5 + claridade / 2);
    if (ossos) acrescentarLigacao(malha, typeof ossos === 'function' ? ossos(ponto) : ossos);
  }

  const cantos = forma.index ? forma.index.array : null;
  const quantidadeDeCantos = cantos ? cantos.length : quantidade;
  const triangulos: number[] = [];
  for (let canto = 0; canto < quantidadeDeCantos; canto += 3) {
    const [umCanto, segundo, terceiro] = [0, 1, 2].map((passo) => (cantos ? cantos[canto + passo]! : canto + passo)) as [number, number, number];
    if (estaEspelhada) triangulos.push(umCanto, terceiro, segundo);
    else triangulos.push(umCanto, segundo, terceiro);
  }
  if (!soContorno) for (const vertice of triangulos) malha.triangulos.push(primeiro + vertice);
  if (traco > 0) acrescentarContorno(malha, primeiro, pontos, triangulos, traco, lerCor(corDoTraco));
}

/**
 * Em quinas vivas cada face tem a própria normal, e o contorno se abriria ali. Somando as
 * normais dos vértices que ocupam o mesmo ponto, o traço fica fechado, e com menos vértices.
 */
function acrescentarContorno(malha: Malha, primeiro: number, pontos: readonly Vector3[], triangulos: readonly number[], traco: number, tinta: CorLida): void {
  const primeiroDoContorno = malha.posicoes.length / 3;
  const juntados = new Map<number, number>();
  const somas: Vector3[] = [];
  const quemE: number[] = [];
  pontos.forEach((lugar, vertice) => {
    const chave = chaveDoPonto(lugar);
    let junto = juntados.get(chave);
    if (junto === undefined) {
      junto = somas.length;
      juntados.set(chave, junto);
      somas.push(new Vector3());
      malha.posicoes.push(lugar.x, lugar.y, lugar.z);
      const corDaPeca = malha.cores.slice((primeiro + vertice) * 4, (primeiro + vertice) * 4 + 3);
      corDaPeca.forEach((canal, indice) => malha.cores.push(tinta[indice]! * (1 - QUANTO_O_TRACO_PUXA) + canal * 0.42 * QUANTO_O_TRACO_PUXA));
      malha.cores.push(1);
      if (malha.ossos.length > 0) malha.ossos.push(...malha.ossos.slice((primeiro + vertice) * 4, (primeiro + vertice) * 4 + 4));
    }
    const direcao = (primeiro + vertice) * 4;
    somas[junto]!.add(normal.set(malha.direcoes[direcao]!, malha.direcoes[direcao + 1]!, malha.direcoes[direcao + 2]!));
    quemE.push(junto);
  });
  for (const soma of somas) {
    soma.normalize();
    malha.direcoes.push(soma.x, soma.y, soma.z, Math.min(1, traco / TRACO_MAIS_GROSSO));
  }
  for (let canto = 0; canto < triangulos.length; canto += 3) {
    const [umCanto, segundo, terceiro] = [quemE[triangulos[canto]!]!, quemE[triangulos[canto + 1]!]!, quemE[triangulos[canto + 2]!]!];
    if (umCanto === segundo || segundo === terceiro || terceiro === umCanto) continue;
    malha.triangulos.push(primeiroDoContorno + umCanto, primeiroDoContorno + terceiro, primeiroDoContorno + segundo);
  }
}

/** A espessura viaja em um número de 0 a 1; o material a devolve ao tamanho certo. */
export const TRACO_MAIS_GROSSO = 4;

/** Prepara uma geometria comum do three para a tinta: branca, porque quem traz a cor é a imagem. */
export function prepararParaImagem(geometria: BufferGeometry): BufferGeometry {
  const normais = geometria.getAttribute('normal');
  const direcoes = new Int8Array(normais.count * 4);
  const cores = new Uint8Array(normais.count * 4).fill(255);
  for (let vertice = 0; vertice < normais.count; vertice++) {
    direcoes.set([normais.getX(vertice) * 127, normais.getY(vertice) * 127, normais.getZ(vertice) * 127, 0], vertice * 4);
    cores[vertice * 4 + 3] = SEM_BRILHO;
  }
  geometria.setAttribute('direcao', new BufferAttribute(direcoes, 4, true));
  geometria.setAttribute('cor', new BufferAttribute(cores, 4, true));
  geometria.deleteAttribute('normal');
  return geometria;
}
/** No quarto canal da cor, metade quer dizer que a peça segue a luz do lampião. */
const SEM_BRILHO = 128;

/** Pontos a menos de um décimo de milímetro são o mesmo ponto. */
function chaveDoPonto({ x, y, z }: Vector3): number {
  const passo = (medida: number) => Math.round(medida * 5000) + 65536;
  return (passo(x) * 131072 + passo(y)) * 131072 + passo(z);
}

function acrescentarLigacao(malha: Malha, [osso, outroOsso, mistura]: Ligacao): void {
  malha.ossos.push(osso, outroOsso, Math.round(mistura * 255), 0);
}

type CorLida = readonly [vermelho: number, verde: number, azul: number];
const coresLidas = new Map<string, CorLida>();
const corAuxiliar = new Color();

/** As cores ficam como foram escritas, sem passar pela conta de luz do three: o tom pintado é o tom na tela. */
export function lerCor(cor: string): CorLida {
  let lida = coresLidas.get(cor);
  if (!lida) {
    const { r: vermelho, g: verde, b: azul } = corAuxiliar.set(cor).getRGB({ r: 0, g: 0, b: 0 }, SRGBColorSpace);
    lida = [vermelho, verde, azul];
    coresLidas.set(cor, lida);
  }
  return lida;
}

function montarMatriz({ posicao = [0, 0, 0], rotacao = [0, 0, 0], escala = 1 }: Pick<Peca, 'posicao' | 'rotacao' | 'escala'>): Matrix4 {
  const escalaPorEixo: Trio = typeof escala === 'number' ? [escala, escala, escala] : escala;
  return new Matrix4().compose(new Vector3(...posicao), new Quaternion().setFromEuler(new Euler(...rotacao)), new Vector3(...escalaPorEixo));
}

/** Leva um grupo de peças prontas para outro lugar: cadeiras, garrafas, barris. */
export function moverPecas(pecas: readonly Peca[], posicao: Trio, giro: number | Trio = 0, escala: Trio | number = 1): Peca[] {
  const matrizDoGrupo = montarMatriz({ posicao, rotacao: typeof giro === 'number' ? [0, giro, 0] : giro, escala });
  return pecas.map((peca) => {
    const lugar = new Vector3();
    const virada = new Quaternion();
    const tamanho = new Vector3();
    const matriz = matrizDoGrupo.clone().multiply(montarMatriz(peca));
    matriz.decompose(lugar, virada, tamanho);
    const angulos = new Euler().setFromQuaternion(virada);
    return { ...peca, posicao: [lugar.x, lugar.y, lugar.z], rotacao: [angulos.x, angulos.y, angulos.z], escala: [tamanho.x, tamanho.y, tamanho.z] };
  });
}

/** Clareia (positivo) ou escurece (negativo) uma cor sem mudar o tom. */
export function mudarBrilho(cor: string, quantidade: number): string {
  corAuxiliar.set(cor);
  const { h: matiz, s: saturacao, l: brilho } = corAuxiliar.getHSL({ h: 0, s: 0, l: 0 }, SRGBColorSpace);
  return `#${corAuxiliar.setHSL(matiz, saturacao, Math.min(1, Math.max(0, brilho + quantidade)), SRGBColorSpace).getHexString()}`;
}

/** Mistura duas cores: 0 é só a primeira, 1 é só a segunda. */
export function misturarCores(cor: string, outraCor: string, fracao: number): string {
  const [umaCor, segundaCor] = [lerCor(cor), lerCor(outraCor)];
  const canais = umaCor.map((canal, indice) => canal + (segundaCor[indice]! - canal) * fracao) as [number, number, number];
  return `#${corAuxiliar.setRGB(...canais, SRGBColorSpace).getHexString()}`;
}

/** Sorteio com semente fixa: o saloon sai igual em todas as telas. */
export function criarSorteioFixo(semente: number): () => number {
  let estado = semente >>> 0;
  return () => {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let mistura = Math.imul(estado ^ (estado >>> 15), 1 | estado);
    mistura = (mistura + Math.imul(mistura ^ (mistura >>> 7), 61 | mistura)) ^ mistura;
    return ((mistura ^ (mistura >>> 14)) >>> 0) / 4294967296;
  };
}
