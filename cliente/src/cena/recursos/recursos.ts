import { NoColorSpace, TextureLoader, type Texture } from 'three';

const ENDERECOS = import.meta.glob<string>('../../recursos/*.webp', { query: '?url', import: 'default', eager: true });

function enderecoDe(caminho: string): string {
  const endereco = ENDERECOS[`../../recursos/${caminho}`];
  if (!endereco) throw new Error(`O arquivo "${caminho}" não faz parte do jogo.`);
  return endereco;
}

/** Quantos arquivos já chegaram e se algum foi dado como perdido, para a tela de abertura. */
export const andamento = { pedidos: 0, prontos: 0, perdeuArquivo: false };

const guardadas = new Map<string, Promise<Texture>>();
const carregador = new TextureLoader();

/** Quanto esperar antes de insistir, quando a internet falha no meio do caminho. */
const ESPERAS_ENTRE_TENTATIVAS = [1000, 2000, 4000, 8000];

async function buscarInsistindo<Recurso>(buscar: () => Promise<Recurso>): Promise<Recurso> {
  for (const espera of ESPERAS_ENTRE_TENTATIVAS) {
    try {
      return await buscar();
    } catch {
      await new Promise((continuar) => window.setTimeout(continuar, espera));
    }
  }
  return buscar();
}

/** Cada imagem é buscada uma vez; se nem insistindo ela vier, o próximo pedido começa de novo. */
export function carregarTextura(caminho: string): Promise<Texture> {
  const guardada = guardadas.get(caminho);
  if (guardada) return guardada;
  andamento.pedidos++;
  const endereco = enderecoDe(caminho);
  const pedido = buscarInsistindo(() => carregador.loadAsync(endereco)).then(
    (textura) => {
      andamento.prontos++;
      // As cores da imagem vão para a tela como foram pintadas, sem conversão.
      textura.colorSpace = NoColorSpace;
      textura.anisotropy = 4;
      return textura;
    },
    (erro: unknown) => {
      andamento.pedidos--;
      andamento.perdeuArquivo = true;
      guardadas.delete(caminho);
      throw erro;
    },
  );
  guardadas.set(caminho, pedido);
  return pedido;
}
