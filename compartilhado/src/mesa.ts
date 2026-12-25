import { criarBaralho, type Carta, type Sorteio } from './baralho';
import { compararCombinacoes, melhorCombinacao, type Combinacao } from './combinacoes';
import type { Aparencia } from './personagem';
import { calcularPotes, type Pote } from './potes';
import { ORDEM_DOS_ASSENTOS, REGRAS } from './regras';

/**
 * Na espera, a mesa aguarda gente ou a próxima mão. Em "apostas" ela depende de alguém;
 * nas outras fases, anda sozinha, um passo de cada vez.
 */
export type FaseDaMao = 'espera' | 'entrega' | 'apostas' | 'comunitarias' | 'mostra' | 'pagamento';

/** As quatro rodadas de aposta de uma mão de Texas Hold'em. */
export const RUAS = ['preFlop', 'flop', 'turn', 'river'] as const;
export type Rua = (typeof RUAS)[number];

const COMUNITARIAS_ATE_A_RUA: Record<Rua, number> = { preFlop: 0, flop: 3, turn: 4, river: 5 };

/** "fora" é quem está na mesa, mas não recebeu cartas nesta mão. */
export type SituacaoNaMao = 'fora' | 'jogando' | 'allIn' | 'desistiu';

export type Jogada = { tipo: 'desistir' } | { tipo: 'passar' } | { tipo: 'pagar' } | { tipo: 'aumentar'; para: number };

export interface UltimaAcao {
  tipo: 'smallBlind' | 'bigBlind' | 'passou' | 'pagou' | 'apostou' | 'aumentou' | 'allIn' | 'desistiu';
  /** Quanto a pessoa tem na frente dela depois da ação. */
  valor: number;
}

export interface DesfechoDaMao {
  ganhou: number;
  /** O que ganhou menos o que colocou no pote. */
  lucro: number;
  /** Só de quem mostrou as cartas. */
  combinacao: Combinacao | null;
}

export interface EstatisticasDaNoite {
  lucro: number;
  maosJogadas: number;
  maosGanhas: number;
  maiorPote: number;
  recargas: number;
}

export interface Jogador {
  id: string;
  nome: string;
  aparencia: Aparencia;
  assento: number;
  /** Falso para quem perdeu a conexão; a cadeira fica guardada por um tempo. */
  conectado: boolean;
  fichas: number;
  /** Presente recebido no meio de uma mão: só entra em jogo na próxima. */
  fichasGuardadas: number;
  cartas: Carta[];
  situacao: SituacaoNaMao;
  apostaDaRua: number;
  apostaDaMao: number;
  /** Já respondeu ao último aumento completo. Enquanto for falso, a pessoa pode aumentar. */
  jaRespondeu: boolean;
  ultimaAcao: UltimaAcao | null;
  desfecho: DesfechoDaMao | null;
  usaBarril: boolean;
  estatisticas: EstatisticasDaNoite;
}

export interface EstadoDaMesa {
  fase: FaseDaMao;
  rua: Rua;
  /** Número da mão atual; zero antes da primeira. */
  mao: number;
  baralho: Carta[];
  comunitarias: Carta[];
  assentoDoBotao: number | null;
  assentoDoBigBlind: number | null;
  vezDe: string | null;
  /** Maior aposta da rua: é o que cada um precisa igualar. */
  apostaDaRua: number;
  /** Tamanho do último aumento completo; o próximo não pode ser menor. */
  aumentoMinimo: number;
  /** Quem ficou mostra as cartas: no fim da mão ou quando não há mais como apostar. */
  maosAbertas: boolean;
  /** Fichas que continuam no pote depois que o dono saiu da mesa. */
  fichasDeQuemSaiu: number[];
  /** Sempre na ordem de jogo: da cadeira 0 para a 4. */
  jogadores: Jogador[];
}

/** Erro causado por uma ação que as regras não permitem naquele momento. */
export class JogadaInvalida extends Error {
  override name = 'JogadaInvalida';
}

const ESTATISTICAS_ZERADAS: EstatisticasDaNoite = { lucro: 0, maosJogadas: 0, maosGanhas: 0, maiorPote: 0, recargas: 0 };

