import { describe, expect, it } from 'vitest';
import {
  JogadaInvalida,
  REGRAS,
  avancarMesa,
  calcularPote,
  cartasAbertas,
  comecarMao,
  encerrarVezPorTempo,
  encontrarJogador,
  jogar,
  lerAparencia,
  lerCodigo,
  lerNome,
  levantarJogador,
  mandarFichas,
  marcarConexao,
  mostrarMesaPara,
  mudarPerfil,
  opcoesDaVez,
  quantasPessoasFaltam,
  sentarJogador,
  sortearAparencia,
  sortearCodigo,
  type EstadoDaMesa,
  type Jogada,
} from '../src';
import { APARENCIA_QUALQUER, avancarAte, comecarCom, jogarEmOrdem, mesaCom, sorteioPrevisivel } from './apoio';

const TRES_IGUAIS = { ana: 1000, beto: 1000, caio: 1000 };
const fichas = (mesa: EstadoDaMesa) => Object.fromEntries(mesa.jogadores.map((jogador) => [jogador.id, jogador.fichas]));
const lucros = (mesa: EstadoDaMesa) => Object.fromEntries(mesa.jogadores.map((jogador) => [jogador.id, jogador.desfecho?.lucro ?? null]));

describe('começar a mão', () => {
  it('abre com duas pessoas, mas não com uma só', () => {
    expect(quantasPessoasFaltam(mesaCom({ ana: 1000 }))).toBe(1);
    expect(() => comecarMao(mesaCom({ ana: 1000 }), sorteioPrevisivel(1))).toThrow(JogadaInvalida);
    expect(quantasPessoasFaltam(mesaCom({ ana: 1000, beto: 1000 }))).toBe(0);
    expect(comecarMao(mesaCom({ ana: 1000, beto: 1000 }), sorteioPrevisivel(1))).toMatchObject({ fase: 'entrega', mao: 1 });
  });

  it('põe os blinds, dá duas cartas a cada um e chama quem vem depois do big blind', () => {
    const mesa = comecarCom(TRES_IGUAIS, { botao: 'ana' });
    // Com o botão na ana, caio é o small blind, beto é o big blind e ana fala primeiro.
    expect(encontrarJogador(mesa, 'caio')).toMatchObject({ apostaDaRua: 10, ultimaAcao: { tipo: 'smallBlind', valor: 10 } });
    expect(encontrarJogador(mesa, 'beto')).toMatchObject({ apostaDaRua: 20, ultimaAcao: { tipo: 'bigBlind', valor: 20 } });
    expect(mesa).toMatchObject({ fase: 'apostas', rua: 'preFlop', vezDe: 'ana', apostaDaRua: 20 });
    expect(mesa.jogadores.every((jogador) => jogador.cartas.length === 2)).toBe(true);
    expect(calcularPote(mesa)).toBe(30);
  });

  it('anda o botão uma cadeira por mão, pulando quem não pode jogar', () => {
    let mesa: EstadoDaMesa = { ...mesaCom({ ana: 1000, beto: 1000, caio: 1000, duda: 1000 }), mao: 1, assentoDoBotao: 0 };
    mesa = marcarConexao(mesa, 'duda', false);
    const botoes = [1, 2, 3, 4].map(() => {
      mesa = avancarMesa(avancarAte(desistirAteAcabar(comecarMao(mesa, sorteioPrevisivel(5))), 'pagamento'));
      return mesa.jogadores.find((jogador) => jogador.assento === mesa.assentoDoBotao)!.id;
    });
    expect(botoes).toEqual(['ana', 'caio', 'beto', 'ana']);
  });

  it('com duas pessoas, o botão paga o small blind, fala primeiro antes do flop e por último depois', () => {
    const mesa = comecarCom({ ana: 1000, beto: 1000 }, { botao: 'ana' });
    expect(encontrarJogador(mesa, 'ana').ultimaAcao?.tipo).toBe('smallBlind');
    expect(mesa.vezDe).toBe('ana');
    const flop = avancarAte(jogarEmOrdem(mesa, ['ana', 'pagar'], ['beto', 'passar']), 'apostas');
    expect(flop).toMatchObject({ rua: 'flop', vezDe: 'beto' });
    expect(flop.comunitarias).toHaveLength(3);
  });

  it('deixa quem chega no meio da mão esperar a próxima', () => {
    const mesa = sentarJogador(comecarCom(TRES_IGUAIS, { botao: 'ana' }), { id: 'duda', nome: 'duda', aparencia: APARENCIA_QUALQUER });
    expect(encontrarJogador(mesa, 'duda')).toMatchObject({ situacao: 'fora', cartas: [] });
    expect(mesa.vezDe).toBe('ana');
  });
});

