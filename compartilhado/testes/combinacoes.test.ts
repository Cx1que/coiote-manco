import { describe, expect, it } from 'vitest';
import {
  CATEGORIAS,
  TABELA_DE_COMBINACOES,
  compararCombinacoes,
  criarBaralho,
  descreverCombinacao,
  melhorCombinacao,
  type Carta,
  type Categoria,
} from '../src';
import { cartas, sorteioPrevisivel } from './apoio';

const melhor = (texto: string) => melhorCombinacao(cartas(texto))!;
const quemGanha = (primeira: string, segunda: string) => Math.sign(compararCombinacoes(melhor(primeira), melhor(segunda)));

describe('reconhecer combinações', () => {
  it.each<[string, Categoria, string]>([
    ['Ae Ke Qe Je 10e 2c 2p', 'royalFlush', 'Royal flush'],
    ['9c 8c 7c 6c 5c Ac Kc', 'straightFlush', 'Straight flush até o nove'],
    ['Qe Qc Qp Qo 4c 4e Ap', 'quadra', 'Quadra de damas'],
    ['Kc Kp Ko 7e 7c 2p 3o', 'fullHouse', 'Full house, reis com setes'],
    ['Ao Jo 8o 6o 2o Ac Ap', 'flush', 'Flush de ouros'],
    ['10p 9c 8e 7o 6p 2c 2e', 'sequencia', 'Sequência até o dez'],
    ['Qp Jc 10e 9o 8p 2c 2e', 'sequencia', 'Sequência até a dama'],
    ['Ap 2c 3e 4o 5p Kc Ke', 'sequencia', 'Sequência até o cinco'],
    ['8c 8e 8o Kp 3p 5c Jo', 'trinca', 'Trinca de oitos'],
    ['Je Jc 4p 4o 2e 2c Ae', 'doisPares', 'Dois pares, valetes e quatros'],
    ['Ao Ap 9c 6e 3o 4c Jp', 'par', 'Par de ases'],
    ['Kp Jo 8c 5e 2p 3c 7o', 'cartaAlta', 'Carta alta, rei'],
  ])('%s é %s', (texto, categoria, descricao) => {
    const combinacao = melhor(texto);
    expect(combinacao.categoria).toBe(categoria);
    expect(combinacao.cartas).toHaveLength(5);
    expect(descreverCombinacao(combinacao)).toBe(descricao);
  });

  it('já diz o que a pessoa tem antes do flop', () => {
    expect(descreverCombinacao(melhor('Qc Qp'))).toBe('Par de damas');
    expect(descreverCombinacao(melhor('Ac 7p'))).toBe('Carta alta, ás');
    expect(melhorCombinacao([])).toBeNull();
  });

  it('não confunde volta pelo ás com sequência', () => {
    expect(melhor('Qc Kp Ae 2o 3c').categoria).toBe('cartaAlta');
  });

  it('conta exatamente as mãos que existem em um baralho', () => {
    const baralho = criarBaralho(sorteioPrevisivel(1));
    const contagem = Object.fromEntries(CATEGORIAS.map((categoria) => [categoria, 0])) as Record<Categoria, number>;
    const mao: Carta[] = [];
    for (let a = 0; a < 48; a++)
      for (let b = a + 1; b < 49; b++)
        for (let c = b + 1; c < 50; c++)
          for (let d = c + 1; d < 51; d++)
            for (let e = d + 1; e < 52; e++) {
              mao[0] = baralho[a]!; mao[1] = baralho[b]!; mao[2] = baralho[c]!; mao[3] = baralho[d]!; mao[4] = baralho[e]!;
              contagem[melhorCombinacao(mao)!.categoria]++;
            }
    expect(contagem).toEqual({
      royalFlush: 4, straightFlush: 36, quadra: 624, fullHouse: 3744, flush: 5108,
      sequencia: 10200, trinca: 54912, doisPares: 123552, par: 1098240, cartaAlta: 1302540,
    });
  }, 60_000);
});

describe('comparar combinações', () => {
  it('respeita a ordem das categorias', () => {
    const daMaisForteParaAMaisFraca = TABELA_DE_COMBINACOES.map(({ exemplo }) => exemplo.map((carta, posicao) => ({ ...carta, id: String(posicao) })));
    for (let posicao = 1; posicao < daMaisForteParaAMaisFraca.length; posicao++) {
      const maisForte = melhorCombinacao(daMaisForteParaAMaisFraca[posicao - 1]!)!;
      const maisFraca = melhorCombinacao(daMaisForteParaAMaisFraca[posicao]!)!;
      expect(compararCombinacoes(maisForte, maisFraca)).toBeGreaterThan(0);
    }
  });

  it('a tabela mostra o exemplo certo de cada combinação', () => {
    expect(TABELA_DE_COMBINACOES).toHaveLength(CATEGORIAS.length);
    for (const { categoria, exemplo } of TABELA_DE_COMBINACOES) {
      expect(melhorCombinacao(exemplo.map((carta, posicao) => ({ ...carta, id: String(posicao) })))!.categoria).toBe(categoria);
    }
  });

  it('desempata pelo valor e depois pelas cartas que sobram', () => {
    expect(quemGanha('Ac Ap Kc 5e 3o', 'Ao Ae Qc Je 10o')).toBe(1);
    expect(quemGanha('Kc Kp Ac 5e 3o', 'Ko Ke Ao 5c 2p')).toBe(1);
    expect(quemGanha('3c 3p 3e 2o 2c', '2e 2p 2c Ao Ac')).toBe(1);
    expect(quemGanha('Ap 2c 3e 4o 5p', '2p 3c 4e 5o 6p')).toBe(-1);
    expect(quemGanha('Ac 9c 7c 4c 2c', 'Ao 9o 7o 4o 3o')).toBe(-1);
  });

  it('divide o pote quando o naipe é a única diferença', () => {
    expect(quemGanha('Ac Kc Qp 9e 7o', 'Ao Ko Qe 9p 7c')).toBe(0);
    // A mesa inteira joga: as cartas de cada um não melhoram nada.
    expect(quemGanha('10p Je Qc Ko Ap 2c 3c', '10p Je Qc Ko Ap 4e 5e')).toBe(0);
  });

  it('com três pares, usa os dois maiores e a melhor carta que sobra', () => {
    const combinacao = melhor('Kc Kp 9e 9o 4c 4p 7e');
    expect(combinacao.desempate).toEqual([13, 13, 9, 9, 7]);
  });
});