const FORA_DA_MAO = {
  cartas: [],
  situacao: 'fora',
  apostaDaRua: 0,
  apostaDaMao: 0,
  jaRespondeu: false,
  ultimaAcao: null,
  desfecho: null,
} satisfies Partial<Jogador>;

// ---------------------------------------------------------------------------
// Entrar na mesa e sair dela
// ---------------------------------------------------------------------------

export function criarMesa(): EstadoDaMesa {
  return {
    fase: 'espera',
    rua: 'preFlop',
    mao: 0,
    baralho: [],
    comunitarias: [],
    assentoDoBotao: null,
    assentoDoBigBlind: null,
    vezDe: null,
    apostaDaRua: 0,
    aumentoMinimo: REGRAS.bigBlind,
    maosAbertas: false,
    fichasDeQuemSaiu: [],
    jogadores: [],
  };
}

export interface PerfilDoJogador {
  nome: string;
  aparencia: Aparencia;
}

/** Cadeira que a próxima pessoa vai ocupar, ou null se a mesa está cheia. */
export function proximoAssentoLivre(mesa: { jogadores: readonly Pick<Jogador, 'assento'>[] }): number | null {
  const assentosOcupados = new Set(mesa.jogadores.map((jogador) => jogador.assento));
  return ORDEM_DOS_ASSENTOS.find((assento) => !assentosOcupados.has(assento)) ?? null;
}

/** Quem chega no meio de uma mão assiste até a próxima. */
export function sentarJogador(mesa: EstadoDaMesa, novoJogador: PerfilDoJogador & { id: string }): EstadoDaMesa {
  const assentoLivre = proximoAssentoLivre(mesa);
  if (assentoLivre === null) throw new JogadaInvalida('A mesa está cheia.');

  const jogador: Jogador = {
    ...novoJogador,
    ...FORA_DA_MAO,
    nome: evitarNomeRepetido(mesa, novoJogador.nome),
    assento: assentoLivre,
    conectado: true,
    fichas: REGRAS.fichasIniciais,
    fichasGuardadas: 0,
    usaBarril: false,
    estatisticas: { ...ESTATISTICAS_ZERADAS },
  };
  const jogadores = [...mesa.jogadores, jogador].sort((primeiro, segundo) => primeiro.assento - segundo.assento);
  return { ...mesa, jogadores };
}

/** Quem levanta no meio da mão desiste dela, e o que já apostou continua no pote. */
export function levantarJogador(mesa: EstadoDaMesa, jogadorId: string): EstadoDaMesa {
  const jogador = encontrarJogador(mesa, jogadorId);
  const apostasNoPote = maoEmAndamento(mesa) && jogador.apostaDaMao > 0 ? [jogador.apostaDaMao] : [];
  const mesaSemOJogador: EstadoDaMesa = {
    ...mesa,
    jogadores: mesa.jogadores.filter((candidato) => candidato.id !== jogadorId),
    fichasDeQuemSaiu: [...mesa.fichasDeQuemSaiu, ...apostasNoPote],
  };
  if (!maoEmAndamento(mesa) || !disputaOPote(jogador)) return mesaSemOJogador;
  if (mesaSemOJogador.jogadores.filter(disputaOPote).length <= 1) return encerrarSemMostrar(mesaSemOJogador);
  return mesa.vezDe === jogadorId ? passarAVez(mesaSemOJogador, jogador.assento) : mesaSemOJogador;
}

export function marcarConexao(mesa: EstadoDaMesa, jogadorId: string, conectado: boolean): EstadoDaMesa {
  return trocarJogador(mesa, { ...encontrarJogador(mesa, jogadorId), conectado });
}

export function mudarPerfil(mesa: EstadoDaMesa, jogadorId: string, { nome, aparencia }: PerfilDoJogador): EstadoDaMesa {
  const jogador = encontrarJogador(mesa, jogadorId);
  return trocarJogador(mesa, { ...jogador, nome: evitarNomeRepetido(mesa, nome, jogadorId), aparencia });
}

