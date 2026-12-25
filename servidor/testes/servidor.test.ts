import { ABERTA_EM_OUTRO_LUGAR, CAMINHO_DA_CONEXAO, type MensagemDoCliente, type MensagemDoServidor } from '@coiote/compartilhado';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { brotliCompressSync, brotliDecompressSync, gunzipSync, gzipSync } from 'node:zlib';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { criarServidor, sorteioSeguro, type ServidorDoSaloon } from '../src/servidor';
import { APARENCIA_QUALQUER } from './apoio';

const CODIGO_DO_JOGO = 'console.log("saloon")';

let pastaDoJogo: string;
let servidor: ServidorDoSaloon;
let porta: number;
const abas: AbaNaRede[] = [];

beforeAll(async () => {
  pastaDoJogo = mkdtempSync(join(tmpdir(), 'saloon-'));
  mkdirSync(join(pastaDoJogo, 'assets'));
  writeFileSync(join(pastaDoJogo, 'index.html'), '<title>Saloon</title>');
  writeFileSync(join(pastaDoJogo, 'assets/jogo-abc123.js'), CODIGO_DO_JOGO);
  writeFileSync(join(pastaDoJogo, 'assets/jogo-abc123.js.br'), brotliCompressSync(CODIGO_DO_JOGO));
  writeFileSync(join(pastaDoJogo, 'assets/jogo-abc123.js.gz'), gzipSync(CODIGO_DO_JOGO));
  writeFileSync(join(pastaDoJogo, 'assets/salao-abc123.bin'), Buffer.from([1, 2, 3, 4]));
  writeFileSync(join(pastaDoJogo, 'assets/baralho-abc123.webp'), Buffer.from([5, 6]));
  writeFileSync(join(pastaDoJogo, 'segredo.env'), 'NAO=SERVIR');
  servidor = criarServidor(pastaDoJogo);
  await new Promise<void>((pronto) => servidor.http.listen(0, '127.0.0.1', pronto));
  porta = (servidor.http.address() as AddressInfo).port;
});

afterEach(() => {
  abas.splice(0).forEach((aba) => aba.fechar());
});

afterAll(async () => {
  await servidor.encerrar();
  rmSync(pastaDoJogo, { recursive: true });
});

/** Um navegador de mentira que conversa pela rede, como o jogo faz. */
class AbaNaRede {
  readonly mensagens: MensagemDoServidor[] = [];
  readonly encerramento: Promise<number>;
  private readonly soquete = new WebSocket(`ws://127.0.0.1:${porta}${CAMINHO_DA_CONEXAO}`);

  constructor() {
    abas.push(this);
    this.soquete.on('message', (dados) => this.mensagens.push(JSON.parse(String(dados)) as MensagemDoServidor));
    this.encerramento = new Promise((concluir) => this.soquete.on('close', concluir));
  }

  async chegar(codigo: string | null, chave: string | null = null, mesmaAba = false): Promise<this> {
    await new Promise((aberta) => this.soquete.once('open', aberta));
    this.enviar({ tipo: 'chegar', codigo, chave, mesmaAba });
    await this.esperar('chegou');
    return this;
  }

  async sentar(nome: string): Promise<this> {
    this.enviar({ tipo: 'sentar', perfil: { nome, aparencia: APARENCIA_QUALQUER } });
    await this.esperar('sentou');
    return this;
  }

  enviar(mensagem: MensagemDoCliente): void {
    this.enviarTexto(JSON.stringify(mensagem));
  }

  enviarTexto(texto: string | Buffer): void {
    this.soquete.send(texto);
  }

  fechar(): void {
    this.soquete.terminate();
  }

  async esperar<Tipo extends MensagemDoServidor['tipo']>(
    tipo: Tipo,
    condicao: (mensagem: Extract<MensagemDoServidor, { tipo: Tipo }>) => boolean = () => true,
  ): Promise<Extract<MensagemDoServidor, { tipo: Tipo }>> {
    for (let tentativa = 0; tentativa < 200; tentativa++) {
      const mensagem = this.mensagens.findLast(
        (candidata): candidata is Extract<MensagemDoServidor, { tipo: Tipo }> => candidata.tipo === tipo,
      );
      if (mensagem && condicao(mensagem)) return mensagem;
      await new Promise((seguir) => setTimeout(seguir, 10));
    }
    throw new Error(`A mensagem "${tipo}" não chegou.`);
  }
}

