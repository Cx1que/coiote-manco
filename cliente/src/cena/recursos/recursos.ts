import { NoColorSpace, SRGBColorSpace, Texture, TextureLoader } from 'three';
import { Pacote } from './Pacote';

const ENDERECOS = import.meta.glob<string>(['../../recursos/**/*.{bin,webp}', '!../../recursos/interface/*'], { query: '?url', import: 'default', eager: true });

function enderecoDe(caminho: string): string {
  const endereco = ENDERECOS[`../../recursos/${caminho}`];
  if (!endereco) throw new Error(`O arquivo "${caminho}" não faz parte do jogo.`);
  return endereco;
}

/** Quantos arquivos já chegaram e se algum foi dado como perdido, para a tela de abertura. */
export const andamento = { pedidos: 0, prontos: 0, perdeuArquivo: false };

const guardados = new Map<string, Promise<unknown>>();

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

/** Cada arquivo é buscado uma vez; se nem insistindo ele vier, o próximo pedido começa de novo. */
function buscarUmaVez<Recurso>(caminho: string, buscar: (endereco: string) => Promise<Recurso>): Promise<Recurso> {
  const guardado = guardados.get(caminho) as Promise<Recurso> | undefined;
  if (guardado) return guardado;
  andamento.pedidos++;
  const endereco = enderecoDe(caminho);
  const pedido = buscarInsistindo(() => buscar(endereco)).then(
    (recurso) => {
      andamento.prontos++;
      return recurso;
    },
    (erro: unknown) => {
      andamento.pedidos--;
      andamento.perdeuArquivo = true;
      guardados.delete(caminho);
      throw erro;
    },
  );
  guardados.set(caminho, pedido);
  return pedido;
}

export function carregarPacote<Meta>(caminho: string): Promise<Pacote<Meta>> {
  return buscarUmaVez(caminho, async (endereco) => {
    const resposta = await fetch(endereco);
    if (!resposta.ok) throw new Error(`Não foi possível baixar "${caminho}" (${resposta.status}).`);
    return new Pacote<Meta>(await resposta.arrayBuffer());
  });
}

const carregador = new TextureLoader();

/** `cor` para imagens que aparecem na tela; sem ele, para mapas de relevo. */
export function carregarTextura(caminho: string, uso: 'cor' | 'relevo' = 'cor'): Promise<Texture> {
  return buscarUmaVez(caminho, async (endereco) => {
    const textura = await carregador.loadAsync(endereco);
    textura.colorSpace = uso === 'cor' ? SRGBColorSpace : NoColorSpace;
    textura.anisotropy = 4;
    return textura;
  });
}
