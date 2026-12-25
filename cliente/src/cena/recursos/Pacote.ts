/** Vetores numéricos que vêm nos arquivos .bin das malhas. */
type Vetor = Uint8Array | Int8Array | Uint16Array | Int16Array | Uint32Array | Float32Array;
type TipoDoVetor = 'u8' | 'i8' | 'u16' | 'i16' | 'u32' | 'f32';

interface Cabecalho<Meta> {
  meta: Meta & { caixas?: Record<string, number[]>; escalas?: Record<string, number> };
  vetores: Record<string, [tipo: TipoDoVetor, inicio: number, quantidade: number]>;
}

const LEITORES: Record<TipoDoVetor, new (origem: ArrayBuffer, inicio: number, quantidade: number) => Vetor> = {
  u8: Uint8Array,
  i8: Int8Array,
  u16: Uint16Array,
  i16: Int16Array,
  u32: Uint32Array,
  f32: Float32Array,
};

/**
 * Arquivo de malhas do jogo: o tamanho do cabeçalho, o cabeçalho em JSON e os vetores em
 * seguida. As medidas vêm em números pequenos, para o arquivo ficar leve.
 */
export class Pacote<Meta = unknown> {
  readonly meta: Meta;
  private readonly cabecalho: Cabecalho<Meta>;
  private readonly inicioDosVetores: number;

  constructor(private readonly dados: ArrayBuffer) {
    const tamanhoDoCabecalho = new DataView(dados).getUint32(0, true);
    this.cabecalho = JSON.parse(new TextDecoder().decode(new Uint8Array(dados, 4, tamanhoDoCabecalho))) as Cabecalho<Meta>;
    this.inicioDosVetores = 4 + tamanhoDoCabecalho;
    this.meta = this.cabecalho.meta;
  }

  tem(nome: string): boolean {
    return nome in this.cabecalho.vetores;
  }

  vetor<Tipo extends Vetor>(nome: string): Tipo {
    const lugar = this.cabecalho.vetores[nome];
    if (!lugar) throw new Error(`A malha "${nome}" não existe no arquivo.`);
    const [tipo, inicio, quantidade] = lugar;
    return new LEITORES[tipo](this.dados, this.inicioDosVetores + inicio, quantidade) as Tipo;
  }

  /** Posições em metros, a partir de frações da caixa que envolve a peça. */
  posicoes(nome: string): Float32Array {
    const caixa = this.cabecalho.meta.caixas![nome]!;
    const fracoes = this.vetor<Uint16Array>(nome);
    const posicoes = new Float32Array(fracoes.length);
    for (let indice = 0; indice < fracoes.length; indice++) {
      const eixo = indice % 3;
      const minimo = caixa[eixo]!;
      posicoes[indice] = minimo + (fracoes[indice]! / 65535) * (caixa[eixo + 3]! - minimo);
    }
    return posicoes;
  }

  /** Deslocamentos de uma expressão do rosto, em metros. */
  deslocamentos(nome: string): Float32Array {
    const escala = this.cabecalho.meta.escalas![nome]!;
    return Float32Array.from(this.vetor<Int8Array>(nome), (valor) => valor * escala);
  }
}
