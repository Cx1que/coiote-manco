import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  FrontSide,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  type Material,
  type Texture,
} from 'three';
import { ajustarShader } from './ajustarShader';
import type { Pacote } from './recursos/Pacote';
import { carregarPacote, carregarTextura } from './recursos/recursos';

/** De que cada peça é feita. A cor vem pintada nos vértices; a textura dá o desenho. */
type Acabamento = 'assoalho' | 'madeira' | 'papel' | 'pedra' | 'pano' | 'quadros' | 'liso' | 'metal' | 'espelho' | 'brilho';

interface MetaDosMoveis {
  pecas: [chave: string, acabamento: Acabamento][];
}

/** Luz do fogo no saloon inteiro: 1 é o normal, e o valor treme de leve com as chamas. */
export const fogo = { chama: { value: 1 }, tempo: { value: 0 } };

const COM_TEXTURA: readonly Acabamento[] = ['assoalho', 'madeira', 'papel', 'pedra', 'pano', 'quadros', 'espelho'];
const COM_RELEVO: readonly Acabamento[] = ['assoalho', 'madeira', 'papel', 'pedra', 'pano'];
const FORCA_DO_RELEVO: Partial<Record<Acabamento, number>> = { assoalho: 1.2, madeira: 0.7, papel: 0.6, pedra: 1.6, pano: 0.8 };

/** Latão velho não é espelho puro: um pouco de cor própria evita que ele fique preto no escuro. */
const METAL: Partial<Record<Acabamento, number>> = { metal: 0.8, espelho: 0.7 };

/** Maior luz que cabe no arquivo; o que passa disso já aparece estourado na tela. */
const TETO_DA_LUZ = 3;
const TETO_DO_BRILHO = 6;

/** Monta as malhas de um arquivo de móveis; `comecandoCom` escolhe só as peças de um conjunto. */
export async function carregarMoveis<Meta>(caminho: string, comecandoCom = ''): Promise<{ malhas: Mesh[]; meta: Meta }> {
  const pacote = await carregarPacote<MetaDosMoveis & Meta>(caminho);
  const pecas = pacote.meta.pecas.filter(([chave]) => chave.startsWith(comecandoCom));
  const malhas = await Promise.all(
    pecas.map(async ([chave, acabamento]) => {
      const temLuzPronta = pacote.tem(`${chave}.luz`);
      const malha = new Mesh(lerPeca(pacote, chave), await materialDe(acabamento, temLuzPronta));
      malha.receiveShadow = !temLuzPronta;
      malha.castShadow = !temLuzPronta && acabamento !== 'brilho';
      return malha;
    }),
  );
  return { malhas, meta: pacote.meta };
}

function lerPeca(pacote: Pacote<unknown>, chave: string): BufferGeometry {
  const geometria = new BufferGeometry();
  geometria.setAttribute('position', new BufferAttribute(pacote.posicoes(`${chave}.posicoes`), 3));
  geometria.setAttribute('normal', new BufferAttribute(pacote.vetor<Int8Array>(`${chave}.normais`), 3, true));
  if (pacote.tem(`${chave}.uv`)) geometria.setAttribute('uv', new BufferAttribute(pacote.vetor<Float32Array>(`${chave}.uv`), 2));
  if (pacote.tem(`${chave}.cor`)) geometria.setAttribute('pintura', new BufferAttribute(pacote.vetor<Uint8Array>(`${chave}.cor`), 4, true));
  if (pacote.tem(`${chave}.luz`)) geometria.setAttribute('luz', new BufferAttribute(pacote.vetor<Uint8Array>(`${chave}.luz`), 4, true));
  if (pacote.tem(`${chave}.brilho`)) geometria.setAttribute('brilho', new BufferAttribute(pacote.vetor<Uint8Array>(`${chave}.brilho`), 3, true));
  geometria.setIndex(new BufferAttribute(pacote.vetor<Uint16Array>(`${chave}.indices`), 1));
  return geometria;
}

const materiaisProntos = new Map<string, Promise<Material>>();

function materialDe(acabamento: Acabamento, luzPronta: boolean): Promise<Material> {
  const chave = `${acabamento}${luzPronta ? '-luz' : ''}`;
  let material = materiaisProntos.get(chave);
  if (!material) {
    material = acabamento === 'brilho' ? Promise.resolve(criarMaterialAceso()) : criarMaterialDeMovel(acabamento, luzPronta);
    materiaisProntos.set(chave, material);
    material.catch(() => materiaisProntos.delete(chave));
  }
  return material;
}

async function carregarTexturaQueRepete(acabamento: Acabamento, uso: 'cor' | 'relevo'): Promise<Texture> {
  const textura = await carregarTextura(`salao/${acabamento}-${uso}.webp`, uso);
  textura.wrapS = textura.wrapT = RepeatWrapping;
  textura.anisotropy = 8;
  return textura;
}

