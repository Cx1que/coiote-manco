import { DESCANSO_DAS_PROVOCACOES, REGRAS, type MesaPublica } from '@coiote/compartilhado';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MINUTOS_COM_CADEIRA_GUARDADA, MesaAoVivo } from '../src/MesaAoVivo';
import { AbaDeTeste, sorteioPrevisivel } from './apoio';

const SEGUNDO = 1000;
const MINUTO = 60 * SEGUNDO;

let aoEsvaziar: ReturnType<typeof vi.fn<() => void>>;
let mesaAoVivo: MesaAoVivo;

beforeEach(() => {
  vi.useFakeTimers();
  aoEsvaziar = vi.fn<() => void>();
  mesaAoVivo = new MesaAoVivo('coiote-1234', sorteioPrevisivel(5), aoEsvaziar);
});

afterEach(() => {
  mesaAoVivo.encerrar();
  vi.useRealTimers();
});

const novaAba = () => new AbaDeTeste(mesaAoVivo);
const sentarTodos = (...nomes: string[]): AbaDeTeste[] => nomes.map((nome) => novaAba().chegar().sentar(nome));

/** Avança o relógio aos poucos até a mesa chegar na situação esperada. */
function esperarAte(aba: AbaDeTeste, condicao: () => boolean, limite = 3 * MINUTO): void {
  for (let decorrido = 0; decorrido < limite; decorrido += 50) {
    if (condicao()) return;
    vi.advanceTimersByTime(50);
  }
  throw new Error(`A mesa ficou parada na fase "${aba.mesa.fase}".`);
}

const quemEstaNaVez = (abas: AbaDeTeste[]): AbaDeTeste | undefined => abas.find((aba) => aba.mesa.vezDe === aba.jogadorId);

/** Espera o dealer entregar as cartas e devolve quem fala primeiro. */
function chegarNaPrimeiraVez(abas: AbaDeTeste[]): AbaDeTeste {
  esperarAte(abas[0]!, () => abas[0]!.mesa.fase === 'apostas');
  return quemEstaNaVez(abas)!;
}

describe('esperar gente', () => {
  it('só entrega as cartas quando a segunda pessoa senta', () => {
    const [ana] = sentarTodos('Ana');
    vi.advanceTimersByTime(MINUTO);
    expect(ana!.mesa.fase).toBe('espera');
    sentarTodos('Beto');
    vi.advanceTimersByTime(3 * SEGUNDO);
    expect(ana!.mesa.fase).toBe('entrega');
  });

  it('quem chega com a mão em andamento assiste e entra na próxima', () => {
    const abas = sentarTodos('Ana', 'Beto');
    chegarNaPrimeiraVez(abas);
    const [caio] = sentarTodos('Caio');
    expect(caio!.eu).toMatchObject({ situacao: 'fora', cartas: [] });
    esperarAte(caio!, () => {
      if (caio!.mesa.mao === 2 && caio!.mesa.fase === 'apostas') return true;
      quemEstaNaVez(abas)?.jogar({ tipo: 'desistir' });
      return false;
    });
    expect(caio!.eu.situacao).toBe('jogando');
    expect(caio!.eu.cartas).toHaveLength(2);
  });

  it('depois de começar, segue com duas pessoas e para com uma', () => {
    const abas = sentarTodos('Ana', 'Beto', 'Caio');
    chegarNaPrimeiraVez(abas);
    mesaAoVivo.levantar(abas[2]!.jogadorId);
    esperarAte(abas[0]!, () => {
      if (abas[0]!.mesa.mao === 2 && abas[0]!.mesa.fase === 'apostas') return true;
      quemEstaNaVez(abas)?.jogar({ tipo: 'desistir' });
      return false;
    });
    mesaAoVivo.levantar(abas[1]!.jogadorId);
    vi.advanceTimersByTime(MINUTO);
    expect(abas[0]!.mesa).toMatchObject({ fase: 'espera', mao: 2 });
  });

  it('recusa a sexta pessoa', () => {
    sentarTodos('Ana', 'Beto', 'Caio', 'Duda', 'Eli');
    expect(() => novaAba().chegar().sentar('Fábio')).toThrow('A mesa está cheia.');
  });
});

