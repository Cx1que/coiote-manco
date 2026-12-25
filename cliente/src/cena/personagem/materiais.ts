import { Color, DoubleSide, FrontSide, MeshStandardMaterial, ShaderChunk, Vector4, type Texture } from 'three';
import { ajustarShader, trocarNoShader } from '../ajustarShader';

type Uniforme<Valor> = { value: Valor };

const RUIDO = /* glsl */ `
  float sorteioDoPonto(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float ruidoSuave(vec3 x) {
    vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(sorteioDoPonto(i), sorteioDoPonto(i + vec3(1,0,0)), f.x), mix(sorteioDoPonto(i + vec3(0,1,0)), sorteioDoPonto(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(sorteioDoPonto(i + vec3(0,0,1)), sorteioDoPonto(i + vec3(1,0,1)), f.x), mix(sorteioDoPonto(i + vec3(0,1,1)), sorteioDoPonto(i + vec3(1,1,1)), f.x), f.y), f.z);
  }`;

/** As texturas de pele guardam só a variação em volta deste cinza; o tom vem da cor do material. */
const CINZA_DA_PELE = 0.42;
const CINZA_DO_CABELO = 0.45;
const CINZA_DO_FIO = 0.6;

export function tomDaPele(cor: string): Color {
  return new Color(cor).multiplyScalar(1 / CINZA_DA_PELE);
}

/**
 * Pele: a luz entra um pouco na sombra, avermelhada, e os pelos curtos (cabelo raspado,
 * barba por fazer) são pintados por cima.
 */
export function criarMaterialDaPele(textura: Texture, sujeira: Uniforme<number>): { material: MeshStandardMaterial; pelos: { cor: Color; quanto: Vector4 } } {
  const pelos = { cor: new Color(), quanto: new Vector4() };
  const material = new MeshStandardMaterial({ map: textura, bumpMap: textura, bumpScale: 1.1, roughness: 0.56 });
  ajustarShader(material, 'pele', { corDoPelo: { value: pelos.cor }, quantoPelo: { value: pelos.quanto }, sujeira }, (trocar) => {
    trocar('vertexShader', '#include <common>', '#include <common>\nattribute vec4 pelo;\nvarying vec4 vPelo;\nvarying vec3 vLugar;');
    trocar('vertexShader', '#include <begin_vertex>', '#include <begin_vertex>\nvPelo = pelo;\nvLugar = position;');
    trocar('fragmentShader', '#include <common>', `#include <common>\nvarying vec4 vPelo;\nvarying vec3 vLugar;\nuniform vec3 corDoPelo;\nuniform vec4 quantoPelo;\nuniform float sujeira;\n${RUIDO}`);
    trocar(
      'fragmentShader',
      '#include <map_fragment>',
      /* glsl */ `#include <map_fragment>
      float grao = fract(sin(dot(floor(vMapUv * vec2(1500.0, 2100.0)), vec2(12.9898, 78.233))) * 43758.5453);
      float penugem = clamp(dot(vPelo, quantoPelo) * (0.72 + 0.5 * grao), 0.0, 1.0);`,
    );
    trocar(
      'fragmentShader',
      '#include <color_fragment>',
      /* glsl */ `#include <color_fragment>
      diffuseColor.rgb = mix(diffuseColor.rgb, corDoPelo * 0.7, penugem * 0.86);
      float respingo = 0.0;
      if (sujeira > 0.0 && vLugar.y > 1.1 && vLugar.z > 0.1) {
        // Uma mancha no meio do rosto, com beirada irregular e escorrendo para baixo.
        vec2 doNariz = (vLugar.xy - vec2(0.004, 1.222)) * vec2(1.0, vLugar.y < 1.222 ? 0.72 : 1.0);
        float beirada = ruidoSuave(vLugar * vec3(90.0, 42.0, 60.0)) * 0.6 + ruidoSuave(vLugar * 210.0) * 0.4;
        respingo = smoothstep(0.006, -0.002, length(doNariz) - 0.042 * sujeira * (0.35 + 1.35 * beirada));
        // Gotas soltas em volta da mancha.
        respingo = max(respingo, smoothstep(0.74, 0.80, ruidoSuave(vLugar * 74.0 + 7.0)) * step(length(doNariz), 0.085 * sujeira));
        // Polpa alaranjada e sementes claras: vermelho puro no rosto pareceria sangue.
        float semente = smoothstep(0.84, 0.88, ruidoSuave(vLugar * vec3(300.0, 190.0, 300.0)));
        vec3 polpa = mix(vec3(0.40, 0.024, 0.006), vec3(0.66, 0.10, 0.02), smoothstep(0.3, 0.75, beirada));
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(polpa, vec3(0.80, 0.66, 0.27), semente), respingo * 0.93);
      }`,
    );
    trocar('fragmentShader', '#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.18, respingo);');
    trocar(
      'fragmentShader',
      '#include <lights_physical_pars_fragment>',
      trocarNoShader(
        ShaderChunk.lights_physical_pars_fragment,
        'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );',
        // Só a luz difusa entra na sombra; no brilho, ela acenderia o contorno do rosto.
        /* glsl */ `vec3 envolver = vec3(0.30, 0.11, 0.06);
        vec3 luzQueEntra = saturate((vec3(dot(geometryNormal, directLight.direction)) + envolver) / (1.0 + envolver)) * directLight.color;
        reflectedLight.directDiffuse += luzQueEntra * diffuseBRDF * (1.0 - F);`,
      ),
    );
  });
  return { material, pelos };
}

export function criarMaterialDaLente(): MeshStandardMaterial {
  return new MeshStandardMaterial({ color: '#cfd8d2', roughness: 0.04, transparent: true, opacity: 0.16, depthWrite: false, side: DoubleSide, forceSinglePass: true });
}