/** Vidro de lampião e labareda: brilham sozinhos, sem receber luz. */
function criarMaterialAceso(): MeshBasicMaterial {
  const material = new MeshBasicMaterial({ side: DoubleSide });
  ajustarShader(material, 'aceso', { chama: fogo.chama, tempo: fogo.tempo }, (trocar) => {
    trocar('vertexShader', '#include <common>', '#include <common>\nattribute vec3 brilho;\nvarying vec3 vBrilho;\nuniform float tempo;');
    trocar(
      'vertexShader',
      '#include <begin_vertex>',
      /* glsl */ `#include <begin_vertex>
      vBrilho = brilho * brilho * ${TETO_DO_BRILHO.toFixed(1)};
      // As labaredas da lareira dançam da base para a ponta.
      float labareda = step(4.2, position.z) * step(abs(position.x), 0.5) * step(position.y, 0.62) * smoothstep(0.17, 0.5, position.y);
      transformed.x += labareda * 0.05 * sin(tempo * 7.3 + position.y * 17.0 + position.x * 23.0);
      transformed.y += labareda * 0.09 * sin(tempo * 9.1 + position.x * 31.0);`,
    );
    trocar('fragmentShader', '#include <common>', '#include <common>\nvarying vec3 vBrilho;\nuniform float chama;');
    trocar('fragmentShader', '#include <color_fragment>', 'diffuseColor.rgb = vBrilho * chama;');
  });
  return material;
}

async function criarMaterialDeMovel(acabamento: Acabamento, luzPronta: boolean): Promise<MeshStandardMaterial> {
  const [cor, relevo] = await Promise.all([
    COM_TEXTURA.includes(acabamento) ? carregarTexturaQueRepete(acabamento, 'cor') : null,
    COM_RELEVO.includes(acabamento) ? carregarTexturaQueRepete(acabamento, 'relevo') : null,
  ]);
  const material = new MeshStandardMaterial({
    map: cor,
    normalMap: relevo,
    metalness: METAL[acabamento] ?? 0,
    side: acabamento === 'pano' ? DoubleSide : FrontSide,
    shadowSide: acabamento === 'pano' ? DoubleSide : BackSide,
  });
  material.normalScale.setScalar(FORCA_DO_RELEVO[acabamento] ?? 1);
  if (acabamento === 'espelho') {
    // As letras douradas pegam a luz das lamparinas do balcão, que não chega até aqui de outro jeito.
    material.emissive.set('#ffffff');
    material.emissiveMap = cor;
    material.emissiveIntensity = 0.13;
  }
  // Nas texturas, o alfa guarda a aspereza; só os quadros não têm.
  const asperezaNaTextura = cor !== null && acabamento !== 'quadros';
  ajustarShader(material, `movel-${asperezaNaTextura}-${luzPronta}`, luzPronta ? { chama: fogo.chama } : {}, (trocar) => {
    trocar('vertexShader', '#include <common>', `#include <common>\nattribute vec4 pintura;\nvarying vec4 vPintura;\n${luzPronta ? 'attribute vec4 luz;\nvarying vec3 vLuz;' : ''}`);
    trocar('vertexShader', '#include <begin_vertex>', `#include <begin_vertex>\nvPintura = pintura;\n${luzPronta ? `vLuz = luz.rgb * luz.rgb * ${TETO_DA_LUZ.toFixed(1)};` : ''}`);
    trocar('fragmentShader', '#include <common>', `#include <common>\nvarying vec4 vPintura;\n${luzPronta ? 'varying vec3 vLuz;\nuniform float chama;' : ''}`);
    trocar(
      'fragmentShader',
      '#include <map_fragment>',
      /* glsl */ `float asperezaDaPeca = vPintura.a;
      diffuseColor.rgb *= pow(vPintura.rgb, vec3(2.2));
      #ifdef USE_MAP
        vec4 desenhoDaPeca = texture2D(map, vMapUv);
        diffuseColor.rgb *= desenhoDaPeca.rgb;
        ${asperezaNaTextura ? 'asperezaDaPeca = clamp(asperezaDaPeca + desenhoDaPeca.a - 0.55, 0.12, 1.0);' : ''}
      #endif`,
    );
    trocar('fragmentShader', '#include <roughnessmap_fragment>', 'float roughnessFactor = asperezaDaPeca;');
    if (!luzPronta) return;
    // A luz já foi calculada fora do jogo; aqui ela só acompanha o relevo e o tremor do fogo.
    trocar('fragmentShader', '#include <lights_fragment_begin>', '#undef RE_Direct\n#include <lights_fragment_begin>');
    trocar(
      'fragmentShader',
      '#include <lights_fragment_maps>',
      /* glsl */ `#include <lights_fragment_maps>
      vec3 paraOLustre = normalize((viewMatrix * vec4(0.0, 2.35, 0.0, 1.0)).xyz + vViewPosition);
      float inclinado = 1.0 + 0.8 * (dot(normal, paraOLustre) - dot(nonPerturbedNormal, paraOLustre));
      irradiance = vLuz * PI * chama * max(inclinado, 0.2);
      iblIrradiance = vec3(0.0);
      radiance *= mix(clamp(dot(vLuz, vec3(0.4, 0.4, 0.2)) * 1.8, 0.05, 1.3), 1.0, metalnessFactor) * chama;`,
    );
  });
  return material;
}
