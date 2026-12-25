import type { IUniform, Material, WebGLProgramParametersWithUniforms } from 'three';

type Uniformes = Record<string, IUniform>;
export type Trocador = (parte: 'vertexShader' | 'fragmentShader', antigo: string, novo: string) => void;

/**
 * Troca pedaços do shader pronto do three e avisa se algum deles mudar de nome em uma versão
 * futura. Materiais com a mesma chave dividem o mesmo programa na placa de vídeo.
 */
export function ajustarShader(material: Material, chave: string, uniformes: Uniformes, ajustar: (trocar: Trocador) => void): void {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, uniformes);
    ajustar((parte, antigo, novo) => {
      shader[parte] = trocarNoShader(shader[parte], antigo, novo);
    });
  };
  material.customProgramCacheKey = () => chave;
}

export function trocarNoShader(codigo: string, antigo: string, novo: string): string {
  if (!codigo.includes(antigo)) throw new Error(`O shader do three não tem mais "${antigo}".`);
  return codigo.replace(antigo, novo);
}
