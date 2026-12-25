import { EMOTES, FRASES, type AcaoDoJogador, type Emote, type JogadorNaMesa } from '@coiote/compartilhado';
import { useState } from 'react';
import { pedirRetrato, type Retratos } from '../cena/EstudioDeRetratos';
import { Icones } from './Icones';
import { NOMES_DOS_EMOTES } from './textos';

type Bandeja = 'emotes' | 'frases' | null;

interface PropriedadesDasExpressoes {
  eu: JogadorNaMesa;
  retratos: Retratos;
  enviar: (acao: AcaoDoJogador) => void;
  /** Amigo que está mais perto do meio da tela; serve de alvo para cumprimentar e apontar. */
  descobrirAlvo: () => string | null;
}

export function Expressoes({ eu, retratos, enviar, descobrirAlvo }: PropriedadesDasExpressoes) {
  const [bandeja, setBandeja] = useState<Bandeja>(null);
  const alternar = (escolhida: Bandeja) => setBandeja((atual) => (atual === escolhida ? null : escolhida));
  const fotoDoEmote = (emote: Emote) => retratos.get(pedirRetrato(eu.aparencia, eu.usaBarril, emote).chave);

  return (
    <div className="expressoes">
      {bandeja === 'emotes' && (
        <div className="bandeja bandeja-de-emotes" role="group" aria-label="Emotes">
          {EMOTES.map((emote) => (
            <button
              key={emote}
              type="button"
              className="emote"
              onClick={() => {
                enviar({ tipo: 'emote', emote, alvoId: descobrirAlvo() });
                setBandeja(null);
              }}
            >
              <Foto imagem={fotoDoEmote(emote)} />
              <span>{NOMES_DOS_EMOTES[emote]}</span>
            </button>
          ))}
        </div>
      )}
      {bandeja === 'frases' && (
        <div className="bandeja bandeja-de-frases" role="group" aria-label="Frases">
          {FRASES.map((frase, indiceDaFrase) => (
            <button
              key={frase}
              type="button"
              className="frase"
              onClick={() => {
                enviar({ tipo: 'frase', indiceDaFrase });
                setBandeja(null);
              }}
            >
              {frase}
            </button>
          ))}
        </div>
      )}
      <div className="botoes-de-expressao">
        <button type="button" className="botao botao-redondo" aria-expanded={bandeja === 'emotes'} onClick={() => alternar('emotes')}>
          <Foto imagem={fotoDoEmote('rir')} />
          <span>Emotes</span>
        </button>
        <button type="button" className="botao botao-redondo" aria-expanded={bandeja === 'frases'} onClick={() => alternar('frases')}>
          <Icones.balao />
          <span>Frases</span>
        </button>
      </div>
    </div>
  );
}

export function Foto({ imagem }: { imagem: string | undefined }) {
  return <span className="foto">{imagem && <img src={imagem} alt="" draggable={false} />}</span>;
}