/** Todo mundo desiste assim que pode. */
function desistirAteAcabar(mesa: EstadoDaMesa): EstadoDaMesa {
  let atual = avancarAte(mesa, 'apostas');
  while (atual.fase === 'apostas') atual = jogar(atual, atual.vezDe!, { tipo: 'desistir' });
  return atual;
}

describe('apostas', () => {
  it('dá ao big blind a chance de aumentar quando todos só pagam', () => {
    const mesa = jogarEmOrdem(comecarCom(TRES_IGUAIS, { botao: 'ana' }), ['ana', 'pagar'], ['caio', 'pagar']);
    expect(mesa).toMatchObject({ fase: 'apostas', rua: 'preFlop', vezDe: 'beto' });
    expect(opcoesDaVez(mesa, 'beto')).toEqual({ valorParaPagar: 0, aumento: { minimo: 40, maximo: 1000 } });
    expect(jogar(mesa, 'beto', { tipo: 'passar' }).fase).toBe('comunitarias');
  });

  it('percorre as quatro ruas até mostrar as cartas', () => {
    let mesa = jogarEmOrdem(comecarCom(TRES_IGUAIS, { botao: 'ana' }), ['ana', 'pagar'], ['caio', 'pagar'], ['beto', 'passar']);
    for (const [rua, quantidade] of [['flop', 3], ['turn', 4], ['river', 5]] as const) {
      mesa = avancarAte(mesa, 'apostas');
      expect(mesa.rua).toBe(rua);
      expect(mesa.comunitarias).toHaveLength(quantidade);
      mesa = jogarEmOrdem(mesa, ['caio', 'passar'], ['beto', 'passar'], ['ana', 'passar']);
    }
    expect(mesa).toMatchObject({ fase: 'mostra', maosAbertas: false });
    expect(avancarMesa(mesa)).toMatchObject({ fase: 'mostra', maosAbertas: true });
    const mesaPaga = avancarAte(mesa, 'pagamento');
    expect(Object.values(lucros(mesaPaga)).reduce((soma, lucro) => soma! + lucro!, 0)).toBe(0);
  });

  it('exige que o aumento seja pelo menos do tamanho do anterior', () => {
    const mesa = jogarEmOrdem(comecarCom(TRES_IGUAIS, { botao: 'ana' }), ['ana', 100]);
    expect(opcoesDaVez(mesa, 'caio')).toEqual({ valorParaPagar: 90, aumento: { minimo: 180, maximo: 1000 } });
    expect(() => jogar(mesa, 'caio', { tipo: 'aumentar', para: 150 })).toThrow('A aposta vai de 180 a 1000.');
    expect(() => jogar(mesa, 'caio', { tipo: 'aumentar', para: 180.5 })).toThrow(JogadaInvalida);
    expect(() => jogar(mesa, 'caio', { tipo: 'passar' })).toThrow('Para continuar, você precisa pagar 90.');
    expect(jogar(mesa, 'caio', { tipo: 'aumentar', para: 180 })).toMatchObject({ apostaDaRua: 180, aumentoMinimo: 80, vezDe: 'beto' });
  });

  it('um all-in pequeno não reabre as apostas para quem já respondeu', () => {
    const inicio = comecarCom({ ana: 1000, beto: 130, caio: 1000 }, { botao: 'ana' });
    const mesa = jogarEmOrdem(inicio, ['ana', 100], ['caio', 'pagar'], ['beto', 130]);
    expect(encontrarJogador(mesa, 'beto').situacao).toBe('allIn');
    // Ana e caio só completam os 30 que faltam: ninguém pode aumentar de novo.
    expect(opcoesDaVez(mesa, 'ana')).toEqual({ valorParaPagar: 30, aumento: null });
    expect(() => jogar(mesa, 'ana', { tipo: 'aumentar', para: 500 })).toThrow('Agora só dá para pagar ou desistir.');
    const flop = avancarAte(jogarEmOrdem(mesa, ['ana', 'pagar'], ['caio', 'pagar']), 'apostas');
    expect(flop).toMatchObject({ rua: 'flop', vezDe: 'caio' });
  });

  it('não deixa jogar fora da vez nem aumentar contra quem já está all-in', () => {
    const inicio = comecarCom({ ana: 1000, beto: 200 }, { botao: 'ana' });
    expect(() => jogar(inicio, 'beto', { tipo: 'pagar' })).toThrow('Ainda não é a sua vez.');
    const mesa = jogarEmOrdem(inicio, ['ana', 'pagar'], ['beto', 200]);
    expect(opcoesDaVez(mesa, 'ana')).toEqual({ valorParaPagar: 180, aumento: null });
  });

  it('quando o tempo acaba, passa se puder e desiste se tiver que pagar', () => {
    const mesa = comecarCom(TRES_IGUAIS, { botao: 'ana' });
    expect(encerrarVezPorTempo(mesa)?.jogada).toEqual({ tipo: 'desistir' });
    const comOpcao = jogarEmOrdem(mesa, ['ana', 'pagar'], ['caio', 'pagar']);
    expect(encerrarVezPorTempo(comOpcao)?.jogada).toEqual({ tipo: 'passar' });
    expect(encerrarVezPorTempo(mesaCom(TRES_IGUAIS))).toBeNull();
  });
});

