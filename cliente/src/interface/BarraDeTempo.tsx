import type { TempoRestante } from './useTempoRestante';

export function BarraDeTempo({ tempo }: { tempo: TempoRestante | null }) {
  return (
    <div className="barra-de-tempo" data-acabando={tempo !== null && tempo.segundos <= 5} aria-hidden="true">
      <span style={{ transform: `scaleX(${tempo?.fracao ?? 0})` }} />
    </div>
  );
}