describe('a mão', () => {
  it('vai das cartas ao pagamento e abre a próxima sozinha', () => {
    const abas = sentarTodos('Ana', 'Beto', 'Caio');
    const [ana] = abas;
    const ruas = new Set<string>();
    esperarAte(ana!, () => {
      if (ana!.mesa.fase === 'apostas') ruas.add(ana!.mesa.rua);
      quemEstaNaVez(abas)?.acompanhar();
      return ana!.mesa.fase === 'pagamento';
    });
    expect([...ruas]).toEqual(['preFlop', 'flop', 'turn', 'river']);
    expect(ana!.mesa.comunitarias).toHaveLength(5);
    expect(ana!.eu.desfecho?.combinacao).not.toBeNull();
    esperarAte(ana!, () => ana!.mesa.fase === 'apostas');
    expect(ana!.mesa.mao).toBe(2);
  });

  it('dá 20 segundos por jogada e depois desiste ou passa pela pessoa', () => {
    const abas = sentarTodos('Ana', 'Beto', 'Caio');
    const daVez = chegarNaPrimeiraVez(abas);
    expect(daVez.mesa.tempoRestante).toBeGreaterThan((REGRAS.segundosPorJogada - 1) * SEGUNDO);
    vi.advanceTimersByTime(REGRAS.segundosPorJogada * SEGUNDO);
    expect(daVez.eu.situacao).toBe('desistiu');
    expect(abas[0]!.doTipo('jogada')).toContainEqual({ tipo: 'jogada', jogadorId: daVez.jogadorId, jogada: 'desistir' });
    expect(quemEstaNaVez(abas)).toBeDefined();
  });

  it('com todos all-in, abre as mãos e vira o resto das cartas com suspense', () => {
    const abas = sentarTodos('Ana', 'Beto', 'Caio');
    chegarNaPrimeiraVez(abas);
    esperarAte(abas[0]!, () => {
      const daVez = quemEstaNaVez(abas);
      const aumento = daVez?.mesa.opcoes?.aumento;
      if (daVez) daVez.jogar(aumento ? { tipo: 'aumentar', para: aumento.maximo } : { tipo: 'pagar' });
      return abas[0]!.mesa.maosAbertas;
    });
    expect(abas[0]!.mesa.comunitarias).toHaveLength(0);
    expect(abas[0]!.mesa.jogadores.every((jogador) => jogador.cartas.every(({ face }) => face !== null))).toBe(true);
    const comecou = Date.now();
    esperarAte(abas[0]!, () => abas[0]!.mesa.comunitarias.length === 5);
    expect(Date.now() - comecou).toBeGreaterThan(4 * SEGUNDO);
    esperarAte(abas[0]!, () => abas[0]!.mesa.fase === 'pagamento');
    expect(abas[0]!.mesa.jogadores.reduce((soma, jogador) => soma + jogador.fichas, 0)).toBe(3000);
  });

  it('explica a recusa só para quem tentou', () => {
    const abas = sentarTodos('Ana', 'Beto', 'Caio');
    const daVez = chegarNaPrimeiraVez(abas);
    const intrometido = abas.find((aba) => aba !== daVez)!;
    intrometido.jogar({ tipo: 'pagar' });
    daVez.jogar({ tipo: 'passar' });
    expect(intrometido.doTipo('recusa')).toEqual([{ tipo: 'recusa', motivo: 'Ainda não é a sua vez.' }]);
    expect(daVez.doTipo('recusa')).toEqual([{ tipo: 'recusa', motivo: 'Para continuar, você precisa pagar 20.' }]);
  });
});

