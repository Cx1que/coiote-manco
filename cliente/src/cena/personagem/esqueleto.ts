import type { Rosto } from '@coiote/compartilhado';
import { Bone, Matrix4, Skeleton, Vector3 } from 'three';
import type { Pacote } from '../recursos/Pacote';

/** Para qual corpo de referência as roupas são ajustadas. */
export type Corpo = 'homem' | 'gordo' | 'mulher';
export type Lado = 'E' | 'D';
export const DEDOS = ['polegar', 'indicador', 'medio', 'anelar', 'minimo'] as const;
export type Dedo = (typeof DEDOS)[number];

type JuntaDoTronco = 'quadril' | 'tronco' | 'peito' | 'pescoco' | 'cabeca' | 'olhoE' | 'olhoD';
type JuntaDoBraco = 'clavicula' | 'braco' | 'bracoTorcao' | 'antebraco' | 'antebracoTorcao' | 'mao';
export type Junta = JuntaDoTronco | `${JuntaDoBraco}${Lado}` | `${Dedo}${1 | 2 | 3}${Lado}`;

export interface MetaDosRostos {
  juntas: Junta[];
  /** Posição do pai de cada junta na lista; -1 é a raiz. */
  pais: number[];
  expressoes: string[];
  rostos: Record<Rosto, { corpo: Corpo; juntas: number[]; chapeu: { centro: number[]; escala: number[]; inclinacao: number } }>;
}

/** Ossos na pose de repouso: sentado, com os braços dobrados. No repouso, nenhum osso está girado. */
export interface Esqueleto {
  esqueleto: Skeleton;
  raiz: Bone;
  ossos: Record<Junta, Bone>;
  /** Onde cada junta fica no repouso, no espaço do personagem. */
  repouso: Record<Junta, Vector3>;
}

export function criarEsqueleto(pacote: Pacote<MetaDosRostos>, rosto: Rosto): Esqueleto {
  const { juntas, pais, rostos } = pacote.meta;
  const medidas = rostos[rosto].juntas;
  const ossos = {} as Record<Junta, Bone>;
  const repouso = {} as Record<Junta, Vector3>;
  const inversas: Matrix4[] = [];
  const lista = juntas.map((junta, indice) => {
    const osso = new Bone();
    const lugar = new Vector3().fromArray(medidas, indice * 3);
    osso.name = junta;
    ossos[junta] = osso;
    repouso[junta] = lugar;
    inversas.push(new Matrix4().makeTranslation(-lugar.x, -lugar.y, -lugar.z));
    return osso;
  });
  juntas.forEach((junta, indice) => {
    const pai = juntas[pais[indice]!];
    ossos[junta].position.copy(repouso[junta]);
    if (!pai) return;
    ossos[junta].position.sub(repouso[pai]);
    ossos[pai].add(ossos[junta]);
  });
  return { esqueleto: new Skeleton(lista, inversas), raiz: ossos.quadril, ossos, repouso };
}
