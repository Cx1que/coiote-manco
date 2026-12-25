import type { Acessorio, Aparencia, Barba, Chapeu, Rosto, Roupa } from '@coiote/compartilhado';
import {
  BufferAttribute,
  BufferGeometry,
  Euler,
  Group,
  Matrix4,
  Mesh,
  Quaternion,
  SkinnedMesh,
  Vector3,
  type Bone,
  type Color,
  type Material,
  type Object3D,
  type Texture,
} from 'three';
import type { Pacote } from '../recursos/Pacote';
import { carregarPacote, carregarTextura } from '../recursos/recursos';
import { criarEsqueleto, type Corpo, type Esqueleto, type Junta, type MetaDosRostos } from './esqueleto';
import {
  criarMaterialDaLente,
  criarMaterialDaPele,
  criarMaterialDePelo,
  criarMaterialDoTecido,
  criarMaterialDosOlhos,
  criarMaterialPintado,
  corDoPelo,
  tingirTecido,
  tomDaPele,
} from './materiais';

/** Roupas do editor e as que o jogo veste por conta própria. */
export type Traje = Roupa | 'dealer' | 'barril';
export const EXPRESSOES = ['piscar', 'sorriso', 'abrir', 'surpresa', 'brava', 'triste'] as const;
export type Expressao = (typeof EXPRESSOES)[number];

/** Em primeira pessoa a cabeça some, porque a câmera fica dentro dela. */
export interface OpcoesDoBoneco {
  traje?: Traje | undefined;
  primeiraPessoa?: boolean;
}

// ---------------------------------------------------------------------------
// Geometrias, compartilhadas entre os personagens parecidos
// ---------------------------------------------------------------------------

const geometrias = new Map<string, BufferGeometry>();

function guardarGeometria(chave: string, montar: () => BufferGeometry): BufferGeometry {
  let geometria = geometrias.get(chave);
  if (!geometria) geometrias.set(chave, (geometria = montar()));
  return geometria;
}

interface PartesDaMalha {
  posicoes: string;
  normais: string;
  indices: string | string[];
  uv: string;
  pesos?: { juntas: string; pesos: string };
}

function lerMalha(pacote: Pacote<unknown>, partes: PartesDaMalha): BufferGeometry {
  const geometria = new BufferGeometry();
  geometria.setAttribute('position', new BufferAttribute(pacote.posicoes(partes.posicoes), 3));
  geometria.setAttribute('normal', new BufferAttribute(pacote.vetor<Int8Array>(partes.normais), 3, true));
  geometria.setAttribute('uv', new BufferAttribute(pacote.vetor<Uint16Array>(partes.uv), 2, true));
  if (partes.pesos) {
    geometria.setAttribute('skinIndex', new BufferAttribute(pacote.vetor<Uint8Array>(partes.pesos.juntas), 4));
    geometria.setAttribute('skinWeight', new BufferAttribute(pacote.vetor<Uint8Array>(partes.pesos.pesos), 4, true));
  }
  geometria.setIndex(new BufferAttribute(juntarIndices(pacote, [partes.indices].flat()), 1));
  return geometria;
}

function juntarIndices(pacote: Pacote<unknown>, nomes: string[]): Uint16Array | Uint32Array {
  const pedacos = nomes.map((nome) => pacote.vetor<Uint16Array | Uint32Array>(nome));
  if (pedacos.length === 1) return pedacos[0]!;
  const juntos = new Uint32Array(pedacos.reduce((soma, pedaco) => soma + pedaco.length, 0));
  let inicio = 0;
  for (const pedaco of pedacos) {
    juntos.set(pedaco, inicio);
    inicio += pedaco.length;
  }
  return juntos;
}

/** Prende tudo em uma junta só (a cabeça, por exemplo). */
function prenderNaJunta(geometria: BufferGeometry, indiceDaJunta: number): void {
  const quantidade = geometria.getAttribute('position').count;
  const juntas = new Uint8Array(quantidade * 4);
  const pesos = new Uint8Array(quantidade * 4);
  for (let vertice = 0; vertice < quantidade; vertice++) {
    juntas[vertice * 4] = indiceDaJunta;
    pesos[vertice * 4] = 255;
  }
  geometria.setAttribute('skinIndex', new BufferAttribute(juntas, 4));
  geometria.setAttribute('skinWeight', new BufferAttribute(pesos, 4, true));
}

function porExpressoes(geometria: BufferGeometry, pacote: Pacote<unknown>, expressoes: readonly Expressao[], nomear: (expressao: Expressao) => string): void {
  geometria.morphTargetsRelative = true;
  geometria.morphAttributes['position'] = expressoes.map((expressao) => {
    const atributo = new BufferAttribute(pacote.deslocamentos(nomear(expressao)), 3);
    atributo.name = expressao;
    return atributo;
  });
}