describe('fim da mão', () => {
  it('se todos desistem, quem ficou leva o pote sem mostrar as cartas', () => {
    const mesa = jogarEmOrdem(comecarCom(TRES_IGUAIS, { botao: 'ana' }), ['ana', 200], ['caio', 'desistir'], ['beto', 'desistir']);
    expect(mesa).toMatchObject({ fase: 'pagamento', maosAbertas: false });
    // Os 180 que ninguém cobriu voltam para a ana: o que ela ganha de verdade são os blinds.
    expect(encontrarJogador(mesa, 'ana').desfecho).toEqual({ ganhou: 50, lucro: 30, combinacao: null });
    expect(fichas(mesa)).toEqual({ ana: 1030, beto: 980, caio: 990 });
  });

  it('paga a melhor combinação', () => {
    const inicio = comecarCom(TRES_IGUAIS, {
      botao: 'ana',
      maos: { ana: 'Ac Ap', beto: 'Kc Kp', caio: '7c 2p' },
      comunitarias: 'Ko 9e 4c 3o 8p',
    });
    const mesa = avancarAte(
      jogarEmOrdem(inicio, ['ana', 100], ['caio', 'desistir'], ['beto', 'pagar'], ['beto', 200], ['ana', 'pagar'], ['beto', 'passar'], ['ana', 'passar'], ['beto', 'passar'], ['ana', 'passar']),
      'pagamento',
    );
    expect(encontrarJogador(mesa, 'beto').desfecho).toMatchObject({ ganhou: 610, lucro: 310, combinacao: { categoria: 'trinca' } });
    expect(encontrarJogador(mesa, 'ana').desfecho).toMatchObject({ ganhou: 0, lucro: -300, combinacao: { categoria: 'par' } });
    expect(encontrarJogador(mesa, 'caio').desfecho).toMatchObject({ lucro: -10, combinacao: null });
  });

  it('separa o pote principal do paralelo e devolve o que ninguém cobriu', () => {
    const inicio = comecarCom({ ana: 800, beto: 300, caio: 100 }, {
      botao: 'ana',
      maos: { ana: '7c 2p', beto: 'Kc Kp', caio: 'Ac Ap' },
      comunitarias: 'Qo 9e 4c 3o 8p',
    });
    const apostado = jogarEmOrdem(inicio, ['ana', 800], ['caio', 'pagar'], ['beto', 'pagar']);
    expect(apostado).toMatchObject({ fase: 'comunitarias', maosAbertas: true });
    expect(encontrarJogador(apostado, 'ana').fichas).toBe(500);
    const mesa = avancarAte(apostado, 'pagamento');
    // Caio só disputa 100 de cada um; beto leva o paralelo de 200 + 200.
    expect(fichas(mesa)).toEqual({ ana: 500, beto: 400, caio: 300 });
    expect(mesa.comunitarias).toHaveLength(5);
  });

  it('divide o pote no empate, e a ficha que sobra vai para quem está depois do botão', () => {
    const inicio = comecarCom({ ana: 1000, beto: 1000, caio: 1000, duda: 15 }, {
      botao: 'ana',
      maos: { ana: '2c 3p', beto: '2p 3c', caio: '4c 5p', duda: '6c 7p' },
      comunitarias: '10p Je Qc Ko Ap',
    });
    // Ordem: ana tem o botão, caio é small blind, beto é big blind e duda fala primeiro.
    const mesa = avancarAte(
      jogarEmOrdem(inicio, ['duda', 'pagar'], ['ana', 'pagar'], ['caio', 'desistir'], ['beto', 'passar'],
        ['beto', 'passar'], ['ana', 'passar'], ['beto', 'passar'], ['ana', 'passar'], ['beto', 'passar'], ['ana', 'passar']),
      'pagamento',
    );
    // Principal: 15 × 3 + 10 = 55, dividido por três; paralelo: 5 + 5, dividido por dois.
    expect(lucros(mesa)).toEqual({ beto: 19 + 5 - 20, duda: 18 - 15, ana: 18 + 5 - 20, caio: -10 });
  });

  it('se o small blind já cobre um big blind all-in, ninguém precisa falar', () => {
    const mesa = comecarCom({ ana: 1000, beto: 5 }, { botao: 'ana' });
    expect(mesa.fase).toBe('mostra');
    expect(mesa.comunitarias).toHaveLength(5);
    expect(encontrarJogador(mesa, 'ana')).toMatchObject({ fichas: 995, apostaDaMao: 5 });
  });

  it('dá recarga e barril a quem quebra, e tira o barril de quem se recupera', () => {
    const inicio = comecarCom({ ana: 500, beto: 500, caio: 1000 }, {
      botao: 'caio', maos: { ana: '7c 2p', beto: 'Ac Ap', caio: '9c 4p' }, comunitarias: 'Qo 9e 4c 3o 8p',
    });
    // Beto é o small blind e ana é o big blind.
    const mesa = avancarMesa(avancarAte(jogarEmOrdem(inicio, ['caio', 'desistir'], ['beto', 500], ['ana', 'pagar']), 'pagamento'));
    expect(encontrarJogador(mesa, 'ana')).toMatchObject({ fichas: REGRAS.fichasDaRecarga, usaBarril: true, estatisticas: { recargas: 1 } });
    expect(encontrarJogador(mesa, 'beto')).toMatchObject({ fichas: 1000, usaBarril: false });
    const recuperada = { ...mesa, fase: 'pagamento' as const, jogadores: mesa.jogadores.map((jogador) => (jogador.id === 'ana' ? { ...jogador, fichas: 1200 } : jogador)) };
    expect(encontrarJogador(avancarMesa(recuperada), 'ana').usaBarril).toBe(false);
  });
});

