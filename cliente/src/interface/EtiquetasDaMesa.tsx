import { REGRAS, descreverCombinacao, type JogadorNaMesa, type MesaPublica } from '@coiote/compartilhado';
import { useMemo } from 'react';
import { anguloDaCadeira, lugarDoJogador, pontoNaMesa, RAIO_DAS_APOSTAS } from '../cena/disposicao';
import { useEtiqueta } from '../cena/etiquetas';
import { BarraDeTempo } from './BarraDeTempo';
import { descreverAcao, formatarFichas, formatarSaldo } from './textos';
import { useTempoRestante } from './useTempoRestante';

/** Acima do chapéu de quem está sentado. */
const ALTURA_DO_NOME = 1.56;
const ALTURA_DO_VALOR = 0.075;

export interface Fala {
  id: number;
  jogadorId: string;
  texto: string;
}

interface PropriedadesDasEtiquetas {
  mesa: MesaPublica;
  meuId: string;
  falas: readonly Fala[];
  aoTocarNoNome: (jogadorId: string, estaForaDaTela: boolean) => void;
}

/** Nomes, apostas e balões que acompanham cada pessoa dentro da cena. */
export function EtiquetasDaMesa({ mesa, meuId, falas, aoTocarNoNome }: PropriedadesDasEtiquetas) {
  const amigos = mesa.jogadores.filter((jogador) => jogador.id !== meuId);
  return (
    <div className="etiquetas">
      {mesa.jogadores.filter((jogador) => jogador.apostaDaRua > 0).map((jogador) => (
        <Aposta key={jogador.id} assento={jogador.assento} valor={jogador.apostaDaRua} />
      ))}
      {amigos.map((amigo) => (
        <Nome key={amigo.id} jogador={amigo} mesa={mesa} fala={falas.find((fala) => fala.jogadorId === amigo.id)} aoTocar={aoTocarNoNome} />
      ))}
    </div>
  );
}

function Aposta({ assento, valor }: { assento: number; valor: number }) {
  const ponto = useMemo(() => pontoNaMesa(anguloDaCadeira(assento), RAIO_DAS_APOSTAS, 0, ALTURA_DO_VALOR), [assento]);
  const etiquetaRef = useEtiqueta(ponto);
  return (
    <p ref={etiquetaRef} className="etiqueta aposta">
      {formatarFichas(valor)}
    </p>
  );
}

interface PropriedadesDoNome {
  jogador: JogadorNaMesa;
  mesa: MesaPublica;
  fala: Fala | undefined;
  aoTocar: (jogadorId: string, estaForaDaTela: boolean) => void;
}

function Nome({ jogador, mesa, fala, aoTocar }: PropriedadesDoNome) {
  const ponto = useMemo(() => lugarDoJogador(jogador.assento).posicao.setY(ALTURA_DO_NOME), [jogador.assento]);
  const etiquetaRef = useEtiqueta(ponto, true);
  const estaNaVez = mesa.vezDe === jogador.id;
  const novidade = descreverNovidade(jogador, mesa);
  return (
    <div
      ref={etiquetaRef}
      className="etiqueta pessoa"
      data-na-vez={estaNaVez}
      data-sem-conexao={!jogador.conectado}
      data-fora={jogador.situacao === 'desistiu' || jogador.situacao === 'fora'}
    >
      {fala && (
        <p key={fala.id} className="balao">
          {fala.texto}
        </p>
      )}
      <button type="button" className="nome" onClick={(evento) => aoTocar(jogador.id, evento.currentTarget.parentElement?.dataset['borda'] !== 'dentro')}>
        <strong>{jogador.nome}</strong>
        <span>{jogador.conectado ? formatarFichas(jogador.fichas) : 'sem conexão'}</span>
        {novidade && <em data-tom={novidade.tom}>{novidade.texto}</em>}
        {estaNaVez && <TempoDaVez mesa={mesa} />}
      </button>
    </div>
  );
}

function TempoDaVez({ mesa }: { mesa: MesaPublica }) {
  return <BarraDeTempo tempo={useTempoRestante(mesa, REGRAS.segundosPorJogada)} />;
}

/** No fim da mão, o que a pessoa tinha e quanto levou; antes disso, a última jogada dela. */
function descreverNovidade({ desfecho, ultimaAcao, situacao }: JogadorNaMesa, mesa: MesaPublica): { texto: string; tom: 'bom' | 'neutro' } | null {
  if (mesa.fase === 'pagamento' && desfecho) {
    const { ganhou, combinacao } = desfecho;
    const partes = [combinacao && descreverCombinacao(combinacao), ganhou > 0 && formatarSaldo(ganhou)].filter(Boolean);
    if (partes.length > 0) return { texto: partes.join(': '), tom: ganhou > 0 ? 'bom' : 'neutro' };
  }
  if (situacao === 'fora') return mesa.mao > 0 && mesa.fase !== 'espera' ? { texto: 'espera a próxima mão', tom: 'neutro' } : null;
  return ultimaAcao && { texto: descreverAcao(ultimaAcao), tom: 'neutro' };
}
