import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const PASTA_DO_JOGO_MONTADO = 'dist';

export default defineConfig({
  plugins: [react(), deixarCopiasCompactadas()],
  // Em desenvolvimento, a conversa com a mesa (CAMINHO_DA_CONEXAO) passa pelo Vite até o servidor.
  server: { proxy: { '/ao-vivo': { target: 'ws://127.0.0.1:3000', ws: true } } },
  build: {
    outDir: PASTA_DO_JOGO_MONTADO,
    target: 'es2022',
    // As fontes e as imagens da interface são pequenas e entram direto no CSS. As malhas e as
    // texturas ficam em arquivos próprios, que o navegador guarda de uma visita para a outra.
    assetsInlineLimit: (arquivo) => /\.woff2$|recursos\/interface\//.test(arquivo),
    chunkSizeWarningLimit: 1600,
  },
});

/** O servidor do plano gratuito tem pouco processador: ele só entrega o que já sai compactado daqui. */
function deixarCopiasCompactadas(): Plugin {
  return {
    name: 'copias-compactadas',
    apply: 'build',
    closeBundle() {
      const arquivos = readdirSync(PASTA_DO_JOGO_MONTADO, { recursive: true, encoding: 'utf8' }).filter((arquivo) => /\.(html|js|css|bin)$/.test(arquivo));
      for (const arquivo of arquivos) {
        const caminho = join(PASTA_DO_JOGO_MONTADO, arquivo);
        const conteudo = readFileSync(caminho);
        writeFileSync(`${caminho}.br`, brotliCompressSync(conteudo, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } }));
        writeFileSync(`${caminho}.gz`, gzipSync(conteudo, { level: 9 }));
      }
    },
  };
}