// ---------------------------------------------------------------------------
// Boneco
// ---------------------------------------------------------------------------

/** Um personagem montado: ossos para mexer e malhas presas neles. */
export class Boneco {
  readonly grupo = new Group();
  readonly ossos: Record<Junta, Bone>;
  readonly repouso: Record<Junta, Vector3>;
  /** Para levantar em um cumprimento. */
  chapeu: Object3D | null = null;
  /** Quanto do rosto está sujo de tomate, de 0 a 1. */
  sujeira = { value: 0 };
  private readonly comExpressao: Mesh[] = [];
  private readonly materiais: Material[] = [];

  constructor(private readonly esqueleto: Esqueleto) {
    this.ossos = esqueleto.ossos;
    this.repouso = esqueleto.repouso;
    this.grupo.add(esqueleto.raiz);
  }

  /** Malha que acompanha os ossos. */
  vestir(geometria: BufferGeometry, material: Material, { sombra = true } = {}): SkinnedMesh {
    const malha = new SkinnedMesh(geometria, material);
    malha.bind(this.esqueleto.esqueleto, malha.matrixWorld);
    malha.castShadow = sombra;
    malha.receiveShadow = true;
    // O corpo se mexe muito em volta da pose guardada; a conta de visibilidade erraria.
    malha.frustumCulled = false;
    if (geometria.morphAttributes['position']) this.comExpressao.push(malha);
    this.materiais.push(material);
    this.grupo.add(malha);
    return malha;
  }

  /** Cabelo e barba: o miolo opaco e, por cima, a franja translúcida das pontas. */
  vestirPelo(geometria: BufferGeometry, textura: Texture, tipo: 'cabelo' | 'fio', cor: Color, { sombra = true, aspereza = 0.58 } = {}): void {
    for (const camada of ['miolo', 'franja'] as const) {
      const material = criarMaterialDePelo(textura, tipo, camada, aspereza);
      material.color.copy(cor);
      this.vestir(geometria, material, { sombra: sombra && camada === 'miolo' });
    }
  }

  /** Objeto rígido pendurado em um osso, com o lugar dado no espaço do personagem em repouso. */
  pendurar(junta: Junta, objeto: Object3D): void {
    objeto.position.sub(this.repouso[junta]);
    this.ossos[junta].add(objeto);
    objeto.traverse((parte) => {
      if (parte instanceof Mesh) this.materiais.push(parte.material as Material);
    });
  }

  expressar(valores: Readonly<Record<Expressao, number>>): void {
    for (const malha of this.comExpressao) {
      for (const [nome, indice] of Object.entries(malha.morphTargetDictionary!)) malha.morphTargetInfluences![indice] = valores[nome as Expressao];
    }
  }

  /** O tomate escorre e some no último segundo. */
  sujar(segundosQueFaltam: number): void {
    this.sujeira.value = Math.min(1, Math.max(0, segundosQueFaltam));
  }

  descartar(): void {
    for (const material of this.materiais) material.dispose();
    this.esqueleto.esqueleto.dispose();
  }
}

/** Busca os arquivos que faltam e monta o personagem inteiro. */
export async function montarBoneco(aparencia: Aparencia, { traje = aparencia.roupa, primeiraPessoa = false }: OpcoesDoBoneco = {}): Promise<Boneco> {
  const { rosto } = aparencia;
  const [rostos, vestir, porPernas, porLenco, cabeca] = await Promise.all([
    carregarPacote<MetaDosRostos>('personagens/rostos.bin'),
    prepararRoupa(traje),
    traje === 'vestido' ? null : prepararRoupa('pernas'),
    aparencia.acessorio === 'lenco' ? prepararRoupa('lenco') : null,
    primeiraPessoa ? null : prepararCabeca(aparencia, traje),
  ]);
  const boneco = new Boneco(criarEsqueleto(rostos, rosto));
  const { corpo } = rostos.meta.rostos[rosto];
  vestirPele(boneco, rostos, aparencia, traje, primeiraPessoa, await carregarTextura(`personagens/pele-${rosto}.webp`));
  vestir(boneco, corpo, aparencia.corDaRoupa);
  porPernas?.(boneco, corpo, aparencia.corDaRoupa);
  porLenco?.(boneco, corpo, aparencia.corDaRoupa);
  cabeca?.(boneco, rostos);
  return boneco;
}