describe('gente saindo no meio', () => {
  it('passa a vez e deixa no pote o que a pessoa já tinha apostado', () => {
    const mesa = jogarEmOrdem(comecarCom({ ...TRES_IGUAIS, duda: 1000 }, { botao: 'ana' }), ['duda', 100], ['ana', 'pagar']);
    expect(mesa.vezDe).toBe('caio');
    const semAna = levantarJogador(mesa, 'ana');
    expect(semAna.vezDe).toBe('caio');
    expect(calcularPote(semAna)).toBe(calcularPote(mesa));
    expect(levantarJogador(semAna, 'caio').vezDe).toBe('beto');
  });

  it('segue a mão se quem receberia a última carta levanta durante a entrega', () => {
    let mesa = comecarMao({ ...mesaCom({ ...TRES_IGUAIS, duda: 1000 }), mao: 1, assentoDoBotao: 0 }, sorteioPrevisivel(2));
    for (let entregue = 0; entregue < 7; entregue++) mesa = avancarMesa(mesa);
    const faltaUma = mesa.jogadores.find((jogador) => jogador.cartas.length === 1)!;
    expect(avancarMesa(levantarJogador(mesa, faltaUma.id))).toMatchObject({ fase: 'apostas', rua: 'preFlop' });
  });

  it('encerra a mão se só sobra uma pessoa', () => {
    const mesa = comecarCom(TRES_IGUAIS, { botao: 'ana' });
    const mesaSozinha = levantarJogador(levantarJogador(mesa, 'ana'), 'caio');
    expect(mesaSozinha.fase).toBe('pagamento');
    expect(fichas(mesaSozinha)).toEqual({ beto: 1010 });
    expect(levantarJogador(mesaSozinha, 'beto').jogadores).toEqual([]);
  });

  it('numera nomes repetidos, sem atrapalhar quem só muda de roupa', () => {
    const mesa = sentarJogador(mesaCom({ Bia: 1000 }), { id: 'outra-bia', nome: 'Bia', aparencia: APARENCIA_QUALQUER });
    expect(mesa.jogadores.map((jogador) => jogador.nome).sort()).toEqual(['Bia', 'Bia 2']);
    const mesmaPessoa = mudarPerfil(mesa, 'Bia', { nome: 'Bia', aparencia: { ...APARENCIA_QUALQUER, chapeu: 'coco' } });
    expect(encontrarJogador(mesmaPessoa, 'Bia')).toMatchObject({ nome: 'Bia', aparencia: { chapeu: 'coco' } });
  });
});

