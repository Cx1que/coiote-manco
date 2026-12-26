import { ShaderMaterial, Vector2, Vector3, type IUniform, type Texture } from 'three';
import { POSICAO_DA_LUZ } from '../disposicao';
import { TRACO_MAIS_GROSSO, lerCor } from './pecas';

/**
 * A tinta do jogo. Um material só, sem luzes nem sombras calculadas pelo three: a claridade sai
 * da direção do lampião, em degraus, e o contorno já vem dentro da geometria. É isso que deixa
 * a cena leve no celular.
 */

/** Valem para a cena inteira. */
export const ambiente = {
  /** De onde vem a luz. O estúdio de retratos muda de lugar na hora da foto. */
  lampiao: { value: new Vector3(...POSICAO_DA_LUZ) },
  /** Contorno normal, em metros, para um objeto a um metro da câmera. */
  espessuraDoTraco: { value: 0.0036 },
  /** Treme de leve, como fogo: 1 é o normal. */
  chama: { value: 1 },
};

const COR_DA_SOMBRA = '#8a6f94';
/** Longe da mesa, tudo escurece e puxa para o roxo da noite que vem chegando. */
const COR_DO_FUNDO = '#7d6a92';
const COMECO_DO_FUNDO = 1.9;
const FIM_DO_FUNDO = 6;

export interface OpcoesDaTinta {
  /** Quantos ossos movem a peça. */
  ossos?: { quantidade: number; matrizes: Float32Array };
  /** Expressões, olhos, lágrimas e tomate: só a malha do rosto usa. */
  rosto?: Record<string, IUniform>;
  /** Imagem que multiplica a cor pintada. */
  imagem?: Texture;
  /** Cartas: cada uma escolhe o próprio pedaço da imagem. */
  recortes?: { verso: readonly [number, number, number, number] };
  /** Paredes, chão e móveis escurecem com a distância da mesa. */
  noFundo?: boolean;
}

export const corParaATinta = (cor: string): Vector3 => new Vector3(...lerCor(cor));

export function criarTinta({ ossos, rosto, imagem, recortes, noFundo = false }: OpcoesDaTinta = {}): ShaderMaterial {
  const defines: Record<string, string> = {};
  if (ossos) defines['OSSOS'] = String(ossos.quantidade);
  if (rosto) defines['ROSTO'] = '';
  if (imagem) defines['IMAGEM'] = '';
  if (recortes) defines['RECORTES'] = '';
  if (noFundo) defines['NO_FUNDO'] = '';
  return new ShaderMaterial({
    defines,
    uniforms: {
      ...ambiente,
      corDaSombra: { value: corParaATinta(COR_DA_SOMBRA) },
      ...(noFundo && { corDoFundo: { value: corParaATinta(COR_DO_FUNDO) }, limitesDoFundo: { value: new Vector2(COMECO_DO_FUNDO, FIM_DO_FUNDO) } }),
      ...(ossos && { ossos: { value: ossos.matrizes } }),
      ...(imagem && { imagem: { value: imagem } }),
      ...(recortes && { verso: { value: recortes.verso } }),
      ...rosto,
    },
    vertexShader: VERTICES,
    fragmentShader: PONTOS,
    toneMapped: false,
  });
}