/** Quanto de pelo curto cada barba pinta na pele: couro cabeludo, barba, bigode e cavanhaque. */
const PELO_CURTO: Record<Barba, [barba: number, bigode: number, cavanhaque: number]> = {
  nenhuma: [0, 0, 0],
  porFazer: [0.62, 0.62, 0],
  bigode: [0, 0.8, 0],
  cavanhaque: [0, 0.75, 0.85],
  cheia: [0.92, 0.85, 0],
  longa: [0.95, 0.9, 0],
};

function vestirPele(boneco: Boneco, pacote: Pacote<MetaDosRostos>, aparencia: Aparencia, traje: Traje, primeiraPessoa: boolean, textura: Parameters<typeof criarMaterialDaPele>[0]): void {
  const { rosto, tomDePele, cabelo, corDoCabelo, barba } = aparencia;
  const mostraColo = traje === 'vestido';
  const indices = [...(primeiraPessoa ? [] : ['indicesCabeca']), 'indicesMaos', ...(mostraColo ? ['indicesColo'] : [])];
  const geometria = guardarGeometria(['pele', rosto, ...indices].join(), () => {
    const malha = lerMalha(pacote, { posicoes: `posicoes.${rosto}`, normais: `normais.${rosto}`, uv: 'uv', indices, pesos: { juntas: 'juntas', pesos: 'pesos' } });
    malha.setAttribute('pelo', new BufferAttribute(pacote.vetor<Uint8Array>('pelo'), 4, true));
    if (!primeiraPessoa) porExpressoes(malha, pacote, EXPRESSOES, (expressao) => `expressao.${expressao}`);
    return malha;
  });
  const { material, pelos } = criarMaterialDaPele(textura, boneco.sujeira);
  material.color.copy(tomDaPele(tomDePele));
  pelos.cor.set(corDoCabelo);
  pelos.quanto.set(cabelo === 'careca' ? 0.22 : 0.95, ...PELO_CURTO[barba]);
  boneco.vestir(geometria, material);
}

// ---------------------------------------------------------------------------
// Cabeça: olhos, pelos, cabelo e chapéu
// ---------------------------------------------------------------------------

type Montagem = (boneco: Boneco, rostos: Pacote<MetaDosRostos>) => void;

async function prepararCabeca(aparencia: Aparencia, traje: Traje): Promise<Montagem> {
  const montagens = await Promise.all([
    prepararOlhos(aparencia.rosto),
    prepararSobrancelhas(aparencia),
    prepararBarba(aparencia),
    prepararCabelo(aparencia, traje),
    prepararChapeu(aparencia),
    prepararAcessorio(aparencia),
  ]);
  return (boneco, rostos) => montagens.forEach((montar) => montar(boneco, rostos));
}

async function prepararOlhos(rosto: Rosto): Promise<Montagem> {
  const [pacote, textura] = await Promise.all([carregarPacote('personagens/olhos.bin'), carregarTextura('personagens/olhos.webp')]);
  return (boneco) => {
    const geometria = guardarGeometria(`olhos,${rosto}`, () => {
      const malha = lerMalha(pacote, {
        posicoes: `posicoes.${rosto}`, normais: `normais.${rosto}`, uv: `uv.${rosto}`, indices: 'indices', pesos: { juntas: 'juntas', pesos: 'pesos' },
      });
      porExpressoes(malha, pacote, ['abrir'], () => 'expressao.abrir');
      return malha;
    });
    boneco.vestir(geometria, criarMaterialDosOlhos(textura), { sombra: false });
  };
}

const EXPRESSOES_DAS_SOBRANCELHAS = ['piscar', 'sorriso', 'surpresa', 'brava', 'triste'] as const;
const EXPRESSOES_DA_BARBA = ['abrir', 'sorriso', 'triste'] as const;

async function prepararSobrancelhas({ rosto, corDoCabelo }: Aparencia): Promise<Montagem> {
  const [pacote, textura] = await Promise.all([carregarPacote('personagens/sobrancelhas.bin'), carregarTextura('personagens/pelos.webp')]);
  return (boneco, rostos) => {
    const geometria = guardarGeometria(`sobrancelhas,${rosto}`, () => {
      const malha = lerMalha(pacote, { posicoes: `posicoes.${rosto}`, normais: `normais.${rosto}`, uv: `uv.${rosto}`, indices: `indices.${rosto}` });
      prenderNaJunta(malha, rostos.meta.juntas.indexOf('cabeca'));
      porExpressoes(malha, pacote, EXPRESSOES_DAS_SOBRANCELHAS, (expressao) => `expressao.${expressao}.${rosto}`);
      return malha;
    });
    boneco.vestirPelo(geometria, textura, 'cabelo', corDoPelo(corDoCabelo, 'fio').multiplyScalar(1.3), { sombra: false });
  };
}

