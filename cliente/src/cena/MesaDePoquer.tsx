import { useMemo } from 'react';
import { Mesh } from 'three';
import { caixa, disco, estrela, faixa, grade, recorte, torneado, tubo, type Trio } from './desenho/formas';
import { juntarPecas, moverPecas, type Peca } from './desenho/pecas';
import { criarTinta } from './desenho/tinta';
import { ALTURA_DA_MESA, LUGAR_DO_BARALHO, RAIO_DO_FELTRO, lugarDoDealer, lugarDoJogador } from './disposicao';
import { MADEIRA, cadeira, ferradura } from './saloon/objetos';

const TODAS_AS_CADEIRAS = [0, 1, 2, 3, 4];
/** O quadril de quem senta fica um pouco à frente do encosto. */
const RECUO_DA_CADEIRA = 0.05;

const FELTRO = '#2f9160';
const FELTRO_CLARO = '#46a877';
const FELTRO_ESCURO = '#2a8456';
/** Cor das sombras pintadas no feltro, embaixo de cartas, fichas e mãos. */
export const SOMBRA_NO_FELTRO = '#1f6a4b';

/** A mesa, as cadeiras e as coisas do dealer: tudo o que não sai do lugar, em um desenho só. */
export function MesaDePoquer() {
  const mesa = useMemo(() => {
    const malha = new Mesh(juntarPecas([...tampo(), ...pe(), ...coisasDoDealer(), ...cadeirasEmVolta()]), criarTinta());
    malha.matrixAutoUpdate = false;
    return malha;
  }, []);
  return <primitive object={mesa} />;
}

function tampo(): Peca[] {
  const anelNoFeltro = (deDentro: number, deFora: number, cor: string, altura = 0): Peca => ({
    forma: grade(36, 1, true, (volta, linha) => {
      const raio = deDentro + (deFora - deDentro) * linha;
      return [Math.cos(volta * Math.PI * 2) * raio, ALTURA_DA_MESA + altura, Math.sin(volta * Math.PI * 2) * raio];
    }, [0, 0, 0]),
    cor,
    traco: 0,
  });
  return [
    anelNoFeltro(0, 0.606, FELTRO),
    anelNoFeltro(0.606, 0.614, FELTRO_CLARO),
    anelNoFeltro(0.614, RAIO_DO_FELTRO, FELTRO_ESCURO),
    // Emblema da casa: a ferradura dentro de um aro, com uma estrela.
    anelNoFeltro(0.158, 0.165, FELTRO_CLARO, 0.0003),
    ...moverPecas([achatar(ferradura(FELTRO_CLARO)[0]!)], [0, ALTURA_DA_MESA, 0.012], [-Math.PI / 2, 0, 0], 0.92),
    { forma: recorte(estrela(5, 0.03, 0.013), 0.0006), cor: FELTRO_CLARO, posicao: [0, ALTURA_DA_MESA, 0.006], rotacao: [-Math.PI / 2, 0, 0], traco: 0 },
    // Beirada de couro estofado, com um filete de latão e a madeira por baixo.
    { forma: torneado([[RAIO_DO_FELTRO - 0.002, ALTURA_DA_MESA - 0.004], [RAIO_DO_FELTRO + 0.008, ALTURA_DA_MESA + 0.017], [0.775, ALTURA_DA_MESA + 0.027], [0.812, ALTURA_DA_MESA + 0.018], [0.832, ALTURA_DA_MESA - 0.012]], 36), cor: '#9c4630' },
    { forma: torneado([[0.832, ALTURA_DA_MESA - 0.012], [0.84, ALTURA_DA_MESA - 0.014], [0.84, ALTURA_DA_MESA - 0.026], [0.83, ALTURA_DA_MESA - 0.028]], 36), cor: '#f4c542', traco: 0.5 },
    { forma: torneado([[0.834, ALTURA_DA_MESA - 0.028], [0.822, ALTURA_DA_MESA - 0.085], [0.72, ALTURA_DA_MESA - 0.1]], 30), cor: MADEIRA.escura },
    ...Array.from({ length: 15 }, (_, indice): Peca => {
      const volta = ((indice + 0.5) / 15) * Math.PI * 2;
      return { forma: disco(0.0095, 0.006, 6), cor: '#f4c542', posicao: [Math.sin(volta) * 0.806, ALTURA_DA_MESA + 0.023, Math.cos(volta) * 0.806], rotacao: [-Math.PI / 2 + 0.3, volta, 0], traco: 0 };
    }),
  ];
}

/** Tira a altura de uma peça desenhada em pé, para ela virar pintura no feltro. */
function achatar(peca: Peca): Peca {
  peca.forma.scale(1, 1, 0.02);
  return { ...peca, traco: 0 };
}

function pe(): Peca[] {
  return [
    { forma: torneado([[0.16, 0.05], [0.24, 0.12], [0.2, 0.34], [0.17, 0.42], [0.27, 0.66]], 10), cor: MADEIRA.media },
    ...[0, 1, 2, 3].map((indice): Peca => {
      const volta = (indice * Math.PI) / 2 + Math.PI / 4;
      return { forma: tubo([[Math.cos(volta) * 0.14, 0.16, Math.sin(volta) * 0.14], [Math.cos(volta) * 0.5, 0.045, Math.sin(volta) * 0.5]], [0.06, 0.045], 5, 1), cor: MADEIRA.escura };
    }),
  ];
}

/** O baralho e a bandeja de fichas da casa. */
function coisasDoDealer(): Peca[] {
  const { x, y, z } = LUGAR_DO_BARALHO;
  const bandeja: Trio = [-0.19, ALTURA_DA_MESA, -0.625];
  return [
    { forma: caixa(0.068, 0.017, 0.098, 0.003), cor: '#f3e6c8', posicao: [x, y + 0.0085, z], rotacao: [0, -0.35, 0], traco: 0.7 },
    { forma: caixa(0.26, 0.018, 0.085, 0.006), cor: MADEIRA.escura, posicao: [bandeja[0], bandeja[1] + 0.009, bandeja[2]], traco: 0.8 },
    ...['#c23b2e', '#2f6aa3', '#fbeed2', '#352a30', '#f0b43c'].map((cor, fileira): Peca => {
      const lado = bandeja[0] - 0.098 + fileira * 0.049;
      return { forma: faixa([lado, bandeja[1] + 0.026, bandeja[2] - 0.034], [lado, bandeja[1] + 0.026, bandeja[2] + 0.034], 0.0205, 0.0205, 8), cor, traco: 0.6 };
    }),
  ];
}

function cadeirasEmVolta(): Peca[] {
  return [...TODAS_AS_CADEIRAS.map(lugarDoJogador), lugarDoDealer()].flatMap(({ posicao, giro }) =>
    moverPecas(cadeira(), [posicao.x - Math.sin(giro) * RECUO_DA_CADEIRA, 0, posicao.z - Math.cos(giro) * RECUO_DA_CADEIRA], giro),
  );
}