/** Dois amigos com o mesmo nome viram "Bia" e "Bia 2". */
function evitarNomeRepetido(mesa: EstadoDaMesa, nome: string, ignorarId?: string): string {
  const nomesNaMesa = new Set(mesa.jogadores.filter((jogador) => jogador.id !== ignorarId).map((jogador) => jogador.nome));
  let nomeLivre = nome;
  for (let numero = 2; nomesNaMesa.has(nomeLivre); numero++) nomeLivre = `${nome} ${numero}`;
  return nomeLivre;
}

// ---------------------------------------------------------------------------
// Consultas
// ---------------------------------------------------------------------------

export function encontrarJogador(mesa: Pick<EstadoDaMesa, 'jogadores'>, jogadorId: string): Jogador {
  const jogador = mesa.jogadores.find((candidato) => candidato.id === jogadorId);
  if (!jogador) throw new JogadaInvalida('Esse jogador não está na mesa.');
  return jogador;
}

/** Quantas pessoas ainda faltam para distribuir as cartas. */
export function quantasPessoasFaltam(mesa: { mao: number; jogadores: readonly Pick<Jogador, 'conectado' | 'fichas'>[] }): number {
  const minimo = mesa.mao === 0 ? REGRAS.minimoParaComecar : REGRAS.minimoParaContinuar;
  return Math.max(0, minimo - mesa.jogadores.filter(podeReceberCartas).length);
}

export function calcularPote(mesa: EstadoDaMesa): number {
  return somar(mesa.jogadores.map((jogador) => jogador.apostaDaMao)) + somar(mesa.fichasDeQuemSaiu);
}

export function maoEmAndamento(mesa: Pick<EstadoDaMesa, 'fase'>): boolean {
  return mesa.fase !== 'espera' && mesa.fase !== 'pagamento';
}

const podeReceberCartas = (jogador: Pick<Jogador, 'conectado' | 'fichas'>): boolean => jogador.conectado && jogador.fichas > 0;

export const disputaOPote = (jogador: Pick<Jogador, 'situacao'>): boolean => jogador.situacao === 'jogando' || jogador.situacao === 'allIn';

export interface OpcoesDaVez {
  /** Zero quando dá para passar sem pôr fichas. */
  valorParaPagar: number;
  /** De quanto a quanto dá para levar a aposta; null quando não dá para aumentar. */
  aumento: { minimo: number; maximo: number } | null;
}

/** Serve tanto para a mesa validar a jogada quanto para a tela acender os botões certos. */
export function opcoesDaVez(mesa: EstadoDaMesa, jogadorId: string): OpcoesDaVez | null {
  if (mesa.fase !== 'apostas' || mesa.vezDe !== jogadorId) return null;
  const jogador = encontrarJogador(mesa, jogadorId);
  const maximo = jogador.apostaDaRua + jogador.fichas;
  const alguemPodeResponder = mesa.jogadores.some((outro) => outro.id !== jogadorId && outro.situacao === 'jogando');
  const podeAumentar = !jogador.jaRespondeu && alguemPodeResponder && maximo > mesa.apostaDaRua;
  return {
    valorParaPagar: Math.min(jogador.fichas, mesa.apostaDaRua - jogador.apostaDaRua),
    aumento: podeAumentar ? { minimo: Math.min(maximo, mesa.apostaDaRua + mesa.aumentoMinimo), maximo } : null,
  };
}

/** Jogadores a partir do lugar seguinte ao assento, no sentido em que o jogo anda. */
function ordenarDepoisDe<Alguem extends Pick<Jogador, 'assento'>>(jogadores: readonly Alguem[], assento: number): Alguem[] {
  const lugares = REGRAS.maximoDeJogadores;
  const distancia = (jogador: Alguem) => (jogador.assento - assento - 1 + lugares) % lugares;
  return [...jogadores].sort((primeiro, segundo) => distancia(primeiro) - distancia(segundo));
}

// ---------------------------------------------------------------------------
// Começar uma mão
// ---------------------------------------------------------------------------