async function prepararBarba({ rosto, barba, corDoCabelo }: Aparencia): Promise<Montagem> {
  if (barba === 'nenhuma' || barba === 'porFazer') return () => {};
  const [pacote, textura] = await Promise.all([carregarPacote('personagens/barbas.bin'), carregarTextura('personagens/pelos.webp')]);
  return (boneco, rostos) => {
    const geometria = guardarGeometria(`barba,${barba},${rosto}`, () => {
      const malha = lerMalha(pacote, { posicoes: `${barba}.posicoes.${rosto}`, normais: `${barba}.normais.${rosto}`, uv: `${barba}.uv`, indices: `${barba}.indices` });
      malha.setAttribute('ponta', new BufferAttribute(pacote.vetor<Uint8Array>(`${barba}.ponta`), 1, true));
      prenderNaJunta(malha, rostos.meta.juntas.indexOf('cabeca'));
      porExpressoes(malha, pacote, EXPRESSOES_DA_BARBA, (expressao) => `${barba}.expressao.${expressao}`);
      return malha;
    });
    boneco.vestirPelo(geometria, textura, 'fio', corDoPelo(corDoCabelo, 'fio'));
  };
}

async function prepararCabelo({ rosto, cabelo, corDoCabelo, chapeu }: Aparencia, traje: Traje): Promise<Montagem> {
  if (cabelo === 'careca') return () => {};
  const [pacote, textura] = await Promise.all([
    carregarPacote('personagens/cabelos.bin'),
    carregarTextura(`personagens/cabelo-${cabelo}.webp`),
  ]);
  const usaChapeu = chapeu !== 'nenhum';
  return (boneco, rostos) => {
    // O cabelo solto cai por cima da roupa: cada traje tem o seu desvio, para os fios não furarem o ombro.
    const desvio = `${cabelo}.sobre.${traje}.${rostos.meta.rostos[rosto].corpo}`;
    const temDesvio = pacote.tem(desvio);
    const geometria = guardarGeometria(['cabelo', cabelo, rosto, usaChapeu, temDesvio && traje].join(), () => {
      const malha = lerMalha(pacote, {
        posicoes: `${cabelo}.posicoes.${rosto}`, normais: `${cabelo}.normais.${rosto}`, uv: `${cabelo}.uv`, indices: `${cabelo}.indices`, pesos: { juntas: `${cabelo}.juntas`, pesos: `${cabelo}.pesos` },
      });
      if (temDesvio) desviar(malha, pacote.deslocamentos(desvio));
      if (usaChapeu) apertarNoChapeu(malha, encaixeDoChapeu(rostos, rosto));
      return malha;
    });
    // Cacho espalha a luz para todo lado; fio liso brilha.
    boneco.vestirPelo(geometria, textura, 'cabelo', corDoPelo(corDoCabelo, 'cabelo'), cabelo === 'crespo' ? { aspereza: 0.95 } : {});
  };
}

function desviar(malha: BufferGeometry, desvios: Float32Array): void {
  const posicoes = malha.getAttribute('position').array as Float32Array;
  desvios.forEach((desvio, indice) => (posicoes[indice]! += desvio));
}

/** Todo chapéu tem a mesma boca: metade da largura e do comprimento, antes de ajustar ao rosto. */
const BOCA_DO_CHAPEU = { largura: 0.08, comprimento: 0.0985 };

function encaixeDoChapeu(rostos: Pacote<MetaDosRostos>, rosto: Rosto): Matrix4 {
  const { centro, escala, inclinacao } = rostos.meta.rostos[rosto].chapeu;
  return new Matrix4().compose(new Vector3().fromArray(centro), new Quaternion().setFromEuler(new Euler((inclinacao * Math.PI) / 180)), new Vector3().fromArray(escala));
}

/** O cabelo que passaria da copa fica apertado dentro dela, como em quem usa chapéu de verdade. */
function apertarNoChapeu(cabelo: BufferGeometry, encaixe: Matrix4): void {
  const LIMITE = -0.006;
  const ALTURA_LIVRE = 0.03;
  const posicoes = cabelo.getAttribute('position');
  const paraOChapeu = encaixe.clone().invert();
  const ponto = new Vector3();
  for (let vertice = 0; vertice < posicoes.count; vertice++) {
    ponto.fromBufferAttribute(posicoes, vertice).applyMatrix4(paraOChapeu);
    if (ponto.y <= LIMITE) continue;
    const altura = ALTURA_LIVRE * (1 - Math.exp((LIMITE - ponto.y) / ALTURA_LIVRE));
    const distancia = Math.hypot(ponto.x / BOCA_DO_CHAPEU.largura, ponto.z / BOCA_DO_CHAPEU.comprimento);
    // Na boca, rente à fita; mais para cima, afinando junto com a cabeça.
    const aperto = Math.min(1, (0.99 - altura) / distancia);
    ponto.set(ponto.x * aperto, LIMITE + altura, ponto.z * aperto);
    ponto.applyMatrix4(encaixe);
    posicoes.setXYZ(vertice, ponto.x, ponto.y, ponto.z);
  }
}