const VERTICES = /* glsl */ `
attribute vec4 direcao;
attribute vec4 cor;
uniform vec3 lampiao;
uniform float espessuraDoTraco;
varying vec4 vCor;
varying vec3 vNormal;
varying vec3 vParaALuz;

#ifdef OSSOS
  attribute vec4 ligacao;
  uniform vec4 ossos[OSSOS * 3];
  // Três linhas por osso: giro e lugar. A última linha da matriz seria sempre 0, 0, 0, 1.
  vec3 levarPeloOsso(int osso, vec4 lugar) {
    return vec3(dot(ossos[osso * 3], lugar), dot(ossos[osso * 3 + 1], lugar), dot(ossos[osso * 3 + 2], lugar));
  }
#endif

#ifdef ROSTO
  attribute vec3 piscar;
  attribute vec3 sorriso;
  attribute vec3 abrir;
  attribute vec3 surpresa;
  attribute vec3 brava;
  attribute vec3 triste;
  // Centro do olho e, no terceiro número, o que é o ponto: 1 olho, 2 mancha de tomate, 3 lágrima.
  attribute vec3 papel;
  uniform float expressoes[6];
  uniform float sujeira;
  uniform float choro;
  uniform float tempo;
  varying vec3 vOlho;
#endif

#ifdef IMAGEM
  varying vec2 vUvDaImagem;
#endif
#ifdef RECORTES
  attribute vec4 recorteDaFace;
  uniform vec4 verso;
#endif
#ifdef NO_FUNDO
  varying vec2 vNoChao;
#endif

void main() {
  vec3 lugar = position;
  vec3 paraFora = direcao.xyz;

  #ifdef ROSTO
    lugar += piscar * expressoes[0] + sorriso * expressoes[1] + abrir * expressoes[2] + surpresa * expressoes[3] + brava * expressoes[4] + triste * expressoes[5];
    vOlho = vec3(lugar.xy - papel.xy, papel.z);
    // O que não está em uso encolhe para dentro da cabeça.
    if (papel.z > 1.5 && papel.z < 2.5) lugar = mix(vec3(papel.xy, 0.06), lugar, sujeira);
    if (papel.z > 2.5) {
      // Cada lágrima nasce no olho, faz um arco para fora e recomeça.
      float voo = fract(tempo * 1.25 + papel.y);
      float lado = sign(papel.x);
      vec3 daGota = lugar * smoothstep(0.0, 0.2, voo) * choro;
      float espalha = 0.35 + abs(papel.x);
      lugar = daGota + vec3(lado * (0.07 + voo * 0.26 * espalha), 1.245 + voo * 0.2 - voo * voo * 0.42, 0.17 + voo * 0.05);
      lugar = mix(vec3(0.0, 1.2, 0.04), lugar, step(0.01, choro));
    }
  #endif

  #ifdef OSSOS
    ivec2 quais = ivec2(ligacao.xy + 0.5);
    float mistura = ligacao.z / 255.0;
    vec3 noPrimeiro = levarPeloOsso(quais.x, vec4(lugar, 1.0));
    vec3 viradoPeloPrimeiro = levarPeloOsso(quais.x, vec4(paraFora, 0.0));
    lugar = mix(noPrimeiro, levarPeloOsso(quais.y, vec4(lugar, 1.0)), mistura);
    paraFora = mix(viradoPeloPrimeiro, levarPeloOsso(quais.y, vec4(paraFora, 0.0)), mistura);
  #endif
  #ifdef USE_INSTANCING
    lugar = (instanceMatrix * vec4(lugar, 1.0)).xyz;
    paraFora = mat3(instanceMatrix) * paraFora;
  #endif

  vec4 noMundo = modelMatrix * vec4(lugar, 1.0);
  vNormal = mat3(modelMatrix) * paraFora;
  vParaALuz = lampiao - noMundo.xyz;
  vCor = vec4(cor.rgb, (cor.a - 0.5) * 4.0);
  vec4 naCamera = viewMatrix * noMundo;
  if (direcao.w > 0.0) {
    // O traço engrossa devagar com a distância, para não sumir no fundo nem pesar de perto.
    float grossura = direcao.w * ${TRACO_MAIS_GROSSO.toFixed(1)} * espessuraDoTraco * pow(max(0.05, -naCamera.z), 0.62);
    naCamera.xyz += normalize(mat3(viewMatrix) * vNormal) * grossura;
  }
  gl_Position = projectionMatrix * naCamera;

  #ifdef IMAGEM
    vUvDaImagem = uv;
    #ifdef RECORTES
      vec4 pedaco = direcao.y > 0.0 ? recorteDaFace : verso;
      vUvDaImagem = pedaco.xy + uv * pedaco.zw;
    #endif
  #endif
  #ifdef NO_FUNDO
    vNoChao = noMundo.xz;
  #endif
}`;

const PONTOS = /* glsl */ `
uniform vec3 corDaSombra;
uniform float chama;
varying vec4 vCor;
varying vec3 vNormal;
varying vec3 vParaALuz;

#ifdef ROSTO
  uniform vec2 olhar;
  uniform vec3 iris;
  uniform vec2 tamanhoDoOlho;
  varying vec3 vOlho;
#endif
#ifdef IMAGEM
  uniform sampler2D imagem;
  varying vec2 vUvDaImagem;
#endif
#ifdef NO_FUNDO
  uniform vec3 corDoFundo;
  uniform vec2 limitesDoFundo;
  varying vec2 vNoChao;
#endif

void main() {
  vec3 pintura = vCor.rgb;
  #ifdef IMAGEM
    vec4 daImagem = texture2D(imagem, vUvDaImagem);
    pintura *= daImagem.rgb;
  #endif

  #ifdef ROSTO
    if (vOlho.z > 0.5 && vOlho.z < 1.5 && vCor.r > 0.8) {
      // A menina dos olhos é pintada aqui: quando a pálpebra desce, ela corta o desenho como em um olho de verdade.
      vec2 doCentro = (vOlho.xy - olhar) / tamanhoDoOlho;
      float distancia = length(doCentro);
      float serrilha = fwidth(distancia);
      pintura = mix(pintura, iris, 1.0 - smoothstep(1.0 - serrilha, 1.0, distancia));
      pintura = mix(pintura, vec3(0.09, 0.05, 0.06), 1.0 - smoothstep(0.66 - serrilha, 0.66, distancia));
      float doBrilho = length(doCentro - vec2(0.34, 0.4));
      pintura = mix(pintura, vec3(1.0), 1.0 - smoothstep(0.30 - serrilha, 0.30, doBrilho));
    }
  #endif

  // Três degraus: sombra, meio-tom e luz cheia.
  float claridade = dot(normalize(vNormal), normalize(vParaALuz)) + vCor.a;
  float borda = fwidth(claridade) * 0.75 + 0.002;
  float degraus = 0.72 * smoothstep(0.02 - borda, 0.02 + borda, claridade) + 0.28 * smoothstep(0.34 - borda, 0.34 + borda, claridade);
  vec3 naTela = pintura * mix(corDaSombra, vec3(1.0), degraus);

  #ifdef NO_FUNDO
    float longe = smoothstep(limitesDoFundo.x, limitesDoFundo.y, length(vNoChao));
    // O que brilha sozinho não escurece com a distância.
    naTela *= mix(vec3(1.0), corDoFundo * chama, longe * (1.0 - clamp(vCor.a, 0.0, 1.0)));
  #endif
  gl_FragColor = vec4(naTela, 1.0);
}`;