/** O botão anda uma cadeira, os blinds entram e o dealer começa a entregar as cartas. */
export function comecarMao(mesa: EstadoDaMesa, sortear: Sorteio): EstadoDaMesa {
  if (mesa.fase !== 'espera') throw new JogadaInvalida('A mão já está em andamento.');
  if (quantasPessoasFaltam(mesa) > 0) throw new JogadaInvalida('Ainda falta gente para começar.');

  const participantes = mesa.jogadores.filter(podeReceberCartas);
  const donoDoBotao =
    mesa.assentoDoBotao === null
      ? participantes[Math.floor(sortear() * participantes.length)]!
      : ordenarDepoisDe(participantes, mesa.assentoDoBotao)[0]!;
  const emOrdem = ordenarDepoisDe(participantes, donoDoBotao.assento);
  // Com só duas pessoas, quem tem o botão paga o small blind.
  const [smallBlind, bigBlind] = participantes.length === 2 ? [donoDoBotao, emOrdem[0]!] : [emOrdem[0]!, emOrdem[1]!];
  const mao = mesa.mao + 1;

  const mesaPronta: EstadoDaMesa = {
    ...mesa,
    fase: 'entrega',
    rua: 'preFlop',
    mao,
    baralho: criarBaralho(sortear, `mao${mao}`),
    comunitarias: [],
    assentoDoBotao: donoDoBotao.assento,
    assentoDoBigBlind: bigBlind.assento,
    vezDe: null,
    apostaDaRua: REGRAS.bigBlind,
    aumentoMinimo: REGRAS.bigBlind,
    maosAbertas: false,
    fichasDeQuemSaiu: [],
    jogadores: mesa.jogadores.map((jogador) => ({
      ...jogador,
      ...FORA_DA_MAO,
      situacao: podeReceberCartas(jogador) ? 'jogando' : 'fora',
    })),
  };
  const comSmallBlind = colocarFichas(mesaPronta, smallBlind.id, REGRAS.smallBlind, 'smallBlind');
  return colocarFichas(comSmallBlind, bigBlind.id, REGRAS.bigBlind, 'bigBlind');
}

// ---------------------------------------------------------------------------
// Jogadas de quem está na vez
// ---------------------------------------------------------------------------

export function jogar(mesa: EstadoDaMesa, jogadorId: string, jogada: Jogada): EstadoDaMesa {
  const opcoes = opcoesDaVez(mesa, jogadorId);
  if (!opcoes) throw new JogadaInvalida('Ainda não é a sua vez.');
  const { assento } = encontrarJogador(mesa, jogadorId);
  return passarAVez(aplicarJogada(mesa, jogadorId, jogada, opcoes), assento);
}

function aplicarJogada(mesa: EstadoDaMesa, jogadorId: string, jogada: Jogada, { valorParaPagar, aumento }: OpcoesDaVez): EstadoDaMesa {
  const jogador = encontrarJogador(mesa, jogadorId);
  switch (jogada.tipo) {
    case 'desistir':
      // As cartas vão para o monte: nem o dono volta a vê-las.
      return trocarJogador(mesa, {
        ...jogador,
        cartas: [],
        situacao: 'desistiu',
        ultimaAcao: { tipo: 'desistiu', valor: jogador.apostaDaRua },
      });
    case 'passar':
      if (valorParaPagar > 0) throw new JogadaInvalida(`Para continuar, você precisa pagar ${valorParaPagar}.`);
      return trocarJogador(mesa, { ...jogador, jaRespondeu: true, ultimaAcao: { tipo: 'passou', valor: jogador.apostaDaRua } });
    case 'pagar': {
      if (valorParaPagar === 0) throw new JogadaInvalida('Não há nada para pagar: dá para passar.');
      return marcarResposta(colocarFichas(mesa, jogadorId, valorParaPagar, 'pagou'), jogadorId);
    }
    case 'aumentar':
      return aumentarAposta(mesa, jogador, jogada.para, aumento);
  }
}