describe('mesas por link', () => {
  it('abre uma mesa nova para quem chega sem código, e o link leva os amigos para ela', async () => {
    const ana = await new AbaNaRede().chegar(null);
    const { codigo } = await ana.esperar('chegou');
    expect(codigo).toMatch(/^[a-z]+-\d{4}$/);

    await ana.sentar('Ana');
    const beto = await (await new AbaNaRede().chegar(codigo)).sentar('Beto');
    const { mesa } = await beto.esperar('mesa', ({ mesa: mesaAtual }) => mesaAtual.jogadores.length === 2);
    expect(mesa.jogadores.map((jogador) => jogador.nome).sort()).toEqual(['Ana', 'Beto']);
  });

  it('não mistura mesas diferentes', async () => {
    const ana = await (await new AbaNaRede().chegar('coiote-1111')).sentar('Ana');
    const beto = await (await new AbaNaRede().chegar('coiote-2222')).sentar('Beto');
    const { mesa } = await beto.esperar('mesa', ({ mesa: mesaAtual }) => mesaAtual.jogadores.length > 0);
    expect(mesa.jogadores.map((jogador) => jogador.nome)).toEqual(['Beto']);
    ana.enviar({ tipo: 'acao', acao: { tipo: 'frase', indiceDaFrase: 0 } });
    beto.enviar({ tipo: 'sinal' });
    await beto.esperar('sinal');
    expect(beto.mensagens.some((mensagem) => mensagem.tipo === 'frase')).toBe(false);
  });

  it('fecha a mesa vazia e reabre com o mesmo código', async () => {
    const ana = await new AbaNaRede().chegar('pepita-3333');
    const mesasAbertas = servidor.salao.quantidadeDeMesas;
    ana.fechar();
    await ana.encerramento;
    await new Promise((seguir) => setTimeout(seguir, 50));
    expect(servidor.salao.quantidadeDeMesas).toBe(mesasAbertas - 1);
    const beto = await new AbaNaRede().chegar('pepita-3333');
    expect((await beto.esperar('chegou')).codigo).toBe('pepita-3333');
  });

  it('devolve a cadeira para a mesma aba e encerra a conexão antiga', async () => {
    const ana = await (await new AbaNaRede().chegar('laco-4444')).sentar('Ana');
    const { jogadorId, chave } = await ana.esperar('sentou');
    const abaRecarregada = await new AbaNaRede().chegar('laco-4444', chave, true);
    expect((await abaRecarregada.esperar('chegou')).jogadorId).toBe(jogadorId);
    expect(await ana.encerramento).toBe(ABERTA_EM_OUTRO_LUGAR);
  });
});

describe('mensagens maldosas', () => {
  it('não derrubam o servidor nem fazem nada antes de sentar', async () => {
    const intruso = await new AbaNaRede().chegar('cacto-5555');
    const lixo = ['', '{', 'null', '[]', '{"tipo":"acao"}', '{"tipo":"acao","acao":{"tipo":"jogar","jogada":{"tipo":"aumentar","para":1e999}}}', '{"tipo":"levantar"}'];
    lixo.forEach((texto) => intruso.enviarTexto(texto));
    intruso.enviarTexto(Buffer.from([0, 1, 2, 255]));
    intruso.enviar({ tipo: 'acao', acao: { tipo: 'jogar', jogada: { tipo: 'pagar' } } });
    intruso.enviar({ tipo: 'sinal' });
    await intruso.esperar('sinal');
    expect(intruso.mensagens.map((mensagem) => mensagem.tipo)).toEqual(['chegou', 'mesa', 'sinal']);
  });

  it('encerra quem manda uma mensagem gigante', async () => {
    const intruso = await new AbaNaRede().chegar(null);
    intruso.enviarTexto('x'.repeat(50_000));
    expect(await intruso.encerramento).toBe(1009);
  });

  it('encerra quem manda mensagens sem parar', async () => {
    const intruso = await new AbaNaRede().chegar(null);
    for (let contagem = 0; contagem < 600; contagem++) intruso.enviarTexto('{}');
    expect(await intruso.encerramento).toBe(1013);
  });

  it('recusa conexões em outro caminho', async () => {
    const soquete = new WebSocket(`ws://127.0.0.1:${porta}/outro-lugar`);
    await expect(new Promise((_, falhar) => soquete.on('error', falhar))).rejects.toThrow();
  });
});

