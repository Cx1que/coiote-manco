import { ABERTA_EM_OUTRO_LUGAR, CAMINHO_DA_CONEXAO, type MensagemDoServidor } from '@coiote/compartilhado';
import type { Server } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import type { Salao } from './Salao';
import { Visita } from './Visita';
import { lerCaminho } from './paginas';

const TAMANHO_MAXIMO_DA_MENSAGEM = 2048;
const MAXIMO_DE_CONEXOES = 600;
const MILISSEGUNDOS_ENTRE_CHECAGENS = 15_000;

/** Códigos de encerramento do próprio WebSocket: nos dois casos, o jogo tenta de novo sozinho. */
const SERVIDOR_REINICIANDO = 1012;
const TENTE_MAIS_TARDE = 1013;

/** Recebe os navegadores e descobre quem caiu sem avisar. */
export function abrirConexoes(servidorHttp: Server, salao: Salao): { encerrar: () => void } {
  const servidorDeConexoes = new WebSocketServer({ noServer: true, maxPayload: TAMANHO_MAXIMO_DA_MENSAGEM });
  const responderam = new WeakSet<WebSocket>();

  servidorHttp.on('upgrade', (requisicao, soquete, cabeca) => {
    if (lerCaminho(requisicao) !== CAMINHO_DA_CONEXAO) return soquete.destroy();
    servidorDeConexoes.handleUpgrade(requisicao, soquete, cabeca, (conexao) => {
      if (servidorDeConexoes.clients.size > MAXIMO_DE_CONEXOES) return conexao.close(TENTE_MAIS_TARDE, 'Saloon lotado');
      responderam.add(conexao);
      conexao.on('pong', () => responderam.add(conexao));
      receberVisita(conexao, salao);
    });
  });

  const checagem = setInterval(() => {
    for (const conexao of servidorDeConexoes.clients) {
      // Celular sem sinal ou notebook fechado: a conexão morreu, mas ninguém avisou.
      if (!responderam.delete(conexao)) conexao.terminate();
      else conexao.ping();
    }
  }, MILISSEGUNDOS_ENTRE_CHECAGENS);

  return {
    encerrar: () => {
      clearInterval(checagem);
      for (const conexao of servidorDeConexoes.clients) conexao.close(SERVIDOR_REINICIANDO, 'Servidor reiniciando');
      servidorDeConexoes.close();
    },
  };
}

function receberVisita(conexao: WebSocket, salao: Salao): void {
  const visita = new Visita(salao, {
    enviar: (mensagem: MensagemDoServidor) => {
      if (conexao.readyState === conexao.OPEN) conexao.send(JSON.stringify(mensagem));
    },
    encerrarPorTroca: () => conexao.close(ABERTA_EM_OUTRO_LUGAR, 'Mesa aberta em outro lugar'),
    encerrarPorExcesso: () => conexao.close(TENTE_MAIS_TARDE, 'Mensagens demais'),
    encerrarPorLotacao: () => conexao.close(TENTE_MAIS_TARDE, 'Saloon lotado'),
  });
  conexao.on('message', (dados, eBinario) => {
    if (!eBinario) visita.receber(String(dados));
  });
  conexao.on('close', () => visita.irEmbora());
  conexao.on('error', () => conexao.terminate());
}
