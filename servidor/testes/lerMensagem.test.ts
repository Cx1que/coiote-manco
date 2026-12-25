import { describe, expect, it } from 'vitest';
import { LimiteDeMensagens } from '../src/LimiteDeMensagens';
import { lerMensagem } from '../src/lerMensagem';
import { APARENCIA_QUALQUER } from './apoio';

const ler = (conteudo: unknown) => lerMensagem(JSON.stringify(conteudo));
const lerAcao = (acao: unknown) => ler({ tipo: 'acao', acao });

describe('ler mensagens da rede', () => {
  it('aceita o que o jogo manda', () => {
    expect(ler({ tipo: 'chegar', codigo: 'Coiote-1234', chave: null, mesmaAba: true })).toEqual({
      tipo: 'chegar', codigo: 'coiote-1234', chave: null, mesmaAba: true,
    });
    const perfil = { nome: 'Bia', aparencia: APARENCIA_QUALQUER };
    expect(ler({ tipo: 'sentar', perfil })).toEqual({ tipo: 'sentar', perfil });
    expect(lerAcao({ tipo: 'jogar', jogada: { tipo: 'pagar', para: 999 } })).toEqual({ tipo: 'acao', acao: { tipo: 'jogar', jogada: { tipo: 'pagar' } } });
    expect(lerAcao({ tipo: 'jogar', jogada: { tipo: 'aumentar', para: 80 } })).toEqual({ tipo: 'acao', acao: { tipo: 'jogar', jogada: { tipo: 'aumentar', para: 80 } } });
    expect(lerAcao({ tipo: 'emote', emote: 'rir', alvoId: null })).toEqual({ tipo: 'acao', acao: { tipo: 'emote', emote: 'rir', alvoId: null } });
  });

  it('ignora campos a mais em vez de repassar', () => {
    expect(lerAcao({ tipo: 'tomate', alvoId: 'bia', jogadorId: 'outra-pessoa' })).toEqual({ tipo: 'acao', acao: { tipo: 'tomate', alvoId: 'bia' } });
  });

  it('limita o giro da cabeça', () => {
    expect(lerAcao({ tipo: 'olhar', olhar: { giro: 900, inclinacao: -0.12345 } })).toEqual({
      tipo: 'acao', acao: { tipo: 'olhar', olhar: { giro: 2, inclinacao: -0.123 } },
    });
  });

  it.each([
    ['texto que não é JSON', '{tipo:'],
    ['vazio', ''],
    ['nulo', 'null'],
    ['lista', '[]'],
    ['tipo desconhecido', '{"tipo":"virarDealer"}'],
    ['nome em branco', JSON.stringify({ tipo: 'sentar', perfil: { nome: '  ', aparencia: APARENCIA_QUALQUER } })],
    ['aparência inventada', JSON.stringify({ tipo: 'sentar', perfil: { nome: 'Bia', aparencia: { ...APARENCIA_QUALQUER, roupa: 'armadura' } } })],
    ['aposta em texto', '{"tipo":"acao","acao":{"tipo":"jogar","jogada":{"tipo":"aumentar","para":"50"}}}'],
    ['jogada inventada', '{"tipo":"acao","acao":{"tipo":"jogar","jogada":{"tipo":"ganhar"}}}'],
    ['jogada fora do formato', '{"tipo":"acao","acao":{"tipo":"jogar","jogada":"pagar"}}'],
    ['emote herdado de objeto', '{"tipo":"acao","acao":{"tipo":"emote","emote":"constructor","alvoId":null}}'],
    ['frase fora da lista', '{"tipo":"acao","acao":{"tipo":"frase","indiceDaFrase":99}}'],
    ['olhar infinito', '{"tipo":"acao","acao":{"tipo":"olhar","olhar":{"giro":1e999,"inclinacao":0}}}'],
    ['tomate sem alvo', '{"tipo":"acao","acao":{"tipo":"tomate"}}'],
  ])('recusa %s', (_, texto) => {
    expect(lerMensagem(texto)).toBeNull();
  });
});

describe('limite de mensagens', () => {
  it('aceita uma rajada curta e segura uma enxurrada', () => {
    const limite = new LimiteDeMensagens(5, 1, 3);
    const respostas = Array.from({ length: 9 }, () => limite.aceitar());
    expect(respostas.filter(Boolean)).toHaveLength(5);
    expect(limite.passouDoTolerado).toBe(true);
  });
});
