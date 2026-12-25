import { BufferGeometry, Color, Float32BufferAttribute, MeshStandardMaterial } from 'three';

/** Fichas de barro da época: cada valor tem uma cor, e as marcas da borda são de osso. */
const FICHAS = [
  { valor: 500, cor: '#b7862c', reserva: 500 },
  { valor: 100, cor: '#2a2422', reserva: 200 },
  { valor: 25, cor: '#2d4468', reserva: 50 },
  { valor: 5, cor: '#96291c', reserva: 5 },
  { valor: 1, cor: '#cdbd97', reserva: 0 },
] as const;
const COR_DE_OSSO = new Color('#d8c9a4');
const COR_DAS_MARCAS_DA_FICHA_CLARA = new Color('#6b4a35');

const RAIO = 0.0225;
const ALTURA = 0.0046;
const GOMOS = 16;
const FICHAS_POR_COLUNA = 9;

type Troca = 'exata' | 'miuda';

/** Quantas fichas de cada cor somam o valor. No monte de cada um, parte fica em fichas miúdas. */
function trocarEmFichas(valor: number, troca: Troca): number[] {
  let restante = Math.max(0, Math.round(valor));
  return FICHAS.map(({ valor: valorDaFicha, reserva }) => {
    const disponivel = troca === 'miuda' ? Math.max(0, restante - reserva) : restante;
    const quantidade = Math.floor(disponivel / valorDaFicha);
    restante -= quantidade * valorDaFicha;
    return quantidade;
  });
}

export const materialDasFichas = new MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });

const pilhasProntas = new Map<string, BufferGeometry>();

/** Pilhas iguais dividem a mesma geometria; valores repetidos são comuns, como os dos blinds. */
export function geometriaDaPilha(valor: number, troca: Troca = 'exata'): BufferGeometry {
  const quantidades = trocarEmFichas(valor, troca);
  const chave = quantidades.join();
  let geometria = pilhasProntas.get(chave);
  if (!geometria) pilhasProntas.set(chave, (geometria = empilhar(quantidades)));
  return geometria;
}

/** Colunas encostadas umas nas outras, com as fichas de maior valor no fundo. */
function empilhar(quantidades: readonly number[]): BufferGeometry {
  const colunas = quantidades.flatMap((quantidade, tipo) =>
    Array.from({ length: Math.ceil(quantidade / FICHAS_POR_COLUNA) }, (_, coluna) => ({
      tipo,
      altura: Math.min(FICHAS_POR_COLUNA, quantidade - coluna * FICHAS_POR_COLUNA),
    })),
  );
  const malha: Malha = { posicoes: [], normais: [], cores: [] };
  colunas.forEach(({ tipo, altura }, indice) => {
    const [x, z] = lugarDaColuna(indice, colunas.length);
    for (let nivel = 0; nivel < altura; nivel++) {
      const semente = indice * 31 + nivel * 7 + tipo;
      acrescentarFicha(malha, {
        x: x + Math.sin(semente * 2.7) * 0.0009,
        z: z + Math.cos(semente * 4.1) * 0.0009,
        y: nivel * ALTURA,
        giro: semente * 1.9,
        cor: new Color(FICHAS[tipo]!.cor),
        marcas: FICHAS[tipo]!.valor === 1 ? COR_DAS_MARCAS_DA_FICHA_CLARA : COR_DE_OSSO,
        temTampa: nivel === altura - 1,
      });
    }
  });
  const geometria = new BufferGeometry();
  geometria.setAttribute('position', new Float32BufferAttribute(malha.posicoes, 3));
  geometria.setAttribute('normal', new Float32BufferAttribute(malha.normais, 3));
  geometria.setAttribute('color', new Float32BufferAttribute(malha.cores, 3));
  return geometria;
}

/** Fileiras de até três colunas, alternadas como favos. */
function lugarDaColuna(indice: number, total: number): [x: number, z: number] {
  const porFileira = total <= 2 ? total : total <= 4 ? 2 : 3;
  const fileira = Math.floor(indice / porFileira);
  const fileiras = Math.ceil(total / porFileira);
  const naFileira = Math.min(porFileira, total - fileira * porFileira);
  const passo = RAIO * 2.08;
  return [((indice % porFileira) - (naFileira - 1) / 2 + (fileira % 2) * 0.25) * passo, (fileira - (fileiras - 1) / 2) * passo * 0.9];
}

interface Malha {
  posicoes: number[];
  normais: number[];
  cores: number[];
}

interface FichaNaPilha {
  x: number;
  y: number;
  z: number;
  giro: number;
  cor: Color;
  marcas: Color;
  temTampa: boolean;
}

type Vertice = readonly [raio: number, y: number, normalParaFora: number, normalParaCima: number];

function acrescentarFicha(malha: Malha, { x, y, z, giro, cor, marcas, temTampa }: FichaNaPilha): void {
  const passo = (Math.PI * 2) / GOMOS;
  for (let gomo = 0; gomo < GOMOS; gomo++) {
    const [de, ate] = [giro + gomo * passo, giro + (gomo + 1) * passo];
    const por = (angulo: number, [raio, altura, paraFora, paraCima]: Vertice, tinta: Color) => {
      const [seno, cosseno] = [Math.sin(angulo), Math.cos(angulo)];
      malha.posicoes.push(x + seno * raio * RAIO, y + altura, z + cosseno * raio * RAIO);
      malha.normais.push(seno * paraFora, paraCima, cosseno * paraFora);
      malha.cores.push(tinta.r, tinta.g, tinta.b);
    };
    const faixa = (embaixo: Vertice, emCima: Vertice, tinta: Color) => {
      por(de, embaixo, tinta), por(ate, embaixo, tinta), por(ate, emCima, tinta);
      por(de, embaixo, tinta), por(ate, emCima, tinta), por(de, emCima, tinta);
    };
    const temMarca = gomo % 4 === 0;
    // As normais abertas para cima e para baixo arredondam a borda e separam uma ficha da outra.
    faixa([1, 0, 0.8, -0.6], [1, ALTURA, 0.8, 0.6], temMarca ? marcas : cor);
    if (!temTampa) continue;
    faixa([1, ALTURA, 0.35, 0.94], [0.7, ALTURA, 0, 1], temMarca ? marcas : cor);
    faixa([0.7, ALTURA, 0, 1], [0.62, ALTURA, 0, 1], marcas);
    faixa([0.62, ALTURA, 0, 1], [0, ALTURA, 0, 1], cor);
  }
}
