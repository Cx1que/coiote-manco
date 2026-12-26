import type { Aparencia } from '@coiote/compartilhado';
import { Group, Mesh, Sphere, Vector2, Vector3, type BufferGeometry, type Bone, type ShaderMaterial } from 'three';
import { juntarPecas, lerCor, mudarBrilho } from '../desenho/pecas';
import { corParaATinta, criarTinta } from '../desenho/tinta';
import { pecasDoAcessorio } from './acessorios';
import { pecasDaBarba } from './barbas';
import { pecasDaCabeca } from './cabeca';
import { pecasDoCabelo } from './cabelos';
import { pecasDoChapeu } from './chapeus';
import { Esqueleto, QUANTIDADE_DE_JUNTAS, REPOUSO, type Junta } from './esqueleto';
import { pecasDasMaos } from './maos';
import { pecasDasSombras, pecasDoCopo, pecasDoTomate } from './objetosDaMao';
import { EXPRESSOES, OLHOS, corDaIrisDe, montarApuros, montarRosto, type Expressao } from './rosto';
import { pecasDaRoupa, type Traje } from './roupas';

/** Em primeira pessoa a cabeça some, porque a câmera fica dentro dela. */
export interface OpcoesDoBoneco {
  traje?: Traje | undefined;
  primeiraPessoa?: boolean;
}

/** Quanto os olhos andam dentro do rosto, em metros por radiano. */
const PASSO_DOS_OLHOS = 0.05;
const LIMITE_DOS_OLHOS = 0.0185;
/** Quanto o queixo desce com a boca toda aberta. */
const QUEDA_DO_QUEIXO = 0.019;
const ALTURA_DO_QUEIXO = REPOUSO.queixo.y - REPOUSO.cabeca.y;

/**
 * Um personagem montado: uma malha para o corpo, com roupa, cabelo e chapéu, e outra para o
 * rosto. São só dois desenhos por pessoa, e é a placa de vídeo que move os ossos.
 */
export class Boneco {
  readonly grupo = new Group();
  readonly ossos: Record<Junta, Bone>;
  readonly temChapeu: boolean;
  private readonly esqueleto = new Esqueleto();
  private readonly corpo: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly rosto: Mesh<BufferGeometry, ShaderMaterial> | null = null;
  /** Lágrimas e tomate, com a mesma tinta do rosto. */
  private readonly apuros: Mesh | null = null;
  private readonly expressoes = new Float32Array(EXPRESSOES.length);
  private readonly noRosto = { olhar: { value: new Vector2() }, sujeira: { value: 0 }, choro: { value: 0 }, tempo: { value: 0 } };

  constructor(escolhida: Aparencia, { traje = escolhida.roupa, primeiraPessoa = false }: OpcoesDoBoneco = {}) {
    const aparencia = { ...escolhida, corDoCabelo: corDosPelos(escolhida) };
    this.ossos = this.esqueleto.ossos;
    this.temChapeu = aparencia.chapeu !== 'nenhum';
    const tinta = criarTinta({ ossos: { quantidade: QUANTIDADE_DE_JUNTAS, matrizes: this.esqueleto.matrizes } });
    this.corpo = new Mesh(corpoDe(aparencia, traje, primeiraPessoa), tinta);
    this.grupo.add(this.corpo);
    if (primeiraPessoa) return;

    const { rosto } = aparencia;
    const tintaDoRosto = criarTinta({
      rosto: {
        ...this.noRosto,
        expressoes: { value: this.expressoes },
        iris: { value: corParaATinta(corDaIrisDe(rosto)) },
        tamanhoDoOlho: { value: new Vector2(OLHOS[rosto].menina, OLHOS[rosto].menina * 1.12) },
      },
    });
    this.rosto = new Mesh(guardarMalha(`rosto,${[rosto, aparencia.corDoCabelo, aparencia.barba, aparencia.tomDePele].join()}`, () => montarRosto(aparencia)), tintaDoRosto);
    this.apuros = new Mesh(guardarMalha(`apuros,${rosto}`, () => montarApuros(rosto)), tintaDoRosto);
    this.apuros.visible = false;
    this.rosto.matrixAutoUpdate = false;
    this.rosto.add(this.apuros);
    this.grupo.add(this.rosto);
  }

  expressar(valores: Readonly<Record<Expressao, number>>): void {
    EXPRESSOES.forEach((expressao, indice) => (this.expressoes[indice] = valores[expressao]));
    this.ossos.queixo.position.y = ALTURA_DO_QUEIXO - Math.max(0, valores.abrir) * QUEDA_DO_QUEIXO;
  }

