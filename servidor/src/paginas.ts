import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, sep } from 'node:path';

const TIPOS_DE_ARQUIVO: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  // Malhas do saloon e dos personagens.
  '.bin': 'application/octet-stream',
};

/** Cópias compactadas que a montagem do jogo deixa ao lado dos arquivos, da melhor para a mais aceita. */
const COMPACTACOES = [
  { nome: 'br', extensao: '.br' },
  { nome: 'gzip', extensao: '.gz' },
] as const;
type Compactacao = (typeof COMPACTACOES)[number]['nome'];

/** A página só conversa com o próprio servidor; nada de fora entra nela. */
const POLITICA_DE_CONTEUDO = [
  "default-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self' ws: wss:",
  "base-uri 'none'",
  "frame-ancestors 'self'",
].join('; ');

interface Arquivo {
  tipo: string;
  original: Buffer;
  compactados: Partial<Record<Compactacao, Buffer>>;
  /** Os arquivos de "assets" levam o conteúdo no nome: se mudam, mudam de endereço. */
  nuncaMuda: boolean;
}

export type Paginas = (requisicao: IncomingMessage, resposta: ServerResponse) => void;

/** Serve o jogo já montado, direto da memória. */
export function criarPaginas(pastaDoJogo: string): Paginas {
  const arquivos = carregarArquivos(pastaDoJogo);

  return (requisicao, resposta) => {
    const caminho = lerCaminho(requisicao);
    if (caminho === '/saude') return responderTexto(resposta, 200, 'ok');
    if (requisicao.method !== 'GET' && requisicao.method !== 'HEAD') return responderTexto(resposta, 405, 'Método não permitido');
    if (arquivos.size === 0) return responderTexto(resposta, 503, 'O jogo ainda não foi montado. Rode "npm run build".');

    const arquivo = arquivos.get(caminho === '/' ? '/index.html' : caminho);
    if (arquivo) return responderArquivo(requisicao, resposta, arquivo);
    if (extname(caminho)) return responderTexto(resposta, 404, 'Não encontrado');
    // Endereço digitado errado leva para a entrada, em vez de uma página de erro.
    resposta.writeHead(302, { Location: '/' }).end();
  };
}

/** Só o caminho, sem o que vem depois do "?". */
export function lerCaminho(requisicao: IncomingMessage): string {
  return (requisicao.url ?? '/').split('?', 1)[0]!;
}

function responderArquivo(requisicao: IncomingMessage, resposta: ServerResponse, arquivo: Arquivo): void {
  const aceitas = String(requisicao.headers['accept-encoding'] ?? '').split(',').map((item) => item.split(';', 1)[0]!.trim());
  const compactacao = COMPACTACOES.map(({ nome }) => nome).find((nome) => aceitas.includes(nome) && arquivo.compactados[nome]);
  const conteudo = (compactacao && arquivo.compactados[compactacao]) ?? arquivo.original;
  resposta.writeHead(200, {
    'Content-Type': arquivo.tipo,
    'Content-Length': conteudo.length,
    'Cache-Control': arquivo.nuncaMuda ? 'public, max-age=31536000, immutable' : 'no-cache',
    'Content-Security-Policy': POLITICA_DE_CONTEUDO,
    'X-Content-Type-Options': 'nosniff',
    // O endereço leva o código da mesa: ele não deve vazar para outros sites.
    'Referrer-Policy': 'no-referrer',
    Vary: 'Accept-Encoding',
    ...(compactacao ? { 'Content-Encoding': compactacao } : {}),
  });
  resposta.end(requisicao.method === 'HEAD' ? undefined : conteudo);
}

function responderTexto(resposta: ServerResponse, situacao: number, texto: string): void {
  resposta.writeHead(situacao, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }).end(texto);
}

function carregarArquivos(pastaDoJogo: string): Map<string, Arquivo> {
  const arquivos = new Map<string, Arquivo>();
  if (!existsSync(pastaDoJogo)) return arquivos;

  for (const caminhoNaPasta of readdirSync(pastaDoJogo, { recursive: true, encoding: 'utf8' })) {
    const caminhoCompleto = join(pastaDoJogo, caminhoNaPasta);
    const tipo = TIPOS_DE_ARQUIVO[extname(caminhoCompleto)];
    if (!tipo || !statSync(caminhoCompleto).isFile()) continue;

    const endereco = `/${caminhoNaPasta.split(sep).join('/')}`;
    arquivos.set(endereco, {
      tipo,
      original: readFileSync(caminhoCompleto),
      compactados: Object.fromEntries(
        COMPACTACOES.filter(({ extensao }) => existsSync(caminhoCompleto + extensao)).map(({ nome, extensao }) => [nome, readFileSync(caminhoCompleto + extensao)]),
      ),
      nuncaMuda: endereco.startsWith('/assets/'),
    });
  }
  return arquivos;
}
