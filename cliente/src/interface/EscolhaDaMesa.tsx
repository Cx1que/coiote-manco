import type { MesaPublica } from '@coiote/compartilhado';
import { useState } from 'react';
import { abrirMesaNova, irParaAMesa, procurarCodigo } from '../conexao/convite';
import { listarNomes } from './textos';

/** Mostra em que mesa a pessoa vai sentar, quem já está lá e deixa entrar em outra pelo código. */
export function EscolhaDaMesa({ mesa, codigo }: { mesa: MesaPublica; codigo: string }) {
  const [trocando, setTrocando] = useState(false);
  const [textoDigitado, setTextoDigitado] = useState('');
  const codigoDigitado = procurarCodigo(textoDigitado);
  const irParaAMesaDigitada = () => {
    if (codigoDigitado) irParaAMesa(codigoDigitado);
  };

  if (trocando) {
    return (
      <div className="escolha-da-mesa">
        <input
          autoFocus
          className="campo"
          aria-label="Código ou link da mesa"
          placeholder="Código ou link da mesa"
          value={textoDigitado}
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="go"
          onChange={(evento) => setTextoDigitado(evento.target.value)}
          onKeyDown={(evento) => {
            if (evento.key === 'Enter') irParaAMesaDigitada();
          }}
        />
        <button type="button" className="botao" disabled={!codigoDigitado} onClick={irParaAMesaDigitada}>
          Entrar
        </button>
        <button type="button" className="botao botao-discreto" onClick={() => setTrocando(false)}>
          Voltar
        </button>
      </div>
    );
  }
  const nomes = mesa.jogadores.map((jogador) => jogador.nome);
  return (
    <div className="escolha-da-mesa">
      <p>
        <strong>
          <span>Mesa </span>
          {codigo}
        </strong>
        <small>{nomes.length === 0 ? 'Ainda vazia' : `${listarNomes(nomes)} já ${nomes.length === 1 ? 'sentou' : 'sentaram'}`}</small>
      </p>
      <button type="button" className="botao botao-discreto" aria-label="Trocar de mesa" onClick={() => setTrocando(true)}>
        Trocar
      </button>
    </div>
  );
}

/** Aparece no lugar do editor quando as 5 cadeiras estão ocupadas; some sozinho se alguém levantar. */
export function MesaCheia({ mesa }: { mesa: MesaPublica }) {
  return (
    <section className="editor mesa-cheia" aria-label="Mesa cheia">
      <h2>Mesa cheia</h2>
      <p>{listarNomes(mesa.jogadores.map((jogador) => jogador.nome))} estão jogando. Se alguém levantar, a cadeira aparece aqui para você.</p>
      <button type="button" className="botao botao-vermelho botao-principal" onClick={abrirMesaNova}>
        Abrir outra mesa
      </button>
    </section>
  );
}
