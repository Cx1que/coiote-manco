import type { BufferGeometry } from 'three';
import { SOMBRA_NO_FELTRO } from './MesaDePoquer';
import { grade, torneado } from './desenho/formas';
import { TINTA_DO_TRACO, juntarPecas, type Peca } from './desenho/pecas';
import { criarTinta } from './desenho/tinta';

/** Fichas grossas de desenho animado: cada valor tem uma cor, e as marcas da borda são claras. */
const FICHAS = [
  { valor: 500, cor: '#f0b43c', marca: '#fff6e3', reserva: 500 },
  { valor: 100, cor: '#3b3038', marca: '#fbeed2', reserva: 200 },
  { valor: 25, cor: '#2f6aa3', marca: '#fbeed2', reserva: 50 },
  { valor: 5, cor: '#c23b2e', marca: '#fbeed2', reserva: 5 },
  { valor: 1, cor: '#fbeed2', marca: '#c98a4e', reserva: 0 },
] as const;

const RAIO = 0.0245;
const ALTURA = 0.0062;
const GOMOS = 12;
const FICHAS_POR_COLUNA = 7;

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

export const materialDasFichas = criarTinta();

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
  return juntarPecas(colunas.flatMap(({ tipo, altura }, indice) => montarColuna(tipo, altura, lugarDaColuna(indice, colunas.length), indice)));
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

/** Uma coluna é um cilindro listrado: o traço de fora e um risco entre uma ficha e outra bastam para contá-las. */
function montarColuna(tipo: number, altura: number, [x, z]: readonly [number, number], semente: number): Peca[] {
  const { cor, marca } = FICHAS[tipo]!;
  const giro = semente * 1.9;
  const total = altura * ALTURA;
  const naBorda = (volta: number, raio: number, y: number) => [x + Math.sin(giro + volta * Math.PI * 2) * raio, y, z + Math.cos(giro + volta * Math.PI * 2) * raio] as const;
  const GOMOS_COM_MARCA = 4;
  return [
    // Sombra pintada no feltro, puxada para longe do lampião.
    { forma: grade(GOMOS, 1, true, (volta, raio) => naBorda(volta, raio * RAIO * 1.2, 0.0008 + semente * 0.00004), [x, -1, z]), cor: SOMBRA_NO_FELTRO, posicao: [0.004, 0, 0.006], traco: 0, brilho: 1 },
    { forma: torneado([[RAIO, 0.001], [RAIO, total], [0, total]], GOMOS), cor, posicao: [x, 0, z], rotacao: [0, giro, 0], traco: 0.62 },
    ...Array.from({ length: GOMOS_COM_MARCA }, (_, indice): Peca => ({
      forma: grade(1, 2, false, (coluna, linha) => naBorda((indice + coluna * 0.42) / GOMOS_COM_MARCA + 0.02, linha === 1 ? RAIO * 0.66 : RAIO * 1.006, linha === 0 ? 0.001 : total + 0.0003), [x, 0, z]),
      cor: marca,
      traco: 0,
    })),
    { forma: grade(GOMOS, 1, true, (volta, linha) => naBorda(volta, RAIO * (0.44 + 0.09 * linha), total + 0.0004), [x, 0, z]), cor: marca, traco: 0 },
    ...Array.from({ length: altura - 1 }, (_, emenda): Peca => ({ forma: grade(GOMOS, 1, true, (volta, linha) => naBorda(volta, RAIO * 1.012, (emenda + 1) * ALTURA + (linha - 0.5) * 0.0012)), cor: TINTA_DO_TRACO, traco: 0, brilho: 1 })),
  ];
}