describe('cair, voltar e levantar', () => {
  it('guarda a cadeira e devolve para quem tem a chave', () => {
    const [ana, beto] = sentarTodos('Ana', 'Beto', 'Caio');
    mesaAoVivo.sair(ana!);
    expect(beto!.mesa.jogadores.find((jogador) => jogador.nome === 'Ana')?.conectado).toBe(false);
    const anaDeVolta = novaAba().chegar(ana!.chave);
    expect(anaDeVolta.jogadorId).toBe(ana!.jogadorId);
    expect(anaDeVolta.eu.conectado).toBe(true);
  });

  it('libera a cadeira depois de alguns minutos', () => {
    const [ana, beto] = sentarTodos('Ana', 'Beto', 'Caio');
    mesaAoVivo.sair(ana!);
    vi.advanceTimersByTime(MINUTOS_COM_CADEIRA_GUARDADA * MINUTO);
    expect(beto!.mesa.jogadores.map((jogador) => jogador.nome).sort()).toEqual(['Beto', 'Caio']);
    expect(novaAba().chegar(ana!.chave).jogadorId).toBe('');
  });

  it('não segura a mesa os 20 segundos quando a pessoa da vez cai', () => {
    const abas = sentarTodos('Ana', 'Beto', 'Caio', 'Duda');
    const daVez = chegarNaPrimeiraVez(abas);
    const outra = abas.find((aba) => aba !== daVez)!;
    mesaAoVivo.sair(daVez);
    vi.advanceTimersByTime(4 * SEGUNDO);
    expect(outra.mesa.vezDe).not.toBe(daVez.jogadorId);
  });

  it('deixa a vez com quem caiu e voltou depressa', () => {
    const abas = sentarTodos('Ana', 'Beto', 'Caio', 'Duda');
    const daVez = chegarNaPrimeiraVez(abas);
    mesaAoVivo.sair(daVez);
    vi.advanceTimersByTime(2 * SEGUNDO);
    const deVolta = novaAba().chegar(daVez.chave, true);
    vi.advanceTimersByTime(10 * SEGUNDO);
    expect(deVolta.mesa.vezDe).toBe(daVez.jogadorId);
    deVolta.acompanhar();
    expect(deVolta.eu.ultimaAcao?.tipo).toBe('pagou');
  });

  it('não distribui cartas para quem está sem conexão', () => {
    const abas = sentarTodos('Ana', 'Beto', 'Caio', 'Duda');
    mesaAoVivo.sair(abas[3]!);
    chegarNaPrimeiraVez(abas);
    expect(abas[0]!.mesa.jogadores.find((jogador) => jogador.nome === 'Duda')).toMatchObject({ situacao: 'fora', cartas: [] });
  });

  it('passa a vez, com o tempo cheio, quando a pessoa da vez levanta', () => {
    const abas = sentarTodos('Ana', 'Beto', 'Caio', 'Duda');
    const daVez = chegarNaPrimeiraVez(abas);
    const outra = abas.find((aba) => aba !== daVez)!;
    vi.advanceTimersByTime(18 * SEGUNDO);
    mesaAoVivo.levantar(daVez.jogadorId);
    expect(daVez.doTipo('levantou')).toHaveLength(1);
    expect(outra.mesa.fase).toBe('apostas');
    expect(outra.mesa.tempoRestante).toBe(REGRAS.segundosPorJogada * SEGUNDO);
  });

  it('quem levanta fora da vez não dá tempo extra a quem está pensando', () => {
    const abas = sentarTodos('Ana', 'Beto', 'Caio', 'Duda');
    const daVez = chegarNaPrimeiraVez(abas);
    vi.advanceTimersByTime(15 * SEGUNDO);
    mesaAoVivo.levantar(abas.find((aba) => aba !== daVez)!.jogadorId);
    expect(daVez.mesa.tempoRestante).toBeLessThan(6 * SEGUNDO);
  });

  it('a mesma aba retoma a cadeira; outra aba do navegador vira outra pessoa', () => {
    const [ana] = sentarTodos('Ana', 'Beto', 'Caio');
    expect(novaAba().chegar(ana!.chave, false).jogadorId).toBe('');
    expect(ana!.foiTrocada).toBe(false);

    const abaRecarregada = novaAba().chegar(ana!.chave, true);
    expect(abaRecarregada.jogadorId).toBe(ana!.jogadorId);
    expect(ana!.foiTrocada).toBe(true);
    // A aba antiga fecha depois da troca e não pode derrubar a nova.
    mesaAoVivo.sair(ana!);
    expect(abaRecarregada.eu.conectado).toBe(true);
  });

  it('termina a mão mesmo se todo mundo for embora, e depois fecha', () => {
    const abas = sentarTodos('Ana', 'Beto', 'Caio');
    chegarNaPrimeiraVez(abas);
    abas.forEach((aba) => mesaAoVivo.sair(aba));
    expect(aoEsvaziar).not.toHaveBeenCalled();
    vi.advanceTimersByTime(MINUTOS_COM_CADEIRA_GUARDADA * MINUTO);
    expect(aoEsvaziar).toHaveBeenCalledOnce();
  });

  it('fecha a mesa quando a última pessoa sai sem ter sentado', () => {
    const visitante = novaAba().chegar();
    mesaAoVivo.sair(visitante);
    expect(aoEsvaziar).toHaveBeenCalledOnce();
  });
});

describe('provocações', () => {
  it('chegam para os outros, não para quem fez', () => {
    const [ana, beto, caio] = sentarTodos('Ana', 'Beto', 'Caio');
    ana!.fazer({ tipo: 'tomate', alvoId: beto!.jogadorId });
    const esperado = { tipo: 'tomate', jogadorId: ana!.jogadorId, alvoId: beto!.jogadorId };
    expect(beto!.doTipo('tomate')).toEqual([esperado]);
    expect(caio!.doTipo('tomate')).toEqual([esperado]);
    expect(ana!.doTipo('tomate')).toEqual([]);
  });

  it('precisam de um descanso entre uma e outra', () => {
    const [ana, beto] = sentarTodos('Ana', 'Beto', 'Caio');
    const jogarTomate = () => ana!.fazer({ tipo: 'tomate', alvoId: beto!.jogadorId });
    for (let tentativa = 0; tentativa < 10; tentativa++) jogarTomate();
    expect(beto!.doTipo('tomate')).toHaveLength(1);
    vi.advanceTimersByTime(DESCANSO_DAS_PROVOCACOES.tomate);
    jogarTomate();
    expect(beto!.doTipo('tomate')).toHaveLength(2);
  });

  it('não acertam quem não existe nem a própria pessoa', () => {
    const [ana, beto] = sentarTodos('Ana', 'Beto', 'Caio');
    ana!.fazer({ tipo: 'tomate', alvoId: 'fantasma' });
    ana!.fazer({ tipo: 'brinde', alvoId: ana!.jogadorId });
    expect(beto!.doTipo('tomate')).toEqual([]);
    expect(beto!.doTipo('brinde')).toEqual([]);
  });
});