describe('páginas', () => {
  /** Pede o caminho exatamente como foi escrito, sem o conserto que o "fetch" faz antes de enviar. */
  const pedir = (caminho: string, metodo = 'GET', cabecalhos = {}) =>
    new Promise<{ situacao: number; cabecalhos: Record<string, unknown>; corpo: Buffer }>((concluir, falhar) => {
      const requisicao = request({ host: '127.0.0.1', port: porta, path: caminho, method: metodo, headers: cabecalhos }, (resposta) => {
        const pedacos: Buffer[] = [];
        resposta.on('data', (pedaco: Buffer) => pedacos.push(pedaco));
        resposta.on('end', () => concluir({ situacao: resposta.statusCode ?? 0, cabecalhos: resposta.headers, corpo: Buffer.concat(pedacos) }));
      });
      requisicao.on('error', falhar);
      requisicao.end();
    });

  it('entrega o jogo, com o código da mesa no endereço', async () => {
    const { situacao, cabecalhos, corpo } = await pedir('/?mesa=espora-1234');
    expect(situacao).toBe(200);
    expect(cabecalhos['cache-control']).toBe('no-cache');
    expect(corpo.toString()).toContain('<title>Saloon</title>');
  });

  it('os arquivos com o conteúdo no nome valem para sempre', async () => {
    const { cabecalhos, corpo } = await pedir('/assets/jogo-abc123.js');
    expect(cabecalhos['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(cabecalhos['content-encoding']).toBeUndefined();
    expect(corpo.toString()).toBe(CODIGO_DO_JOGO);
  });

  it.each([
    ['gzip, deflate, br, zstd', 'br', brotliDecompressSync],
    ['gzip;q=1.0, deflate', 'gzip', gunzipSync],
  ])('para quem aceita "%s", manda a cópia em %s', async (aceitas, esperada, descompactar) => {
    const { cabecalhos, corpo } = await pedir('/assets/jogo-abc123.js', 'GET', { 'accept-encoding': aceitas });
    expect(cabecalhos['content-encoding']).toBe(esperada);
    expect(descompactar(corpo).toString()).toBe(CODIGO_DO_JOGO);
  });

  it.each([
    ['/assets/salao-abc123.bin', 'application/octet-stream', [1, 2, 3, 4]],
    ['/assets/baralho-abc123.webp', 'image/webp', [5, 6]],
  ])('entrega %s como %s', async (caminho, tipo, conteudo) => {
    const { cabecalhos, corpo } = await pedir(caminho, 'GET', { 'accept-encoding': 'gzip, br' });
    expect(cabecalhos['content-type']).toBe(tipo);
    expect([...corpo]).toEqual(conteudo);
  });

  it.each([
    ['/saude', 200],
    ['//', 302],
    ['/mesa-errada', 302],
    ['/nao-existe.js', 404],
    ['/segredo.env', 404],
    ['/assets/jogo-abc123.js.br', 404],
    ['/../package.json', 404],
    ['/%2e%2e/package.json', 404],
    ['/assets/../../package.json', 404],
  ])('responde %s com %i', async (caminho, situacaoEsperada) => {
    expect((await pedir(caminho)).situacao).toBe(situacaoEsperada);
  });

  it('só aceita leitura', async () => {
    expect((await pedir('/', 'POST')).situacao).toBe(405);
  });
});

describe('sorteio', () => {
  it('fica sempre entre 0 e 1, bem espalhado', () => {
    const sorteados = Array.from({ length: 4000 }, sorteioSeguro);
    expect(Math.min(...sorteados)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...sorteados)).toBeLessThan(1);
    const media = sorteados.reduce((soma, valor) => soma + valor, 0) / sorteados.length;
    expect(media).toBeGreaterThan(0.46);
    expect(media).toBeLessThan(0.54);
  });
});
