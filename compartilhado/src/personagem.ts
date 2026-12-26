import type { Sorteio } from './baralho';

export const ROSTOS = ['calejado', 'jovem', 'bonachao', 'velho', 'moca', 'dona'] as const;
export type Rosto = (typeof ROSTOS)[number];

export const TONS_DE_PELE = ['#ffd9b8', '#f2b98a', '#d99a66', '#b57445', '#875232', '#5d3725'] as const;

export const CABELOS = ['careca', 'curto', 'penteado', 'comprido', 'trancas', 'coque', 'crespo'] as const;
export type Cabelo = (typeof CABELOS)[number];
export const CORES_DE_CABELO = ['#2b1d1a', '#5a3322', '#8a4b26', '#c8622a', '#e8b34a', '#9a938c', '#efe7d6'] as const;

export const BARBAS = ['nenhuma', 'porFazer', 'bigode', 'cavanhaque', 'cheia', 'longa'] as const;
export type Barba = (typeof BARBAS)[number];

export const ROUPAS = ['colete', 'sobretudo', 'poncho', 'jogador', 'xerife', 'vestido'] as const;
export type Roupa = (typeof ROUPAS)[number];
/** Cores vivas, de história em quadrinhos. */
export const CORES_DE_ROUPA = ['#c23b2e', '#2f6aa3', '#3c8a55', '#e0a12f', '#8a5432', '#3b3038', '#d8c7a4', '#7b4a8f'] as const;

export const CHAPEUS = ['nenhum', 'vaqueiro', 'abaReta', 'surrado', 'coco', 'cartola', 'sombrero'] as const;
export type Chapeu = (typeof CHAPEUS)[number];
export const CORES_DE_CHAPEU = ['#7a4a2b', '#3a2d30', '#dcb473', '#9a7a5c', '#4f6b57', '#b0452f'] as const;

export const ACESSORIOS = ['nenhum', 'lenco', 'oculos', 'tapaOlho', 'palito'] as const;
export type Acessorio = (typeof ACESSORIOS)[number];

export interface Aparencia {
  rosto: Rosto;
  tomDePele: string;
  cabelo: Cabelo;
  corDoCabelo: string;
  barba: Barba;
  roupa: Roupa;
  corDaRoupa: string;
  chapeu: Chapeu;
  corDoChapeu: string;
  acessorio: Acessorio;
}

/** Cada campo e o que o editor oferece para ele. */
const OPCOES: { [Campo in keyof Aparencia]: readonly Aparencia[Campo][] } = {
  rosto: ROSTOS,
  tomDePele: TONS_DE_PELE,
  cabelo: CABELOS,
  corDoCabelo: CORES_DE_CABELO,
  barba: BARBAS,
  roupa: ROUPAS,
  corDaRoupa: CORES_DE_ROUPA,
  chapeu: CHAPEUS,
  corDoChapeu: CORES_DE_CHAPEU,
  acessorio: ACESSORIOS,
};
const CAMPOS = Object.keys(OPCOES) as (keyof Aparencia)[];

/** Só passa o que existe no editor: nada que chega pela rede é aceito sem conferir. */
export function lerAparencia(valor: unknown): Aparencia | null {
  if (typeof valor !== 'object' || valor === null) return null;
  const recebida = valor as Partial<Record<keyof Aparencia, unknown>>;
  const existeNoEditor = CAMPOS.every((campo) => (OPCOES[campo] as readonly unknown[]).includes(recebida[campo]));
  if (!existeNoEditor) return null;
  return Object.fromEntries(CAMPOS.map((campo) => [campo, recebida[campo]])) as unknown as Aparencia;
}

export const TAMANHO_MAXIMO_DO_NOME = 14;

/** Tira caracteres invisíveis e espaços sobrando; devolve null se não sobrar nome. */
export function lerNome(valor: unknown): string | null {
  if (typeof valor !== 'string') return null;
  const nome = valor.replace(/[\p{C}\p{Z}]+/gu, ' ').trim();
  return [...nome].slice(0, TAMANHO_MAXIMO_DO_NOME).join('').trim() || null;
}

const ROSTOS_FEMININOS: readonly Rosto[] = ['moca', 'dona'];

/** Sorteia combinações que ficam bem juntas; no editor, tudo pode ser misturado. */
export function sortearAparencia(sortear: Sorteio): Aparencia {
  const escolher = <Opcao>(opcoes: readonly Opcao[]): Opcao => opcoes[Math.floor(sortear() * opcoes.length)]!;
  const rosto = escolher(ROSTOS);
  const eFeminino = ROSTOS_FEMININOS.includes(rosto);
  return {
    rosto,
    tomDePele: escolher(TONS_DE_PELE),
    cabelo: escolher(eFeminino ? (['comprido', 'trancas', 'coque', 'crespo'] as const) : (['curto', 'penteado', 'comprido', 'crespo'] as const)),
    corDoCabelo: rosto === 'velho' ? escolher(CORES_DE_CABELO.slice(5)) : escolher(CORES_DE_CABELO),
    barba: eFeminino ? 'nenhuma' : rosto === 'velho' ? escolher(['cheia', 'longa', 'bigode'] as const) : escolher(BARBAS),
    roupa: escolher(eFeminino ? ROUPAS : ROUPAS.filter((roupa) => roupa !== 'vestido')),
    corDaRoupa: escolher(CORES_DE_ROUPA),
    chapeu: escolher(CHAPEUS),
    corDoChapeu: escolher(CORES_DE_CHAPEU),
    acessorio: escolher(ACESSORIOS),
  };
}
