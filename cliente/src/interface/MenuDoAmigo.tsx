import { REGRAS, estaNaMao, type AcaoDoJogador, type JogadorNaMesa, type MesaPublica } from '@coiote/compartilhado';
import { useMemo, useState } from 'react';
import { lugarDoJogador } from '../cena/disposicao';
import { useEtiqueta } from '../cena/etiquetas';
import { Icones } from './Icones';
import { formatarFichas } from './textos';

const VALORES_PARA_MANDAR = [25, 100, 500] as const;

interface PropriedadesDoMenu {
  mesa: MesaPublica;
  amigo: JogadorNaMesa;
  eu: JogadorNaMesa;
  enviar: (acao: AcaoDoJogador) => void;
  aoFechar: () => void;
}

/** O que dá para fazer com um amigo depois de tocar nele. */
export function MenuDoAmigo({ mesa, amigo, eu, enviar, aoFechar }: PropriedadesDoMenu) {
  const [escolhendoFichas, setEscolhendoFichas] = useState(false);
  const ponto = useMemo(() => lugarDoJogador(amigo.assento).posicao.setY(0.86), [amigo.assento]);
  const etiquetaRef = useEtiqueta(ponto, true);
  const impedimento = eu.usaBarril ? 'Quem está de barril não pode mandar fichas.' : estaNaMao(mesa, eu) ? 'Espere a mão acabar para mandar fichas.' : null;
  const fazer = (acao: AcaoDoJogador) => {
    enviar(acao);
    aoFechar();
  };

  return (
    <div ref={etiquetaRef} className="etiqueta menu-do-amigo" role="group" aria-label={`Mexer com ${amigo.nome}`}>
      {escolhendoFichas ? (
        <>
          {impedimento && <p>{impedimento}</p>}
          {!impedimento &&
            VALORES_PARA_MANDAR.map((valor) => (
              <button
                key={valor}
                type="button"
                className="ficha"
                data-valor={valor}
                aria-label={`Mandar ${valor} fichas`}
                disabled={eu.fichas - valor < REGRAS.bigBlind}
                onClick={() => fazer({ tipo: 'mandarFichas', alvoId: amigo.id, valor })}
              >
                {formatarFichas(valor)}
              </button>
            ))}
          <button type="button" className="botao botao-discreto" onClick={() => setEscolhendoFichas(false)}>
            Voltar
          </button>
        </>
      ) : (
        <>
          <button type="button" className="provocacao" onClick={() => fazer({ tipo: 'tomate', alvoId: amigo.id })}>
            <Icones.tomate />
            <span>Tomate</span>
          </button>
          <button type="button" className="provocacao" onClick={() => fazer({ tipo: 'brinde', alvoId: amigo.id })}>
            <Icones.copo />
            <span>Brindar</span>
          </button>
          <button type="button" className="provocacao" onClick={() => fazer({ tipo: 'emote', emote: 'apontar', alvoId: amigo.id })}>
            <Icones.apontar />
            <span>Apontar</span>
          </button>
          <button type="button" className="provocacao" onClick={() => setEscolhendoFichas(true)}>
            <Icones.fichas />
            <span>Fichas</span>
          </button>
        </>
      )}
    </div>
  );
}