describe('fichas entre amigos', () => {
  it('quem está na mão não manda, e quem recebe só usa na próxima', () => {
    const mesa = jogarEmOrdem(comecarCom(TRES_IGUAIS, { botao: 'ana' }), ['ana', 'desistir']);
    expect(() => mandarFichas(mesa, 'caio', 'ana', 50)).toThrow('Espere a mão acabar para mandar fichas.');
    const comPresente = mandarFichas(mesa, 'ana', 'caio', 50);
    expect(encontrarJogador(comPresente, 'caio')).toMatchObject({ fichas: 990, fichasGuardadas: 50 });
    const proxima = avancarMesa(jogarEmOrdem(comPresente, ['caio', 'desistir']));
    expect(fichas(proxima)).toEqual({ ana: 950, beto: 1010, caio: 1040 });
  });

  it('não deixa ficar sem o big blind nem doar a recarga', () => {
    const mesa = mesaCom({ ana: 100, beto: 1000 });
    expect(() => mandarFichas(mesa, 'ana', 'beto', 100)).toThrow('Guarde pelo menos 20 fichas');
    const comBarril = { ...mesa, jogadores: mesa.jogadores.map((jogador) => ({ ...jogador, usaBarril: true })) };
    expect(() => mandarFichas(comBarril, 'beto', 'ana', 50)).toThrow('Quem está de barril');
  });
});

describe('o que cada pessoa enxerga', () => {
  const maoCombinada = { botao: 'ana', maos: { ana: 'Ac Ap', beto: 'Kc Kp', caio: '7c 2p' }, comunitarias: 'Ko 9e 4c 3o 8p' };
  const vistasPor = (quemVe: string | null, mesa: EstadoDaMesa) =>
    Object.fromEntries(mostrarMesaPara(quemVe, mesa, null).jogadores.map(({ id, cartas }) => [id, cartasAbertas(cartas).map(({ valor }) => valor).join('')]));

  it('só as próprias cartas e as comunitárias durante as apostas', () => {
    const mesa = avancarAte(jogarEmOrdem(comecarCom(TRES_IGUAIS, maoCombinada), ['ana', 'pagar'], ['caio', 'pagar'], ['beto', 'passar']), 'apostas');
    expect(vistasPor('ana', mesa)).toEqual({ ana: 'AA', beto: '', caio: '' });
    expect(vistasPor('beto', mesa)).toEqual({ ana: '', beto: 'KK', caio: '' });
    expect(vistasPor(null, mesa)).toEqual({ ana: '', beto: '', caio: '' });
    expect(mostrarMesaPara('ana', mesa, null).comunitarias.map(({ valor }) => valor)).toEqual(['K', '9', '4']);
    expect(JSON.stringify(mostrarMesaPara('ana', mesa, null))).not.toMatch(/baralho|jaRespondeu|fichasDeQuemSaiu/);
  });

  it('na hora de mostrar, abre a mão de quem ficou e nunca a de quem desistiu', () => {
    const mesa = avancarAte(jogarEmOrdem(comecarCom(TRES_IGUAIS, maoCombinada), ['ana', 1000], ['caio', 'desistir'], ['beto', 'pagar']), 'pagamento');
    expect(vistasPor(null, mesa)).toEqual({ ana: 'AA', beto: 'KK', caio: '' });
    expect(encontrarJogador(mesa, 'caio').cartas).toEqual([]);
  });

  it('quem ganha sem ninguém pagar não entrega o blefe', () => {
    const mesa = jogarEmOrdem(comecarCom(TRES_IGUAIS, maoCombinada), ['ana', 300], ['caio', 'desistir'], ['beto', 'desistir']);
    expect(mesa.fase).toBe('pagamento');
    expect(vistasPor('beto', mesa)).toEqual({ ana: '', beto: '', caio: '' });
    expect(vistasPor('ana', mesa)).toEqual({ ana: 'AA', beto: '', caio: '' });
  });

  it('só quem está na vez recebe o que pode fazer', () => {
    const mesa = comecarCom(TRES_IGUAIS, maoCombinada);
    expect(mostrarMesaPara('ana', mesa, 5000)).toMatchObject({ opcoes: { valorParaPagar: 20 }, tempoRestante: 5000 });
    expect(mostrarMesaPara('beto', mesa, 5000).opcoes).toBeNull();
    expect(mostrarMesaPara(null, mesa, 5000).opcoes).toBeNull();
  });
});