  mirarOsOlhos(giro: number, inclinacao: number): void {
    const { olhar } = this.noRosto;
    olhar.value.set(giro * PASSO_DOS_OLHOS, -inclinacao * PASSO_DOS_OLHOS).clampLength(0, LIMITE_DOS_OLHOS);
  }

  /** De 0 a 1: o tamanho das lágrimas que saltam dos olhos. Os segundos dizem onde cada uma está. */
  chorar(quanto: number, segundos: number): void {
    this.noRosto.choro.value = quanto;
    this.noRosto.tempo.value = segundos % 3600;
  }

  /** O tomate escorre e some no último segundo. */
  sujar(segundosQueFaltam: number): void {
    this.noRosto.sujeira.value = Math.min(1, Math.max(0, segundosQueFaltam));
  }

  /** Passa a pose dos ossos para a placa de vídeo. */
  atualizar(): void {
    this.esqueleto.atualizar();
    this.corpo.material.uniformsNeedUpdate = true;
    if (!this.rosto) return;
    this.esqueleto.copiarMatriz('cabeca', this.rosto.matrix);
    this.rosto.matrixWorldNeedsUpdate = true;
    this.rosto.material.uniformsNeedUpdate = true;
    this.apuros!.visible = this.noRosto.choro.value > 0.01 || this.noRosto.sujeira.value > 0.01;
  }

  descartar(): void {
    this.corpo.material.dispose();
    this.rosto?.material.dispose();
  }
}

/** Barba e sobrancelha quase da cor da pele sumiriam no rosto: nesse caso, os pelos escurecem. */
function corDosPelos({ corDoCabelo, tomDePele }: Aparencia): string {
  const pele = lerCor(tomDePele);
  const diferenca = lerCor(corDoCabelo).reduce((soma, tom, canal) => soma + Math.abs(tom - pele[canal]!), 0);
  return diferenca < 0.12 ? mudarBrilho(corDoCabelo, -0.1) : corDoCabelo;
}

// ---------------------------------------------------------------------------
// Malhas, compartilhadas entre personagens iguais e entre a cena e os retratos
// ---------------------------------------------------------------------------

const MALHAS_GUARDADAS = 20;
const malhasProntas = new Map<string, BufferGeometry>();
/** Um corpo se mexe bem mais que a malha parada; esta esfera cobre os braços esticados. */
const ALCANCE = new Sphere(new Vector3(0, 0.95, 0.15), 0.82);

/** Quando a lista enche, sai a que está há mais tempo sem uso; se ainda aparecer, a placa de vídeo a recebe de novo. */
function guardarMalha(chave: string, montar: () => BufferGeometry): BufferGeometry {
  let malha = malhasProntas.get(chave);
  if (!malha) {
    malha = montar();
    malha.boundingSphere = ALCANCE;
  }
  malhasProntas.delete(chave);
  malhasProntas.set(chave, malha);
  if (malhasProntas.size > MALHAS_GUARDADAS) {
    const [chaveMaisAntiga, malhaMaisAntiga] = malhasProntas.entries().next().value!;
    malhaMaisAntiga.dispose();
    malhasProntas.delete(chaveMaisAntiga);
  }
  return malha;
}

function corpoDe(aparencia: Aparencia, traje: Traje, primeiraPessoa: boolean): BufferGeometry {
  const { rosto, tomDePele, cabelo, corDoCabelo, barba, corDaRoupa, chapeu, corDoChapeu, acessorio } = aparencia;
  const usaChapeu = chapeu !== 'nenhum';
  return guardarMalha(['corpo', ...Object.values(aparencia), traje, primeiraPessoa].join(), () =>
    juntarPecas([
      ...pecasDaRoupa(traje, rosto, corDaRoupa, tomDePele, acessorio === 'lenco'),
      ...pecasDasMaos(tomDePele),
      ...pecasDoCopo(),
      ...pecasDoTomate(),
      ...pecasDasSombras(),
      ...(primeiraPessoa
        ? []
        : [
            ...pecasDaCabeca(rosto, tomDePele, usaChapeu),
            ...pecasDoCabelo(cabelo, rosto, corDoCabelo, usaChapeu, traje),
            ...pecasDaBarba(barba, rosto, corDoCabelo, tomDePele, traje),
            ...pecasDoChapeu(chapeu, corDoChapeu),
            ...pecasDoAcessorio(acessorio, rosto, corDaRoupa, traje),
          ]),
    ]),
  );
}

export type { Expressao, Traje };