describe('segredos', () => {
  /** Joga algumas mãos, com gente pagando, aumentando e desistindo. */
  function jogarMaos(abas: AbaDeTeste[], quantidade: number): void {
    let vezes = 0;
    esperarAte(abas[0]!, () => {
      const daVez = quemEstaNaVez(abas);
      if (daVez) {
        vezes++;
        if (vezes % 7 === 0) daVez.jogar({ tipo: 'desistir' });
        else if (vezes % 5 === 0 && daVez.mesa.opcoes?.aumento) daVez.jogar({ tipo: 'aumentar', para: daVez.mesa.opcoes.aumento.minimo });
        else daVez.acompanhar();
      }
      return abas[0]!.mesa.mao > quantidade;
    }, 10 * MINUTO);
  }

  /** Faces que chegaram de outras pessoas antes da hora de mostrar. */
  const espiadas = (mesas: MesaPublica[], quemVe: string) =>
    mesas
      .filter((mesa) => !mesa.maosAbertas)
      .flatMap((mesa) => mesa.jogadores.filter(({ id }) => id !== quemVe).flatMap(({ cartas }) => cartas))
      .filter(({ face }) => face !== null);

  it('durante as apostas, cada pessoa recebe só as próprias cartas e as comunitárias', () => {
    const plateia = novaAba().chegar();
    const abas = sentarTodos('Ana', 'Beto', 'Caio', 'Duda');
    jogarMaos(abas, 6);
    for (const aba of [...abas, plateia]) {
      const mesas = aba.doTipo('mesa').map(({ mesa }) => mesa);
      const escondidas = mesas.flatMap((mesa) => mesa.jogadores.flatMap(({ cartas }) => cartas)).filter(({ face }) => face === null);
      expect(mesas.length).toBeGreaterThan(100);
      expect(escondidas.length).toBeGreaterThan(200);
      expect(espiadas(mesas, aba.jogadorId)).toEqual([]);
    }
    const minhas = abas[0]!.doTipo('mesa').flatMap(({ mesa }) => mesa.jogadores.find(({ id }) => id === abas[0]!.jogadorId)?.cartas ?? []);
    expect(minhas.length).toBeGreaterThan(20);
    expect(minhas.every(({ face }) => face !== null)).toBe(true);
  });

  it('na hora de mostrar, abre só a mão de quem ficou', () => {
    const abas = sentarTodos('Ana', 'Beto', 'Caio', 'Duda');
    jogarMaos(abas, 8);
    const abertas = abas[0]!.doTipo('mesa').map(({ mesa }) => mesa).filter((mesa) => mesa.maosAbertas);
    expect(abertas.length).toBeGreaterThan(0);
    for (const mesa of abertas) {
      for (const { situacao, cartas } of mesa.jogadores) expect(cartas).toHaveLength(situacao === 'desistiu' || situacao === 'fora' ? 0 : 2);
      expect(mesa.jogadores.flatMap(({ cartas }) => cartas).every(({ face }) => face !== null)).toBe(true);
    }
  });

  it('quem caiu e voltou enxerga de novo a própria mão, e só ela', () => {
    const abas = sentarTodos('Ana', 'Beto', 'Caio');
    chegarNaPrimeiraVez(abas);
    mesaAoVivo.sair(abas[0]!);
    const anaDeVolta = novaAba().chegar(abas[0]!.chave, true);
    expect(anaDeVolta.eu.cartas.every(({ face }) => face !== null)).toBe(true);
    expect(espiadas([anaDeVolta.mesa], anaDeVolta.jogadorId)).toEqual([]);
  });

  it('nunca manda o baralho ou a chave de outra pessoa', () => {
    const abas = sentarTodos('Ana', 'Beto', 'Caio');
    jogarMaos(abas, 2);
    const tudoQueBetoRecebeu = JSON.stringify(abas[1]!.mensagens);
    expect(tudoQueBetoRecebeu).not.toContain('baralho');
    expect(tudoQueBetoRecebeu).not.toContain(abas[0]!.chave);
    expect(tudoQueBetoRecebeu).toContain(abas[1]!.chave);
  });
});
