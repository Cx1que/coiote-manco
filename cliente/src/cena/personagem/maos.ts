import { esfera, grade, type Trio } from '../desenho/formas';
import type { Peca } from '../desenho/pecas';
import { DEDOS, LADOS, REPOUSO, prender, type Dedo, type Lado } from './esqueleto';

const GROSSURA: Record<Dedo, readonly [raiz: number, ponta: number]> = {
  polegar: [0.0205, 0.0168],
  indicador: [0.0168, 0.0155],
  medio: [0.0174, 0.0158],
  minimo: [0.016, 0.0142],
};

/** Mãos espalmadas, na pose de desenho; quem dobra os dedos são os ossos. */
export function pecasDasMaos(tomDePele: string): Peca[] {
  return LADOS.flatMap((lado): Peca[] => {
    const { x, y, z } = REPOUSO[`mao${lado}`];
    return [
      { forma: esfera(1, 9).scale(0.0445, 0.0245, 0.0545), cor: tomDePele, posicao: [x, y - 0.002, z + 0.046], ossos: prender(`mao${lado}`) },
      ...DEDOS.map((dedo) => ({ ...desenharDedo(dedo, lado), cor: tomDePele, traco: 0.85 })),
    ];
  });
}

/** Um dedo inteiro em uma peça só: a dobra do meio pertence um pouco a cada osso. */
function desenharDedo(dedo: Dedo, lado: Lado): Pick<Peca, 'forma' | 'ossos'> {
  const raiz = REPOUSO[`${dedo}1${lado}`];
  const meio = REPOUSO[`${dedo}2${lado}`];
  const direcao = meio.clone().sub(raiz);
  const comprimento = direcao.length();
  direcao.divideScalar(comprimento);
  const [naRaiz, naPonta] = GROSSURA[dedo];
  // Do começo, escondido na palma, até a ponta redonda.
  const aneis = [
    { avanco: 0, raio: naRaiz },
    { avanco: comprimento, raio: (naRaiz + naPonta) / 2 },
    { avanco: comprimento * 1.72, raio: naPonta },
    { avanco: comprimento * 1.72 + naPonta * 0.75, raio: naPonta * 0.66 },
    { avanco: comprimento * 1.72 + naPonta, raio: 0 },
  ];
  const deLado = [-direcao.z, 0, direcao.x] as const;
  const forma = grade(6, aneis.length - 1, true, (volta, linha): Trio => {
    const { avanco, raio } = aneis[Math.round(linha * (aneis.length - 1))]!;
    const angulo = volta * Math.PI * 2;
    const [abre, sobe] = [Math.cos(angulo) * raio, Math.sin(angulo) * raio];
    return [raiz.x + direcao.x * avanco + deLado[0] * abre, raiz.y + direcao.y * avanco + sobe, raiz.z + direcao.z * avanco + deLado[2] * abre];
  });
  const [primeiro, segundo] = [`${dedo}1${lado}`, `${dedo}2${lado}`] as const;
  return {
    forma,
    ossos: (ponto) => {
      const avanco = (ponto.x - raiz.x) * direcao.x + (ponto.y - raiz.y) * direcao.y + (ponto.z - raiz.z) * direcao.z;
      return prender(primeiro, segundo, Math.min(1, Math.max(0, avanco / comprimento - 0.5)));
    },
  };
}