export function criarMaterialDosOlhos(textura: Texture): MeshStandardMaterial {
  return new MeshStandardMaterial({ map: textura, roughness: 0.12, color: '#bdb5a9' });
}

/**
 * Fios em fitas. O miolo é opaco e a franja, translúcida, é desenhada por cima: assim as pontas
 * ficam finas sem precisar ordenar as fitas. A frente e o verso recebem a mesma luz, senão
 * metade do cabelo ficaria preta.
 */
export function criarMaterialDePelo(textura: Texture, tipo: 'cabelo' | 'fio', camada: 'miolo' | 'franja', aspereza: number): MeshStandardMaterial {
  const material = new MeshStandardMaterial({ map: textura, roughness: aspereza, side: DoubleSide });
  if (camada === 'miolo') material.alphaTest = 0.62;
  // Sem a passada única, o three desenharia o verso com a normal invertida, e a barba ficaria preta.
  else Object.assign(material, { transparent: true, depthWrite: false, alphaTest: 0.03, forceSinglePass: true });
  const temPonta = tipo === 'fio';
  ajustarShader(material, `pelo-${tipo}`, {}, (trocar) => {
    trocar('fragmentShader', '#include <normal_fragment_begin>', trocarNoShader(ShaderChunk.normal_fragment_begin, 'gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
    if (!temPonta) return;
    trocar('vertexShader', '#include <common>', '#include <common>\nattribute float ponta;\nvarying float vPonta;');
    trocar('vertexShader', '#include <begin_vertex>', '#include <begin_vertex>\nvPonta = ponta;');
    trocar('fragmentShader', '#include <common>', '#include <common>\nvarying float vPonta;');
    trocar('fragmentShader', '#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.42 + 0.72 * vPonta;');
  });
  return material;
}

/** Cabelo claro reflete mais, mas nunca tanto quanto a cor pura do seletor. */
export function corDoPelo(cor: string, tipo: 'cabelo' | 'fio'): Color {
  return new Color(cor).multiplyScalar(tipo === 'cabelo' ? 0.9 / CINZA_DO_CABELO : 0.95 / CINZA_DO_FIO);
}

/** Tecidos: o alfa da textura diz onde a cor escolhida pinta e onde a renda tem furo. */
export function criarMaterialDoTecido(cor: Texture, relevo: Texture): { material: MeshStandardMaterial; tinta: Color } {
  const tinta = new Color();
  const material = new MeshStandardMaterial({ map: cor, normalMap: relevo, side: DoubleSide });
  material.normalScale.set(1.15, 1.15);
  ajustarShader(material, 'tecido', { tinta: { value: tinta } }, (trocar) => {
    trocar('vertexShader', '#include <common>', '#include <common>\nattribute vec4 ajuste;\nvarying vec4 vAjuste;');
    trocar('vertexShader', '#include <begin_vertex>', '#include <begin_vertex>\nvAjuste = ajuste;');
    trocar('fragmentShader', '#include <common>', '#include <common>\nvarying vec4 vAjuste;\nuniform vec3 tinta;');
    trocar(
      'fragmentShader',
      '#include <map_fragment>',
      /* glsl */ `vec4 tecido = texture2D(map, vMapUv);
      if (tecido.a < 0.1) discard;
      float quantoTinge = clamp((tecido.a - 0.2) / 0.8, 0.0, 1.0);
      diffuseColor.rgb *= tecido.rgb * mix(vec3(1.0), tinta, quantoTinge) * mix(0.42, 1.0, vAjuste.r);`,
    );
    trocar('fragmentShader', '#include <roughnessmap_fragment>', 'float roughnessFactor = vAjuste.g;');
    trocar('fragmentShader', '#include <metalnessmap_fragment>', 'float metalnessFactor = vAjuste.b;');
  });
  return { material, tinta };
}

/** O tecido das texturas foi pintado claro, para a cor escolhida mandar. */
export function tingirTecido(tinta: Color, cor: string): void {
  tinta.set(cor).multiplyScalar(1.7);
}

/** Feltro, couro e metal pintados nos vértices; o alfa da cor diz quanto a peça aceita a cor escolhida. */
export function criarMaterialPintado(aspereza = 0.9, metal = 0): { material: MeshStandardMaterial; tinta: Color } {
  const tinta = new Color();
  const material = new MeshStandardMaterial({ roughness: aspereza, metalness: metal, side: metal > 0 ? DoubleSide : FrontSide });
  ajustarShader(material, 'pintado', { tinta: { value: tinta } }, (trocar) => {
    trocar('vertexShader', '#include <common>', '#include <common>\nattribute vec4 pintura;\nvarying vec4 vPintura;\nvarying vec3 vLugar;');
    trocar('vertexShader', '#include <begin_vertex>', '#include <begin_vertex>\nvPintura = pintura;\nvLugar = position;');
    trocar('fragmentShader', '#include <common>', `#include <common>\nvarying vec4 vPintura;\nvarying vec3 vLugar;\nuniform vec3 tinta;\n${RUIDO}`);
    trocar(
      'fragmentShader',
      '#include <color_fragment>',
      /* glsl */ `vec3 pinturaLinear = pow(vPintura.rgb, vec3(2.2));
      float felpa = ruidoSuave(vLugar * 900.0) * 0.5 + ruidoSuave(vLugar * 60.0) * 0.5;
      diffuseColor.rgb *= pinturaLinear * mix(vec3(1.0), tinta, vPintura.a) * mix(1.0, 0.72 + 0.56 * felpa, vPintura.a);`,
    );
  });
  return { material, tinta };
}