function aumentarAposta(mesa: EstadoDaMesa, jogador: Jogador, para: number, aumento: OpcoesDaVez['aumento']): EstadoDaMesa {
  if (!aumento) throw new JogadaInvalida('Agora só dá para pagar ou desistir.');
  if (!Number.isInteger(para) || para < aumento.minimo || para > aumento.maximo) {
    throw new JogadaInvalida(`A aposta vai de ${aumento.minimo} a ${aumento.maximo}.`);
  }
  const tamanhoDoAumento = para - mesa.apostaDaRua;
  const foiCompleto = tamanhoDoAumento >= mesa.aumentoMinimo;
  const mesaComFichas = colocarFichas(mesa, jogador.id, para - jogador.apostaDaRua, mesa.apostaDaRua === 0 ? 'apostou' : 'aumentou');
  const mesaComAumento: EstadoDaMesa = {
    ...mesaComFichas,
    apostaDaRua: para,
    aumentoMinimo: foiCompleto ? tamanhoDoAumento : mesa.aumentoMinimo,
    // Um all-in menor que o aumento mínimo não reabre as apostas para quem já tinha respondido.
    jogadores: foiCompleto ? mesaComFichas.jogadores.map((outro) => ({ ...outro, jaRespondeu: false })) : mesaComFichas.jogadores,
  };
  return marcarResposta(mesaComAumento, jogador.id);
}

/** Quem deixa o tempo acabar passa, se puder; se tiver que pagar, desiste. */
export function encerrarVezPorTempo(mesa: EstadoDaMesa): { mesa: EstadoDaMesa; jogada: Jogada } | null {
  const opcoes = mesa.vezDe ? opcoesDaVez(mesa, mesa.vezDe) : null;
  if (!opcoes) return null;
  const jogada: Jogada = { tipo: opcoes.valorParaPagar === 0 ? 'passar' : 'desistir' };
  return { mesa: jogar(mesa, mesa.vezDe!, jogada), jogada };
}

/** Tira do monte e põe na frente da pessoa. Quem não cobre o valor entra com tudo o que tem. */
function colocarFichas(mesa: EstadoDaMesa, jogadorId: string, valor: number, tipo: UltimaAcao['tipo']): EstadoDaMesa {
  const jogador = encontrarJogador(mesa, jogadorId);
  const colocadas = Math.min(valor, jogador.fichas);
  const ficouSemFichas = colocadas === jogador.fichas;
  const apostaDaRua = jogador.apostaDaRua + colocadas;
  return trocarJogador(mesa, {
    ...jogador,
    fichas: jogador.fichas - colocadas,
    apostaDaRua,
    apostaDaMao: jogador.apostaDaMao + colocadas,
    situacao: ficouSemFichas ? 'allIn' : 'jogando',
    ultimaAcao: { tipo: ficouSemFichas ? 'allIn' : tipo, valor: apostaDaRua },
  });
}

function marcarResposta(mesa: EstadoDaMesa, jogadorId: string): EstadoDaMesa {
  return trocarJogador(mesa, { ...encontrarJogador(mesa, jogadorId), jaRespondeu: true });
}

// ---------------------------------------------------------------------------
// Andamento das apostas
// ---------------------------------------------------------------------------

function passarAVez(mesa: EstadoDaMesa, depoisDoAssento: number): EstadoDaMesa {
  if (mesa.jogadores.filter(disputaOPote).length <= 1) return encerrarSemMostrar(mesa);

  const quantosPodemApostar = mesa.jogadores.filter((jogador) => jogador.situacao === 'jogando').length;
  const precisaFalar = (jogador: Jogador): boolean => {
    if (jogador.situacao !== 'jogando') return false;
    if (quantosPodemApostar > 1) return !jogador.jaRespondeu || jogador.apostaDaRua < mesa.apostaDaRua;
    // Só sobrou uma pessoa com fichas: ela só fala se alguém apostou mais do que ela.
    return mesa.jogadores.some((outro) => disputaOPote(outro) && outro.apostaDaRua > jogador.apostaDaRua);
  };
  const proximo = ordenarDepoisDe(mesa.jogadores, depoisDoAssento).find(precisaFalar);
  return proximo ? { ...mesa, fase: 'apostas', vezDe: proximo.id } : fecharRua(mesa);
}

