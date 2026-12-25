import {
  avancarMesa,
  comecarMao,
  criarBaralho,
  criarMesa,
  encontrarJogador,
  jogar,
  sentarJogador,
  type Aparencia,
  type Carta,
  type EstadoDaMesa,
  type FaseDaMao,
  type Jogada,
  type Naipe,
  type Sorteio,
  type Valor,
} from '../src';

export const APARENCIA_QUALQUER: Aparencia = {
  rosto: 'calejado',
  tomDePele: '#d59f7a',
  cabelo: 'curto',
  corDoCabelo: '#1d1613',
  barba: 'bigode',
  roupa: 'colete',
  corDaRoupa: '#6e2620',
  chapeu: 'vaqueiro',
  corDoChapeu: '#4a2f1d',
  acessorio: 'nenhum',
};

/** Sequência sempre igual para a mesma semente: os testes não dependem da sorte. */
export function sorteioPrevisivel(semente: number): Sorteio {
  let estado = semente;
  return () => {
    estado = (Math.imul(estado, 1664525) + 1013904223) >>> 0;
    return estado / 2 ** 32;
  };
}

const NAIPE_DA_LETRA: Record<string, Naipe> = { c: 'copas', o: 'ouros', e: 'espadas', p: 'paus' };

/** "Ac 10p" vira ás de copas e dez de paus. */
export function cartas(texto: string): Carta[] {
  return texto.split(' ').map((codigo) => ({
    id: `teste-${codigo}`,
    valor: codigo.slice(0, -1) as Valor,
    naipe: NAIPE_DA_LETRA[codigo.slice(-1)]!,
  }));
}

/**
 * Senta as pessoas na ordem em que aparecem, com as fichas pedidas. As cadeiras são ocupadas
 * em 2, 0, 4, 1 e 3; portanto, com ana, beto e caio, o jogo anda beto → ana → caio.
 */
export function mesaCom(fichas: Record<string, number>): EstadoDaMesa {
  return Object.entries(fichas).reduce((mesa, [nome, quantidade]) => {
    const mesaComPessoa = sentarJogador(mesa, { id: nome, nome, aparencia: APARENCIA_QUALQUER });
    return {
      ...mesaComPessoa,
      jogadores: mesaComPessoa.jogadores.map((jogador) => (jogador.id === nome ? { ...jogador, fichas: quantidade } : jogador)),
    };
  }, criarMesa());
}

interface MaoCombinada {
  /** Quem fica com o botão. */
  botao: string;
  /** Duas cartas de cada um. */
  maos?: Record<string, string>;
  comunitarias?: string;
}

/** Começa uma mão com o botão e as cartas escolhidos e para quando alguém precisa falar. */
export function comecarCom(fichas: Record<string, number>, { botao, maos = {}, comunitarias = '' }: MaoCombinada): EstadoDaMesa {
  const mesa = mesaCom(fichas);
  const { assento } = encontrarJogador(mesa, botao);
  // O botão anda uma cadeira ao começar, então ele parte da cadeira anterior à escolhida.
  const mesaIniciada = comecarMao({ ...mesa, mao: 1, assentoDoBotao: (assento + 4) % 5 }, sorteioPrevisivel(11));
  return avancarAte(combinarCartas(mesaIniciada, maos, comunitarias), 'apostas', 'mostra', 'pagamento');
}

/** Arruma o baralho para cada pessoa receber o que o teste pediu. */
function combinarCartas(mesa: EstadoDaMesa, maos: Record<string, string>, comunitarias: string): EstadoDaMesa {
  const ordem: Carta[] = [];
  const usadas = [...Object.values(maos), comunitarias].filter(Boolean).flatMap(cartas);
  const livres = criarBaralho(sorteioPrevisivel(3)).filter((carta) => !usadas.some((usada) => usada.valor === carta.valor && usada.naipe === carta.naipe));
  let mesaDeEnsaio = { ...mesa, baralho: livres };
  while (mesaDeEnsaio.fase === 'entrega') {
    const antes = mesaDeEnsaio;
    mesaDeEnsaio = avancarMesa(antes);
    const quemRecebeu = mesaDeEnsaio.jogadores.find((jogador) => jogador.cartas.length > encontrarJogador(antes, jogador.id).cartas.length)!;
    const pedidas = maos[quemRecebeu.id] ? cartas(maos[quemRecebeu.id]!) : [];
    ordem.push(pedidas[quemRecebeu.cartas.length - 1] ?? livres.pop()!);
  }
  return { ...mesa, baralho: [...ordem, ...(comunitarias ? cartas(comunitarias) : []), ...livres] };
}

/** Avança os passos automáticos até uma das fases pedidas. */
export function avancarAte(mesa: EstadoDaMesa, ...fases: FaseDaMao[]): EstadoDaMesa {
  let atual = mesa;
  for (let passo = 0; passo < 60; passo++) {
    if (fases.includes(atual.fase)) return atual;
    atual = avancarMesa(atual);
  }
  throw new Error(`A mesa ficou parada em "${atual.fase}".`);
}

type JogadaCurta = 'desistir' | 'passar' | 'pagar' | number;

/** Faz as jogadas em ordem, conferindo de quem é a vez; um número significa "aumentar para". */
export function jogarEmOrdem(mesa: EstadoDaMesa, ...jogadas: [string, JogadaCurta][]): EstadoDaMesa {
  return jogadas.reduce((atual, [quem, curta]) => {
    const pronta = avancarAte(atual, 'apostas', 'pagamento');
    if (pronta.vezDe !== quem) throw new Error(`Era a vez de ${pronta.vezDe}, não de ${quem}.`);
    const jogada: Jogada = typeof curta === 'number' ? { tipo: 'aumentar', para: curta } : { tipo: curta };
    return jogar(pronta, quem, jogada);
  }, mesa);
}