const ASPEREZA_DO_CHAPEU: Record<Exclude<Chapeu, 'nenhum'>, number> = { vaqueiro: 0.92, abaReta: 0.88, surrado: 0.98, coco: 0.8, cartola: 0.45, sombrero: 0.95 };

async function prepararChapeu({ rosto, chapeu, corDoChapeu }: Aparencia): Promise<Montagem> {
  if (chapeu === 'nenhum') return () => {};
  const pacote = await carregarPacote('personagens/chapeus.bin');
  return (boneco, rostos) => {
    const geometria = guardarGeometria(`chapeu,${chapeu}`, () => {
      const malha = lerMalha(pacote, { posicoes: `${chapeu}.posicoes`, normais: `${chapeu}.normais`, uv: `${chapeu}.uv`, indices: `${chapeu}.indices` });
      malha.setAttribute('pintura', new BufferAttribute(pacote.vetor<Uint8Array>(`${chapeu}.cor`), 4, true));
      return malha;
    });
    const { material, tinta } = criarMaterialPintado(ASPEREZA_DO_CHAPEU[chapeu]);
    tinta.set(corDoChapeu);
    const malha = new Mesh(geometria, material);
    encaixeDoChapeu(rostos, rosto).decompose(malha.position, malha.quaternion, malha.scale);
    malha.castShadow = true;
    malha.receiveShadow = true;
    boneco.pendurar('cabeca', malha);
    boneco.chapeu = malha;
  };
}

const METAL_DO_ACESSORIO: Partial<Record<Acessorio, [aspereza: number, metal: number]>> = { oculos: [0.28, 1], tapaOlho: [0.55, 0], palito: [0.8, 0] };

async function prepararAcessorio({ rosto, acessorio }: Aparencia): Promise<Montagem> {
  const acabamento = METAL_DO_ACESSORIO[acessorio];
  if (!acabamento) return () => {};
  const pacote = await carregarPacote('personagens/acessorios.bin');
  const lerPeca = (peca: string) =>
    guardarGeometria(`${peca},${rosto}`, () => {
      const malha = lerMalha(pacote, { posicoes: `${peca}.posicoes.${rosto}`, normais: `${peca}.normais.${rosto}`, uv: `${peca}.uv`, indices: `${peca}.indices` });
      if (pacote.tem(`${peca}.cor`)) malha.setAttribute('pintura', new BufferAttribute(pacote.vetor<Uint8Array>(`${peca}.cor`), 4, true));
      return malha;
    });
  return (boneco) => {
    const malha = new Mesh(lerPeca(acessorio), criarMaterialPintado(...acabamento).material);
    malha.castShadow = true;
    boneco.pendurar('cabeca', malha);
    if (acessorio === 'oculos') boneco.pendurar('cabeca', new Mesh(lerPeca('lentes'), criarMaterialDaLente()));
  };
}

// ---------------------------------------------------------------------------
// Roupa
// ---------------------------------------------------------------------------

async function prepararRoupa(traje: Traje | 'lenco' | 'pernas'): Promise<(boneco: Boneco, corpo: Corpo, cor: string) => void> {
  const [pacote, cor, relevo] = await Promise.all([
    carregarPacote(`trajes/${traje}.bin`),
    carregarTextura(`trajes/${traje}-cor.webp`),
    carregarTextura(`trajes/${traje}-relevo.webp`, 'relevo'),
  ]);
  return (boneco, corpo, corDaRoupa) => {
    const geometria = guardarGeometria(`roupa,${traje},${corpo}`, () => {
      const malha = lerMalha(pacote, { posicoes: `posicoes.${corpo}`, normais: `normais.${corpo}`, uv: 'uv', indices: 'indices', pesos: { juntas: 'juntas', pesos: 'pesos' } });
      malha.setAttribute('ajuste', new BufferAttribute(pacote.vetor<Uint8Array>('ajuste'), 4, true));
      return malha;
    });
    const { material, tinta } = criarMaterialDoTecido(cor, relevo);
    tingirTecido(tinta, corDaRoupa);
    boneco.vestir(geometria, material);
  };
}