/** Todo mundo respondeu: as fichas vão para o centro e o dealer segue. */
function fecharRua(mesa: EstadoDaMesa): EstadoDaMesa {
  const mesaAcertada = devolverExcesso(mesa);
  const acabaramAsApostas = mesaAcertada.jogadores.filter((jogador) => jogador.situacao === 'jogando').length <= 1;
  const mesaRecolhida: EstadoDaMesa = {
    ...mesaAcertada,
    vezDe: null,
    apostaDaRua: 0,
    aumentoMinimo: REGRAS.bigBlind,
    maosAbertas: acabaramAsApostas,
    jogadores: mesaAcertada.jogadores.map((jogador) => ({
      ...jogador,
      apostaDaRua: 0,
      jaRespondeu: false,
      ultimaAcao: jogador.situacao === 'jogando' ? null : jogador.ultimaAcao,
    })),
  };
  const proximaRua = RUAS[RUAS.indexOf(mesa.rua) + 1];
  return proximaRua ? { ...mesaRecolhida, fase: 'comunitarias', rua: proximaRua } : { ...mesaRecolhida, fase: 'mostra' };
}

/** A parte de uma aposta que ninguém conseguiu cobrir volta para o dono. */
function devolverExcesso(mesa: EstadoDaMesa): EstadoDaMesa {
  const [maior] = mesa.jogadores.filter(disputaOPote).sort((primeiro, segundo) => segundo.apostaDaMao - primeiro.apostaDaMao);
  if (!maior) return mesa;
  const apostasDosOutros = mesa.jogadores.filter((jogador) => jogador.id !== maior.id).map((jogador) => jogador.apostaDaMao);
  const excesso = maior.apostaDaMao - Math.max(0, ...apostasDosOutros, ...mesa.fichasDeQuemSaiu);
  if (excesso <= 0) return mesa;
  return trocarJogador(mesa, {
    ...maior,
    fichas: maior.fichas + excesso,
    apostaDaRua: maior.apostaDaRua - excesso,
    apostaDaMao: maior.apostaDaMao - excesso,
    situacao: 'jogando',
  });
}

// ---------------------------------------------------------------------------
// Passos automáticos: entregar, virar, mostrar e pagar
// ---------------------------------------------------------------------------

/**
 * Dá um passo automático por chamada (uma carta, uma virada, um pagamento), para que quem
 * controla o ritmo possa esperar a animação terminar. Nas fases em que a mesa espera por
 * alguém ("espera" e "apostas"), devolve a mesa sem mudanças.
 */
export function avancarMesa(mesa: EstadoDaMesa): EstadoDaMesa {
  switch (mesa.fase) {
    case 'entrega':
      return entregarProximaCarta(mesa);
    case 'comunitarias':
      return virarProximaComunitaria(mesa);
    case 'mostra':
      return mesa.maosAbertas ? pagarPotes(mesa) : { ...mesa, maosAbertas: true };
    case 'pagamento':
      return prepararProximaMao(mesa);
    default:
      return mesa;
  }
}

/** Uma carta por pessoa, em duas voltas, começando à esquerda do botão. */
function entregarProximaCarta(mesa: EstadoDaMesa): EstadoDaMesa {
  const participantes = ordenarDepoisDe(mesa.jogadores.filter(disputaOPote), mesa.assentoDoBotao!);
  const quemRecebe = participantes.find((jogador) => jogador.cartas.length < 1) ?? participantes.find((jogador) => jogador.cartas.length < 2);
  // Pode não faltar ninguém: quem receberia a última carta acabou de levantar.
  if (!quemRecebe) return passarAVez(mesa, mesa.assentoDoBigBlind!);

  const { carta, baralho } = tirarCarta(mesa);
  const mesaComCarta = trocarJogador({ ...mesa, baralho }, { ...quemRecebe, cartas: [...quemRecebe.cartas, carta] });
  const todosReceberam = mesaComCarta.jogadores.filter(disputaOPote).every((jogador) => jogador.cartas.length === 2);
  return todosReceberam ? passarAVez(mesaComCarta, mesa.assentoDoBigBlind!) : mesaComCarta;
}

