import {
  ABERTA_EM_OUTRO_LUGAR,
  DESCANSO_DAS_PROVOCACOES,
  SEGUNDOS_ENTRE_SINAIS,
  type Aparencia,
  type JogadorNaMesa,
  type MensagemDoCliente,
  type MensagemDoServidor,
  type MesaPublica,
} from '@coiote/compartilhado';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConexaoComAMesa, type EventoDaConexao } from '../src/conexao/ConexaoComAMesa';

const CODIGO = 'espora-1234';
const APARENCIA: Aparencia = {
  rosto: 'jovem', tomDePele: '#f2b98a', cabelo: 'curto', corDoCabelo: '#2b1d1a', barba: 'nenhuma',
  roupa: 'colete', corDaRoupa: '#c23b2e', chapeu: 'vaqueiro', corDoChapeu: '#7a4a2b', acessorio: 'nenhum',
};

/** Soquete de mentira: o teste faz o papel do servidor. */
class SoqueteDeTeste {
  static readonly OPEN = 1;
  static todos: SoqueteDeTeste[] = [];
  readyState = 0;
  readonly enviadas: MensagemDoCliente[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((evento: { data: string }) => void) | null = null;
  onclose: ((evento: { code: number }) => void) | null = null;

  constructor(readonly endereco: string) {
    SoqueteDeTeste.todos.push(this);
  }
  static get ultimo(): SoqueteDeTeste {
    return SoqueteDeTeste.todos.at(-1)!;
  }
  send(texto: string): void {
    this.enviadas.push(JSON.parse(texto) as MensagemDoCliente);
  }
  close(): void {
    this.readyState = 3;
  }
  abrir(): void {
    this.readyState = SoqueteDeTeste.OPEN;
    this.onopen?.();
  }
  receber(...mensagens: MensagemDoServidor[]): void {
    mensagens.forEach((mensagem) => this.onmessage?.({ data: JSON.stringify(mensagem) }));
  }
  cair(code = 1006): void {
    this.readyState = 3;
    this.onclose?.({ code });
  }
  tiposEnviados(): string[] {
    return this.enviadas.map((mensagem) => mensagem.tipo);
  }
}

function armazemDeTeste() {
  const conteudo = new Map<string, string>();
  return {
    getItem: (chave: string) => conteudo.get(chave) ?? null,
    setItem: (chave: string, valor: string) => void conteudo.set(chave, valor),
    removeItem: (chave: string) => void conteudo.delete(chave),
  };
}

class DocumentoDeTeste extends EventTarget {
  visibilityState = 'visible';
  mostrar(): void {
    this.visibilityState = 'visible';
    this.dispatchEvent(new Event('visibilitychange'));
  }
}

const mesaCom = (...ids: string[]): MesaPublica => ({
  fase: 'espera',
  rua: 'preFlop',
  mao: 0,
  comunitarias: [],
  assentoDoBotao: null,
  vezDe: null,
  apostaDaRua: 0,
  pote: 0,
  maosAbertas: false,
  opcoes: null,
  tempoRestante: null,
  jogadores: ids.map((id, assento) => ({ id, nome: id, aparencia: APARENCIA, assento, conectado: true, fichas: 1000 }) as JogadorNaMesa),
});

let documento: DocumentoDeTeste;
let conexao: ConexaoComAMesa;
let eventos: EventoDaConexao[];

function novaConexao(): ConexaoComAMesa {
  const nova = new ConexaoComAMesa(CODIGO);
  nova.assinarEventos((evento) => eventos.push(evento));
  nova.ligar();
  SoqueteDeTeste.ultimo.abrir();
  return nova;
}

function sentarComo(id: string, chave: string): void {
  SoqueteDeTeste.ultimo.receber(
    { tipo: 'chegou', codigo: CODIGO, jogadorId: null },
    { tipo: 'mesa', mesa: mesaCom('beto') },
    { tipo: 'sentou', jogadorId: id, chave },
    { tipo: 'mesa', mesa: mesaCom('beto', id) },
  );
}

/** Passa o tempo até a conexão tentar de novo e abre o soquete novo. */
function esperarVolta(): SoqueteDeTeste {
  vi.advanceTimersByTime(10_000);
  SoqueteDeTeste.ultimo.abrir();
  return SoqueteDeTeste.ultimo;
}

beforeEach(() => {
  vi.useFakeTimers();
  SoqueteDeTeste.todos = [];
  documento = new DocumentoDeTeste();
  const janela = Object.assign(new EventTarget(), {
    location: { href: `https://saloon.exemplo/?mesa=${CODIGO}`, protocol: 'https:' },
    localStorage: armazemDeTeste(),
    sessionStorage: armazemDeTeste(),
    setTimeout: (fazer: () => void, espera: number) => setTimeout(fazer, espera),
    clearTimeout: (espera: number) => clearTimeout(espera),
    setInterval: (fazer: () => void, espera: number) => setInterval(fazer, espera),
    clearInterval: (intervalo: number) => clearInterval(intervalo),
  });
  vi.stubGlobal('window', janela);
  vi.stubGlobal('document', documento);
  vi.stubGlobal('WebSocket', SoqueteDeTeste);
  eventos = [];
  conexao = novaConexao();
});

afterEach(() => {
  conexao.encerrar();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('sentar', () => {
  it('chega pelo endereço seguro, sem chave, e só vira jogador junto com a mesa', () => {
    expect(SoqueteDeTeste.ultimo.endereco).toBe('wss://saloon.exemplo/ao-vivo');
    expect(SoqueteDeTeste.ultimo.enviadas).toEqual([{ tipo: 'chegar', codigo: CODIGO, chave: null, mesmaAba: false }]);
    SoqueteDeTeste.ultimo.receber({ tipo: 'chegou', codigo: CODIGO, jogadorId: null }, { tipo: 'mesa', mesa: mesaCom('beto') });
    SoqueteDeTeste.ultimo.receber({ tipo: 'sentou', jogadorId: 'ana', chave: 'segredo' });
    expect(conexao.lerEstado().meuId).toBeNull();
    SoqueteDeTeste.ultimo.receber({ tipo: 'mesa', mesa: mesaCom('beto', 'ana') });
    expect(conexao.lerEstado()).toMatchObject({ situacao: 'conectada', meuId: 'ana' });
  });
});

describe('cair e voltar', () => {
  it('volta sozinha para a própria cadeira', () => {
    sentarComo('ana', 'segredo');
    SoqueteDeTeste.ultimo.cair();
    expect(conexao.lerEstado().situacao).toBe('caiu');
    const soquete = esperarVolta();
    expect(soquete.enviadas).toEqual([{ tipo: 'chegar', codigo: CODIGO, chave: 'segredo', mesmaAba: true }]);
    soquete.receber({ tipo: 'chegou', codigo: CODIGO, jogadorId: 'ana' }, { tipo: 'mesa', mesa: mesaCom('beto', 'ana') });
    expect(conexao.lerEstado()).toMatchObject({ situacao: 'conectada', meuId: 'ana' });
  });

  it('espera cada vez mais entre as tentativas', () => {
    SoqueteDeTeste.ultimo.cair();
    const tentativasEm = (segundos: number) => {
      const antes = SoqueteDeTeste.todos.length;
      for (let decorrido = 0; decorrido < segundos * 1000; decorrido += 100) {
        vi.advanceTimersByTime(100);
        if (SoqueteDeTeste.ultimo.readyState === 0) SoqueteDeTeste.ultimo.cair();
      }
      return SoqueteDeTeste.todos.length - antes;
    };
    const noComeco = tentativasEm(8);
    const depois = tentativasEm(60);
    expect(noComeco).toBeGreaterThanOrEqual(3);
    expect(depois).toBeLessThanOrEqual(10);
    expect(depois).toBeGreaterThanOrEqual(5);
  });

  it('senta de novo se a cadeira se perdeu, sem mostrar a mesa em que não está', () => {
    sentarComo('ana', 'segredo');
    SoqueteDeTeste.ultimo.cair();
    const soquete = esperarVolta();
    soquete.receber({ tipo: 'chegou', codigo: CODIGO, jogadorId: null }, { tipo: 'mesa', mesa: mesaCom() });
    expect(conexao.lerEstado().meuId).toBe('ana');
    expect(soquete.enviadas.at(-1)).toEqual({ tipo: 'sentar', perfil: { nome: 'ana', aparencia: APARENCIA } });
    soquete.receber({ tipo: 'sentou', jogadorId: 'ana-2', chave: 'outro' }, { tipo: 'mesa', mesa: mesaCom('ana-2') });
    expect(conexao.lerEstado().meuId).toBe('ana-2');
    expect(eventos).toContainEqual({ tipo: 'sentouDeNovo' });
  });

  it('com a aba escondida, espera a pessoa voltar para sentar de novo', () => {
    sentarComo('ana', 'segredo');
    documento.visibilityState = 'hidden';
    SoqueteDeTeste.ultimo.cair();
    const soquete = esperarVolta();
    soquete.receber({ tipo: 'chegou', codigo: CODIGO, jogadorId: null }, { tipo: 'mesa', mesa: mesaCom() });
    expect(soquete.tiposEnviados()).not.toContain('sentar');
    documento.mostrar();
    expect(soquete.tiposEnviados()).toContain('sentar');
  });

  it('se a mesa encheu enquanto estava fora, passa a assistir', () => {
    sentarComo('ana', 'segredo');
    SoqueteDeTeste.ultimo.cair();
    const mesaCheia = mesaCom('beto', 'caio', 'duda', 'eli', 'fabio');
    esperarVolta().receber(
      { tipo: 'chegou', codigo: CODIGO, jogadorId: null },
      { tipo: 'mesa', mesa: mesaCheia },
      { tipo: 'recusa', motivo: 'A mesa está cheia.' },
    );
    expect(conexao.lerEstado()).toMatchObject({ meuId: null, mesa: mesaCheia });
  });

  it('percebe a conexão que morreu calada', () => {
    sentarComo('ana', 'segredo');
    const soqueteMorto = SoqueteDeTeste.ultimo;
    vi.advanceTimersByTime(SEGUNDOS_ENTRE_SINAIS * 1000);
    expect(soqueteMorto.tiposEnviados()).toContain('sinal');
    vi.advanceTimersByTime(SEGUNDOS_ENTRE_SINAIS * 1000);
    expect(SoqueteDeTeste.ultimo).not.toBe(soqueteMorto);
    // O que ainda chegar pelo soquete abandonado não vale mais.
    soqueteMorto.receber({ tipo: 'mesa', mesa: mesaCom('fantasma') });
    expect(conexao.lerEstado().mesa?.jogadores.map((jogador) => jogador.id)).toEqual(['beto', 'ana']);
  });

  it('não incomoda uma conexão que responde', () => {
    sentarComo('ana', 'segredo');
    for (let sinal = 0; sinal < 5; sinal++) {
      vi.advanceTimersByTime(SEGUNDOS_ENTRE_SINAIS * 1000);
      SoqueteDeTeste.ultimo.receber({ tipo: 'sinal' });
    }
    expect(SoqueteDeTeste.todos).toHaveLength(1);
  });
});

describe('mais de uma aba', () => {
  it('não briga pela cadeira aberta em outra aba, e a traz de volta quando a pessoa pede', () => {
    sentarComo('ana', 'segredo');
    SoqueteDeTeste.ultimo.cair(ABERTA_EM_OUTRO_LUGAR);
    vi.advanceTimersByTime(60_000);
    expect(SoqueteDeTeste.todos).toHaveLength(1);
    expect(conexao.lerEstado().situacao).toBe('abertaEmOutroLugar');
    conexao.voltarParaEstaAba();
    SoqueteDeTeste.ultimo.abrir();
    expect(SoqueteDeTeste.ultimo.enviadas).toEqual([{ tipo: 'chegar', codigo: CODIGO, chave: 'segredo', mesmaAba: true }]);
  });

  it('quem fechou a aba e abriu o link de novo passa a ser a dona da cadeira', () => {
    sentarComo('ana', 'segredo');
    conexao.encerrar();
    window.sessionStorage.removeItem('coiote-manco:cadeira');
    conexao = novaConexao();
    expect(SoqueteDeTeste.ultimo.enviadas).toEqual([{ tipo: 'chegar', codigo: CODIGO, chave: 'segredo', mesmaAba: false }]);
    SoqueteDeTeste.ultimo.receber({ tipo: 'chegou', codigo: CODIGO, jogadorId: 'ana' }, { tipo: 'mesa', mesa: mesaCom('beto', 'ana') });
    SoqueteDeTeste.ultimo.cair();
    expect(esperarVolta().enviadas).toEqual([{ tipo: 'chegar', codigo: CODIGO, chave: 'segredo', mesmaAba: true }]);
  });

  it('esquece a cadeira de quem levantou', () => {
    sentarComo('ana', 'segredo');
    SoqueteDeTeste.ultimo.receber({ tipo: 'levantou' }, { tipo: 'mesa', mesa: mesaCom('beto') });
    expect(conexao.lerEstado().meuId).toBeNull();
    SoqueteDeTeste.ultimo.cair();
    expect(esperarVolta().enviadas).toEqual([{ tipo: 'chegar', codigo: CODIGO, chave: null, mesmaAba: false }]);
  });
});

describe('provocações', () => {
  it('aparecem na hora para quem fez e respeitam o descanso', () => {
    sentarComo('ana', 'segredo');
    const jogarTomate = () => conexao.enviar({ tipo: 'tomate', alvoId: 'beto' });
    jogarTomate();
    jogarTomate();
    expect(eventos.filter((evento) => evento.tipo === 'tomate')).toEqual([{ tipo: 'tomate', jogadorId: 'ana', alvoId: 'beto' }]);
    expect(SoqueteDeTeste.ultimo.tiposEnviados().filter((tipo) => tipo === 'acao')).toHaveLength(1);
    vi.advanceTimersByTime(DESCANSO_DAS_PROVOCACOES.tomate);
    jogarTomate();
    expect(eventos.filter((evento) => evento.tipo === 'tomate')).toHaveLength(2);
  });

  it('não fingem que saíram quando não há conexão', () => {
    sentarComo('ana', 'segredo');
    SoqueteDeTeste.ultimo.cair();
    conexao.enviar({ tipo: 'emote', emote: 'rir', alvoId: null });
    expect(eventos.some((evento) => evento.tipo === 'emote')).toBe(false);
  });
});
