import { describe, expect, it } from 'vitest';
import { calcularPotes, type Contribuicao } from '../src';
import { sorteioPrevisivel } from './apoio';

const fichasDe = (jogadorId: string, valor: number, concorre = true): Contribuicao => ({ jogadorId, valor, concorre });

describe('potes', () => {
  it('faz um pote só quando todos cobrem a mesma aposta', () => {
    expect(calcularPotes([fichasDe('ana', 100), fichasDe('beto', 100), fichasDe('caio', 40, false)])).toEqual([
      { valor: 240, concorrentes: ['ana', 'beto'] },
    ]);
  });

  it('abre um pote paralelo para cada all-in menor', () => {
    expect(calcularPotes([fichasDe('ana', 50), fichasDe('beto', 200), fichasDe('caio', 200), fichasDe('duda', 120, false)])).toEqual([
      { valor: 200, concorrentes: ['ana', 'beto', 'caio'] },
      { valor: 370, concorrentes: ['beto', 'caio'] },
    ]);
  });

  it('deixa no último pote as fichas altas de quem saiu', () => {
    expect(calcularPotes([fichasDe('ana', 50), fichasDe('beto', 50), { jogadorId: null, valor: 300, concorre: false }])).toEqual([
      { valor: 400, concorrentes: ['ana', 'beto'] },
    ]);
  });

  it('confere com uma conta feita ficha por ficha, em mil situações sorteadas', () => {
    const sortear = sorteioPrevisivel(21);
    for (let situacao = 0; situacao < 1000; situacao++) {
      const pessoas = Array.from({ length: 2 + Math.floor(sortear() * 4) }, (_, indice) => ({
        ...fichasDe(`p${indice}`, 1 + Math.floor(sortear() * 30), indice < 2 || sortear() < 0.7),
        forca: sortear(),
      }));
      const ganhosPelosPotes = new Map<string, number>();
      for (const { valor, concorrentes } of calcularPotes(pessoas)) {
        const vencedor = pessoas.filter(({ jogadorId }) => concorrentes.includes(jogadorId!)).sort((um, outro) => outro.forca - um.forca)[0]!;
        ganhosPelosPotes.set(vencedor.jogadorId!, (ganhosPelosPotes.get(vencedor.jogadorId!) ?? 0) + valor);
      }
      const ganhosFichaPorFicha = new Map<string, number>();
      const maiorAposta = Math.max(...pessoas.filter(({ concorre }) => concorre).map(({ valor }) => valor));
      for (let camada = 1; camada <= 31; camada++) {
        const fichas = pessoas.filter(({ valor }) => valor >= camada).length;
        const disputa = pessoas.filter(({ valor, concorre }) => concorre && valor >= Math.min(camada, maiorAposta));
        const vencedor = disputa.sort((um, outro) => outro.forca - um.forca)[0]!;
        if (fichas > 0) ganhosFichaPorFicha.set(vencedor.jogadorId!, (ganhosFichaPorFicha.get(vencedor.jogadorId!) ?? 0) + fichas);
      }
      expect(Object.fromEntries(ganhosPelosPotes)).toEqual(Object.fromEntries(ganhosFichaPorFicha));
    }
  });
});