function virarProximaComunitaria(mesa: EstadoDaMesa): EstadoDaMesa {
  const { carta, baralho } = tirarCarta(mesa);
  const mesaComCarta: EstadoDaMesa = { ...mesa, baralho, comunitarias: [...mesa.comunitarias, carta] };
  if (mesaComCarta.comunitarias.length < COMUNITARIAS_ATE_A_RUA[mesa.rua]) return mesaComCarta;
  if (!mesa.maosAbertas) return passarAVez(mesaComCarta, mesa.assentoDoBotao!);
  // Sem mais apostas, o dealer vira o resto das cartas direto.
  const proximaRua = RUAS[RUAS.indexOf(mesa.rua) + 1];
  return proximaRua ? { ...mesaComCarta, rua: proximaRua } : { ...mesaComCarta, fase: 'mostra' };
}

/** Todos os outros desistiram: quem ficou leva o pote sem precisar mostrar nada. */
function encerrarSemMostrar(mesa: EstadoDaMesa): EstadoDaMesa {
  const mesaAcertada = devolverExcesso(mesa);
  const vencedor = mesaAcertada.jogadores.find(disputaOPote);
  const ganhos = new Map(vencedor ? [[vencedor.id, calcularPote(mesaAcertada)]] : []);
  return distribuirGanhos({ ...mesaAcertada, maosAbertas: false }, ganhos, new Map());
}

function pagarPotes(mesa: EstadoDaMesa): EstadoDaMesa {
  const combinacoes = new Map(
    mesa.jogadores.filter(disputaOPote).map((jogador) => [jogador.id, melhorCombinacao([...jogador.cartas, ...mesa.comunitarias])!]),
  );
  const ganhos = new Map<string, number>();
  for (const pote of listarPotes(mesa)) {
    for (const [jogadorId, valor] of dividirPote(mesa, pote, combinacoes)) ganhos.set(jogadorId, (ganhos.get(jogadorId) ?? 0) + valor);
  }
  return distribuirGanhos(mesa, ganhos, combinacoes);
}

export function listarPotes(mesa: EstadoDaMesa): Pote[] {
  return calcularPotes([
    ...mesa.jogadores.map((jogador) => ({ jogadorId: jogador.id, valor: jogador.apostaDaMao, concorre: disputaOPote(jogador) })),
    ...mesa.fichasDeQuemSaiu.map((valor) => ({ jogadorId: null, valor, concorre: false })),
  ]);
}

/** No empate o pote é dividido; as fichas que sobram vão para quem está logo depois do botão. */
function dividirPote(mesa: EstadoDaMesa, pote: Pote, combinacoes: ReadonlyMap<string, Combinacao>): [string, number][] {
  const concorrentes = ordenarDepoisDe(mesa.jogadores, mesa.assentoDoBotao!).filter((jogador) => pote.concorrentes.includes(jogador.id));
  const melhor = concorrentes.map((jogador) => combinacoes.get(jogador.id)!).reduce((atual, outra) => (compararCombinacoes(outra, atual) > 0 ? outra : atual));
  const vencedores = concorrentes.filter((jogador) => compararCombinacoes(combinacoes.get(jogador.id)!, melhor) === 0);
  const parte = Math.floor(pote.valor / vencedores.length);
  const sobra = pote.valor % vencedores.length;
  return vencedores.map((vencedor, posicao) => [vencedor.id, parte + (posicao < sobra ? 1 : 0)]);
}

function distribuirGanhos(mesa: EstadoDaMesa, ganhos: ReadonlyMap<string, number>, combinacoes: ReadonlyMap<string, Combinacao>): EstadoDaMesa {
  const jogadores = mesa.jogadores.map((jogador) => {
    if (jogador.situacao === 'fora') return jogador;
    const ganhou = ganhos.get(jogador.id) ?? 0;
    const lucro = ganhou - jogador.apostaDaMao;
    return {
      ...jogador,
      fichas: jogador.fichas + ganhou,
      desfecho: { ganhou, lucro, combinacao: combinacoes.get(jogador.id) ?? null },
      estatisticas: {
        ...jogador.estatisticas,
        lucro: jogador.estatisticas.lucro + lucro,
        maosJogadas: jogador.estatisticas.maosJogadas + 1,
        maosGanhas: jogador.estatisticas.maosGanhas + (ganhou > 0 ? 1 : 0),
        maiorPote: Math.max(jogador.estatisticas.maiorPote, ganhou),
      },
    };
  });
  return { ...mesa, fase: 'pagamento', vezDe: null, jogadores };
}

