import { sortearCodigo, type Sorteio } from '@coiote/compartilhado';
import { MesaAoVivo } from './MesaAoVivo';

const MAXIMO_DE_MESAS = 200;

/** Todas as mesas abertas. Elas vivem na memória: se o servidor reinicia, as fichas voltam ao começo. */
export class Salao {
  private readonly mesas = new Map<string, MesaAoVivo>();

  constructor(private readonly sortear: Sorteio) {}

  get quantidadeDeMesas(): number {
    return this.mesas.size;
  }

  /**
   * Sem código, abre uma mesa nova. Com um código que não existe mais, reabre a mesa com
   * ele: assim o link do convite continua levando todo mundo para o mesmo lugar.
   */
  encontrarMesa(codigo: string | null): MesaAoVivo | null {
    const mesaAberta = codigo ? this.mesas.get(codigo) : undefined;
    if (mesaAberta) return mesaAberta;
    if (this.mesas.size >= MAXIMO_DE_MESAS) return null;

    const codigoDaMesa = codigo ?? this.sortearCodigoLivre();
    const mesa = new MesaAoVivo(codigoDaMesa, this.sortear, () => {
      mesa.encerrar();
      this.mesas.delete(codigoDaMesa);
    });
    this.mesas.set(codigoDaMesa, mesa);
    return mesa;
  }

  encerrar(): void {
    this.mesas.forEach((mesa) => mesa.encerrar());
    this.mesas.clear();
  }

  private sortearCodigoLivre(): string {
    let codigo = sortearCodigo(this.sortear);
    while (this.mesas.has(codigo)) codigo = sortearCodigo(this.sortear);
    return codigo;
  }
}
