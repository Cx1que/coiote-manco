import { Bone, Matrix4, Vector3 } from 'three';
import type { Trio } from '../desenho/formas';
import type { Ligacao } from '../desenho/pecas';

export type Lado = 'E' | 'D';
export const LADOS: readonly Lado[] = ['E', 'D'];
/** Mão de desenho animado: três dedos e o polegar. */
export const DEDOS = ['polegar', 'indicador', 'medio', 'minimo'] as const;
export type Dedo = (typeof DEDOS)[number];

type JuntaDoTronco = 'quadril' | 'tronco' | 'peito' | 'pescoco' | 'cabeca' | 'queixo' | 'chapeu';
type JuntaDoBraco = 'clavicula' | 'braco' | 'antebraco' | 'mao' | `${Dedo}${1 | 2}`;
/** O copo, o tomate e as sombras na mesa também andam presos a um osso, para virem na mesma malha do corpo. */
type JuntaDeObjeto = 'copo' | 'tomate' | 'sombraDoCopo' | 'sombraE' | 'sombraD';
export type Junta = JuntaDoTronco | `${JuntaDoBraco}${Lado}` | JuntaDeObjeto;

/**
 * Pose em que as peças são desenhadas: sentado, com os braços dobrados e as mãos na altura da
 * mesa. Em metros; x positivo é a esquerda da pessoa e z, a frente. O lado direito é o espelho.
 */
const TRONCO: readonly [JuntaDoTronco | JuntaDeObjeto, pai: Junta | null, lugar: Trio][] = [
  ['quadril', null, [0, 0.555, 0]],
  ['tronco', 'quadril', [0, 0.654, -0.027]],
  ['peito', 'tronco', [0, 0.784, -0.029]],
  ['pescoco', 'peito', [0, 1, 0.005]],
  ['cabeca', 'pescoco', [0, 1.045, 0.015]],
  ['queixo', 'cabeca', [0, 1.13, 0.05]],
  ['chapeu', 'cabeca', [0, 1.34, 0.02]],
  ['copo', null, [0, 0, 0]],
  ['tomate', null, [0, 0, 0]],
  ['sombraDoCopo', null, [0, 0, 0]],
  ['sombraE', null, [0, 0, 0]],
  ['sombraD', null, [0, 0, 0]],
];
const BRACO: readonly [JuntaDoBraco, pai: JuntaDoBraco | 'peito', lugar: Trio][] = [
  ['clavicula', 'peito', [0.03, 0.985, 0.02]],
  ['braco', 'clavicula', [0.176, 0.962, 0.025]],
  ['antebraco', 'braco', [0.262, 0.765, 0.125]],
  ['mao', 'antebraco', [0.215, 0.765, 0.345]],
  ['polegar1', 'mao', [0.182, 0.757, 0.37]],
  ['polegar2', 'polegar1', [0.157, 0.757, 0.399]],
  ['indicador1', 'mao', [0.185, 0.763, 0.432]],
  ['indicador2', 'indicador1', [0.181, 0.762, 0.464]],
  ['medio1', 'mao', [0.215, 0.763, 0.437]],
  ['medio2', 'medio1', [0.215, 0.762, 0.472]],
  ['minimo1', 'mao', [0.243, 0.763, 0.428]],
  ['minimo2', 'minimo1', [0.247, 0.762, 0.457]],
];

const espelhar = ([x, y, z]: Trio, lado: Lado): Trio => [lado === 'E' ? x : -x, y, z];

/** Todas as juntas, sempre com o pai antes dos filhos. */
const JUNTAS: readonly { nome: Junta; pai: Junta | null; lugar: Trio }[] = [
  ...TRONCO.map(([nome, pai, lugar]) => ({ nome, pai, lugar })),
  ...LADOS.flatMap((lado) => BRACO.map(([nome, pai, lugar]) => ({ nome: `${nome}${lado}` as const, pai: pai === 'peito' ? pai : (`${pai}${lado}` as const), lugar: espelhar(lugar, lado) }))),
];
export const QUANTIDADE_DE_JUNTAS = JUNTAS.length;
const POSICAO_NA_LISTA = Object.fromEntries(JUNTAS.map(({ nome }, indice) => [nome, indice])) as Record<Junta, number>;
const PAIS = JUNTAS.map(({ pai }) => (pai ? POSICAO_NA_LISTA[pai] : -1));

/** Onde cada junta fica na pose de desenho. */
export const REPOUSO = Object.fromEntries(JUNTAS.map(({ nome, lugar }) => [nome, new Vector3(...lugar)])) as Record<Junta, Vector3>;

/** Prende um ponto a uma junta só, ou o divide entre duas. */
export function prender(junta: Junta, outraJunta: Junta = junta, mistura = 0): Ligacao {
  return [POSICAO_NA_LISTA[junta], POSICAO_NA_LISTA[outraJunta], mistura];
}

/** Os ossos de um personagem. Não entram na cena do three: só servem para calcular as matrizes da malha. */
export class Esqueleto {
  readonly ossos = {} as Record<Junta, Bone>;
  /** Três linhas de quatro números por osso, do jeito que o material lê. */
  readonly matrizes = new Float32Array(QUANTIDADE_DE_JUNTAS * 12);
  /** Matriz de cada osso no espaço do personagem. */
  private readonly noPersonagem = JUNTAS.map(() => new Matrix4());
  private readonly lista: Bone[];

  constructor() {
    this.lista = JUNTAS.map(({ nome, pai, lugar }) => {
      const osso = new Bone();
      osso.position.set(...lugar);
      if (pai) osso.position.sub(REPOUSO[pai]);
      this.ossos[nome] = osso;
      return osso;
    });
    this.atualizar();
  }

  /** Na pose de desenho nenhum osso está girado; por isso desfazê-la é só voltar o ponto para a origem do osso. */
  atualizar(): void {
    this.lista.forEach((osso, indice) => {
      osso.updateMatrix();
      const matriz = this.noPersonagem[indice]!;
      const pai = PAIS[indice]!;
      if (pai < 0) matriz.copy(osso.matrix);
      else matriz.multiplyMatrices(this.noPersonagem[pai]!, osso.matrix);
      const { elements: colunas } = matriz;
      const { x, y, z } = REPOUSO[JUNTAS[indice]!.nome];
      for (let linha = 0; linha < 3; linha++) {
        const inicio = indice * 12 + linha * 4;
        const [emX, emY, emZ] = [colunas[linha]!, colunas[4 + linha]!, colunas[8 + linha]!];
        this.matrizes[inicio] = emX;
        this.matrizes[inicio + 1] = emY;
        this.matrizes[inicio + 2] = emZ;
        this.matrizes[inicio + 3] = colunas[12 + linha]! - (emX * x + emY * y + emZ * z);
      }
    });
  }

  /** Matriz que leva da pose de desenho para a pose atual, para prender uma malha inteira em um osso. */
  copiarMatriz(junta: Junta, destino: Matrix4): void {
    const inicio = POSICAO_NA_LISTA[junta] * 12;
    const linha = this.matrizes.subarray(inicio, inicio + 12) as unknown as number[];
    destino.set(linha[0]!, linha[1]!, linha[2]!, linha[3]!, linha[4]!, linha[5]!, linha[6]!, linha[7]!, linha[8]!, linha[9]!, linha[10]!, linha[11]!, 0, 0, 0, 1);
  }
}
