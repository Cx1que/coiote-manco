import type { Carta } from './baralho';
import {
  calcularPote,
  disputaOPote,
  opcoesDaVez,
  type EstadoDaMesa,
  type FaseDaMao,
  type Jogada,
  type Jogador,
  type OpcoesDaVez,
  type PerfilDoJogador,
  type Rua,
} from './mesa';

/** Tudo o que o jogo e o servidor dizem um ao outro. */

export const CAMINHO_DA_CONEXAO = '/ao-vivo';

/** Código de encerramento de quem abriu a mesma cadeira em outra aba. Nesse caso, o jogo não tenta voltar sozinho. */
export const ABERTA_EM_OUTRO_LUGAR = 4001;

/** O jogo dá sinal de vida neste intervalo; é o que mantém a hospedagem gratuita acordada. */
export const SEGUNDOS_ENTRE_SINAIS = 25;

export const EMOTES = ['cumprimentar', 'aplaudir', 'rir', 'chorar', 'baterNaMesa', 'apontar'] as const;
export type Emote = (typeof EMOTES)[number];

export const FRASES = [
  'Tá blefando!',
  'Pago pra ver!',
  'Cuidado, forasteiro.',
  'Essa mesa é minha.',
  'Nessa eu não caio.',
  'Que mão horrível!',
  'Hoje eu fico rico!',
  'Passa a garrafa...',
] as const;

/** Descanso mínimo entre duas provocações iguais da mesma pessoa, em milissegundos. */
export const DESCANSO_DAS_PROVOCACOES = { emote: 600, frase: 800, tomate: 1200, brinde: 1200 } as const;
export type Provocacao = keyof typeof DESCANSO_DAS_PROVOCACOES;

/** Para onde a cabeça está virada, em radianos, em relação ao centro da mesa. */
export interface Olhar {
  giro: number;
  inclinacao: number;
}

export type AcaoDoJogador =
  | { tipo: 'jogar'; jogada: Jogada }
  | { tipo: 'emote'; emote: Emote; alvoId: string | null }
  | { tipo: 'tomate'; alvoId: string }
  | { tipo: 'brinde'; alvoId: string }
  | { tipo: 'mandarFichas'; alvoId: string; valor: number }
  | { tipo: 'frase'; indiceDaFrase: number }
  | { tipo: 'olhar'; olhar: Olhar };

/** Carta que a pessoa não pode ver chega sem naipe nem valor: ninguém consegue espiar pelo navegador. */
export interface CartaNaMesa {
  id: string;
  face: Pick<Carta, 'naipe' | 'valor'> | null;
}

export type JogadorNaMesa = Omit<Jogador, 'cartas' | 'jaRespondeu'> & { cartas: CartaNaMesa[] };

/** O que uma pessoa pode ver da mesa: as próprias cartas e as comunitárias. As dos outros, só no fim da mão. */
export interface MesaPublica {
  fase: FaseDaMao;
  rua: Rua;
  mao: number;
  comunitarias: Carta[];
  assentoDoBotao: number | null;
  vezDe: string | null;
  apostaDaRua: number;
  /** Tudo o que já foi apostado nesta mão, incluindo o que ainda está na frente de cada um. */
  pote: number;
  maosAbertas: boolean;
  jogadores: JogadorNaMesa[];
  /** O que quem recebeu esta mesa pode fazer agora. Nulo fora da vez da pessoa. */
  opcoes: OpcoesDaVez | null;
  /** Quanto falta para acabar o tempo de jogar, em milissegundos. */
  tempoRestante: number | null;
}