function prepararProximaMao(mesa: EstadoDaMesa): EstadoDaMesa {
  return {
    ...mesa,
    fase: 'espera',
    rua: 'preFlop',
    baralho: [],
    comunitarias: [],
    vezDe: null,
    apostaDaRua: 0,
    maosAbertas: false,
    fichasDeQuemSaiu: [],
    jogadores: mesa.jogadores.map((jogador) =>
      ajustarBarril({ ...jogador, ...FORA_DA_MAO, fichas: jogador.fichas + jogador.fichasGuardadas, fichasGuardadas: 0 }),
    ),
  };
}

/** Quem quebra ganha a recarga e o barril; só tira o barril quem volta ao que tinha no começo. */
function ajustarBarril(jogador: Jogador): Jogador {
  if (jogador.fichas === 0) {
    return {
      ...jogador,
      fichas: REGRAS.fichasDaRecarga,
      usaBarril: true,
      estatisticas: { ...jogador.estatisticas, recargas: jogador.estatisticas.recargas + 1 },
    };
  }
  const seRecuperou = jogador.usaBarril && jogador.fichas >= REGRAS.fichasIniciais;
  return seRecuperou ? { ...jogador, usaBarril: false } : jogador;
}

// ---------------------------------------------------------------------------
// Fichas entre amigos
// ---------------------------------------------------------------------------

/** Ninguém mexe nas fichas em jogo: quem está na mão não manda, e quem recebe só usa na próxima. */
export function mandarFichas(mesa: EstadoDaMesa, remetenteId: string, destinatarioId: string, valor: number): EstadoDaMesa {
  const remetente = encontrarJogador(mesa, remetenteId);
  const destinatario = encontrarJogador(mesa, destinatarioId);
  if (remetenteId === destinatarioId) throw new JogadaInvalida('Escolha outra pessoa para receber as fichas.');
  if (!Number.isInteger(valor) || valor <= 0) throw new JogadaInvalida('Escolha quantas fichas mandar.');
  if (estaNaMao(mesa, remetente)) throw new JogadaInvalida('Espere a mão acabar para mandar fichas.');
  // Sem esta trava, daria para doar a recarga inteira, quebrar de novo e criar fichas do nada.
  if (remetente.usaBarril) throw new JogadaInvalida('Quem está de barril não pode mandar fichas.');
  if (remetente.fichas - valor < REGRAS.bigBlind) {
    throw new JogadaInvalida(`Guarde pelo menos ${REGRAS.bigBlind} fichas para a próxima mão.`);
  }
  const mesaSemAsFichas = trocarJogador(mesa, { ...remetente, fichas: remetente.fichas - valor });
  const ondeCaem = estaNaMao(mesa, destinatario)
    ? { fichasGuardadas: destinatario.fichasGuardadas + valor }
    : { fichas: destinatario.fichas + valor };
  return trocarJogador(mesaSemAsFichas, { ...destinatario, ...ondeCaem });
}

export function estaNaMao(mesa: Pick<EstadoDaMesa, 'fase'>, jogador: Pick<Jogador, 'situacao'>): boolean {
  return maoEmAndamento(mesa) && disputaOPote(jogador);
}

// ---------------------------------------------------------------------------
// Peças internas
// ---------------------------------------------------------------------------

function tirarCarta(mesa: EstadoDaMesa): { carta: Carta; baralho: Carta[] } {
  const [carta, ...baralho] = mesa.baralho;
  if (!carta) throw new Error('O baralho acabou no meio da mão.');
  return { carta, baralho };
}

function trocarJogador(mesa: EstadoDaMesa, jogadorNovo: Jogador): EstadoDaMesa {
  return {
    ...mesa,
    jogadores: mesa.jogadores.map((jogador) => (jogador.id === jogadorNovo.id ? jogadorNovo : jogador)),
  };
}

const somar = (valores: readonly number[]): number => valores.reduce((soma, valor) => soma + valor, 0);
