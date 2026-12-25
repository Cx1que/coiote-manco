import { networkInterfaces } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { criarServidor } from './servidor';

const PORTA = Number(process.env['PORT'] ?? 3000);
/** O caminho é o mesmo rodando de "src" (desenvolvimento) ou de "dist" (no ar). */
const PASTA_DO_JOGO = resolve(dirname(fileURLToPath(import.meta.url)), '../../cliente/dist');
const MILISSEGUNDOS_PARA_DESLIGAR = 5000;

const emDesenvolvimento = process.argv.includes('--desenvolvimento');
const servidor = criarServidor(PASTA_DO_JOGO);

servidor.http.listen(PORTA, '0.0.0.0', () => {
  // Em desenvolvimento quem mostra o jogo é o Vite; daqui só saem as mesas.
  if (emDesenvolvimento) return console.log(`Mesas prontas na porta ${PORTA}. Abra o endereço que o Vite mostrar.`);
  console.log(`Saloon aberto em http://localhost:${PORTA}`);
  for (const endereco of enderecosNaRede()) console.log(`Na mesma rede Wi-Fi: http://${endereco}:${PORTA}`);
});

for (const sinal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(sinal, () => {
    setTimeout(() => process.exit(0), MILISSEGUNDOS_PARA_DESLIGAR).unref();
    void servidor.encerrar().then(() => process.exit(0));
  });
}

function enderecosNaRede(): string[] {
  return Object.values(networkInterfaces())
    .flatMap((enderecos) => enderecos ?? [])
    .filter(({ family, internal }) => family === 'IPv4' && !internal)
    .map(({ address }) => address);
}