export type EventoDaMesa =
  | { tipo: 'mesa'; mesa: MesaPublica }
  | { tipo: 'jogada'; jogadorId: string; jogada: Jogada['tipo'] }
  | { tipo: 'emote'; jogadorId: string; emote: Emote; alvoId: string | null }
  | { tipo: 'tomate'; jogadorId: string; alvoId: string }
  | { tipo: 'brinde'; jogadorId: string; alvoId: string }
  | { tipo: 'fichasEnviadas'; jogadorId: string; alvoId: string; valor: number }
  | { tipo: 'frase'; jogadorId: string; texto: string }
  | { tipo: 'olhar'; jogadorId: string; olhar: Olhar }
  | { tipo: 'recusa'; motivo: string };

export type AcaoDeProvocacao = Extract<AcaoDoJogador, { tipo: Provocacao }>;

export function eProvocacao(acao: AcaoDoJogador): acao is AcaoDeProvocacao {
  return acao.tipo in DESCANSO_DAS_PROVOCACOES;
}

/** O que os outros veem quando alguém provoca. O jogo usa o mesmo para mostrar na hora a quem provocou. */
export function contarProvocacao(jogadorId: string, acao: AcaoDeProvocacao): EventoDaMesa {
  switch (acao.tipo) {
    case 'emote':
      return { tipo: 'emote', jogadorId, emote: acao.emote, alvoId: acao.alvoId };
    case 'frase':
      return { tipo: 'frase', jogadorId, texto: FRASES[acao.indiceDaFrase]! };
    case 'tomate':
    case 'brinde':
      return { tipo: acao.tipo, jogadorId, alvoId: acao.alvoId };
  }
}

export type MensagemDoCliente =
  /** Primeira mensagem de toda conexão. Sem código, o servidor abre uma mesa nova. */
  | { tipo: 'chegar'; codigo: string | null; chave: string | null; mesmaAba: boolean }
  | { tipo: 'sentar'; perfil: PerfilDoJogador }
  | { tipo: 'mudarPerfil'; perfil: PerfilDoJogador }
  | { tipo: 'levantar' }
  | { tipo: 'sinal' }
  | { tipo: 'acao'; acao: AcaoDoJogador };

export type MensagemDoServidor =
  /** Quem voltou com uma chave conhecida já chega sentado; os outros só assistem até sentar. */
  | { tipo: 'chegou'; codigo: string; jogadorId: string | null }
  /** A chave é o segredo que devolve a cadeira a quem caiu. Só a própria pessoa a recebe. */
  | { tipo: 'sentou'; jogadorId: string; chave: string }
  | { tipo: 'levantou' }
  | { tipo: 'sinal' }
  | EventoDaMesa;

/** Monta a mesa do ponto de vista de uma pessoa. Quem só assiste (null) não vê a mão de ninguém. */
export function mostrarMesaPara(quemVe: string | null, mesa: EstadoDaMesa, tempoRestante: number | null): MesaPublica {
  return {
    fase: mesa.fase,
    rua: mesa.rua,
    mao: mesa.mao,
    comunitarias: mesa.comunitarias,
    assentoDoBotao: mesa.assentoDoBotao,
    vezDe: mesa.vezDe,
    apostaDaRua: mesa.apostaDaRua,
    pote: calcularPote(mesa),
    maosAbertas: mesa.maosAbertas,
    opcoes: quemVe === null ? null : opcoesDaVez(mesa, quemVe),
    tempoRestante,
    jogadores: mesa.jogadores.map(({ jaRespondeu: _, ...jogador }) => {
      const podeVer = jogador.id === quemVe || (mesa.maosAbertas && disputaOPote(jogador));
      return { ...jogador, cartas: jogador.cartas.map((carta) => mostrarCarta(carta, podeVer)) };
    }),
  };
}

function mostrarCarta({ id, naipe, valor }: Carta, estaAberta: boolean): CartaNaMesa {
  return { id, face: estaAberta ? { naipe, valor } : null };
}

/** Cartas que a pessoa consegue ver, prontas para combinar. */
export function cartasAbertas(cartas: readonly CartaNaMesa[]): Carta[] {
  return cartas.flatMap(({ id, face }) => (face ? [{ id, ...face }] : []));
}
