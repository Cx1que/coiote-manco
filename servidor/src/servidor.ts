import type { Sorteio } from '@coiote/compartilhado';
import { randomInt } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { Salao } from './Salao';
import { abrirConexoes } from './conexoes';
import { criarPaginas } from './paginas';

const FAIXA_DO_SORTEIO = 2 ** 47;

/** Sorteio criptográfico: ninguém consegue prever a próxima carta a partir das anteriores. */
export const sorteioSeguro: Sorteio = () => randomInt(0, FAIXA_DO_SORTEIO) / FAIXA_DO_SORTEIO;

export interface ServidorDoSaloon {
  http: Server;
  salao: Salao;
  encerrar: () => Promise<void>;
}

export function criarServidor(pastaDoJogo: string, sortear: Sorteio = sorteioSeguro): ServidorDoSaloon {
  const salao = new Salao(sortear);
  const http = createServer(criarPaginas(pastaDoJogo));
  const conexoes = abrirConexoes(http, salao);
  return {
    http,
    salao,
    encerrar: () =>
      new Promise((concluir) => {
        conexoes.encerrar();
        salao.encerrar();
        http.close(() => concluir());
      }),
  };
}
