import { CustomToneMapping, ShaderChunk } from 'three';

/**
 * Revelação da imagem: a curva de filme AgX, que segura os brilhos dos lampiões, com mais
 * contraste, para as sombras do saloon ficarem fundas, e a cor um pouco gasta, de foto antiga.
 */
const CONTRASTE = 1.24;
const SATURACAO = 0.9;

const FUNCAO_VAZIA = 'vec3 CustomToneMapping( vec3 color ) { return color; }';
if (!ShaderChunk.tonemapping_pars_fragment.includes(FUNCAO_VAZIA)) throw new Error('O three mudou o lugar da revelação própria.');
ShaderChunk.tonemapping_pars_fragment =
  ShaderChunk.tonemapping_pars_fragment.replace(FUNCAO_VAZIA, '') +
  /* glsl */ `
  vec3 CustomToneMapping(vec3 color) {
    vec3 revelada = pow(max(AgXToneMapping(color), vec3(0.0)), vec3(${CONTRASTE.toFixed(2)}));
    float cinza = dot(revelada, vec3(0.2126, 0.7152, 0.0722));
    return clamp(mix(vec3(cinza), revelada, ${SATURACAO.toFixed(2)}), 0.0, 1.0);
  }`;

export const REVELACAO = CustomToneMapping;
export const EXPOSICAO = 1.25;