describe('o que chega pela rede', () => {
  it('só aceita aparência que existe no editor', () => {
    expect(lerAparencia(APARENCIA_QUALQUER)).toEqual(APARENCIA_QUALQUER);
    expect(lerAparencia({ ...APARENCIA_QUALQUER, corDaRoupa: 'url(javascript:alert(1))' })).toBeNull();
    expect(lerAparencia({ ...APARENCIA_QUALQUER, chapeu: 'coroa' })).toBeNull();
    expect(lerAparencia({ ...APARENCIA_QUALQUER, extra: 'x' })).toEqual(APARENCIA_QUALQUER);
    expect(lerAparencia(null)).toBeNull();
    const sortear = sorteioPrevisivel(4);
    for (let vez = 0; vez < 200; vez++) expect(lerAparencia(sortearAparencia(sortear))).not.toBeNull();
  });

  it('limpa e limita o nome, e reconhece códigos de mesa', () => {
    expect(lerNome('  Zé   da\u200b Mesa ')).toBe('Zé da Mesa');
    expect(lerNome('Um nome comprido demais')).toBe('Um nome compri');
    expect(lerNome(42)).toBeNull();
    const codigo = sortearCodigo(sorteioPrevisivel(9));
    expect(lerCodigo(` ${codigo.toUpperCase()} `)).toBe(codigo);
    expect(lerCodigo('../../etc')).toBeNull();
  });
});

describe('muitas mãos seguidas', () => {
  it.each([1, 2, 3, 4, 5, 6])('as fichas sempre fecham a conta (noite %i)', (semente) => {
    const sortear = sorteioPrevisivel(semente * 104729);
    const nomes = ['ana', 'beto', 'caio', 'duda', 'eli'].slice(0, 2 + (semente % 4));
    let mesa: EstadoDaMesa = { ...mesaCom(Object.fromEntries(nomes.map((nome) => [nome, 1000]))), mao: 1 };
    let mostras = 0;

    for (let mao = 0; mao < 400; mao++) {
      const totalAntes = mesa.jogadores.reduce((soma, jogador) => soma + jogador.fichas, 0);
      mesa = comecarMao(mesa, sortear);
      for (let passo = 0; mesa.fase !== 'pagamento'; passo++) {
        expect(passo).toBeLessThan(200);
        const naMesa = mesa.jogadores.reduce((soma, jogador) => soma + jogador.fichas, 0) + calcularPote(mesa);
        expect(naMesa).toBe(totalAntes);
        mesa = mesa.fase === 'apostas' ? jogar(mesa, mesa.vezDe!, sortearJogada(mesa, sortear)) : avancarMesa(mesa);
      }
      if (mesa.maosAbertas) mostras++;
      expect(mesa.jogadores.every((jogador) => jogador.fichas >= 0 && Number.isInteger(jogador.fichas))).toBe(true);
      expect(mesa.jogadores.reduce((soma, jogador) => soma + jogador.fichas, 0)).toBe(totalAntes);
      expect(mesa.jogadores.reduce((soma, jogador) => soma + (jogador.desfecho?.lucro ?? 0), 0)).toBe(0);
      mesa = avancarMesa(mesa);
    }
    expect(mostras).toBeGreaterThan(60);
  });
});

function sortearJogada(mesa: EstadoDaMesa, sortear: () => number): Jogada {
  const { valorParaPagar, aumento } = opcoesDaVez(mesa, mesa.vezDe!)!;
  const sorte = sortear();
  if (aumento && sorte < 0.25) {
    const tamanho = sortear() < 0.3 ? 1 : sortear() ** 3;
    return { tipo: 'aumentar', para: Math.round(aumento.minimo + (aumento.maximo - aumento.minimo) * tamanho) };
  }
  if (valorParaPagar === 0) return { tipo: 'passar' };
  return { tipo: sorte < 0.45 ? 'desistir' : 'pagar' };
}
