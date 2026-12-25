import { REGRAS, type MesaPublica } from '@coiote/compartilhado';
import { useEffect, useState } from 'react';
import { compartilharConvite, copiarLink, montarLink, podeCompartilhar } from '../conexao/convite';
import { Icones } from './Icones';
import { contarPessoas } from './textos';

const MILISSEGUNDOS_COM_COPIADO = 2200;

interface PropriedadesDoConvite {
  mesa: MesaPublica;
  codigo: string;
  aoFechar: () => void;
  aoSair: () => void;
}

/** Link da mesa para mandar aos amigos e a saída para quem quer levantar. */
export function Convite({ mesa, codigo, aoFechar, aoSair }: PropriedadesDoConvite) {
  const lugaresLivres = REGRAS.maximoDeJogadores - mesa.jogadores.length;
  const { copiado, copiar } = useCopiaDoLink(codigo);

  return (
    <div className="folha convite" role="dialog" aria-label="Convidar amigos">
      <header>
        <h2>Chame os amigos</h2>
        <button type="button" className="botao-fechar" aria-label="Fechar o convite" onClick={aoFechar}>
          <Icones.fechar />
        </button>
      </header>
      <p>
        {lugaresLivres > 0
          ? `${lugaresLivres === 1 ? 'Cabe' : 'Cabem'} mais ${contarPessoas(lugaresLivres)}. Quem abrir este link cai nesta mesa:`
          : 'A mesa está cheia. Quem abrir este link espera alguém levantar:'}
      </p>
      <input readOnly value={montarLink(codigo)} aria-label="Link da mesa" onFocus={(evento) => evento.currentTarget.select()} />
      <div className="botoes-do-convite">
        <button type="button" className="botao botao-vermelho" onClick={() => void copiar()}>
          {copiado ? 'Link copiado' : 'Copiar link'}
        </button>
        {podeCompartilhar() && (
          <button type="button" className="botao" onClick={() => void compartilharConvite(codigo)}>
            Compartilhar
          </button>
        )}
      </div>
      <p>
        Código da mesa: <strong>{codigo}</strong>
      </p>
      <SairDaMesa aoSair={aoSair} />
    </div>
  );
}

/** Pergunta antes: quem levanta perde as fichas e volta do zero. */
function SairDaMesa({ aoSair }: { aoSair: () => void }) {
  const [confirmando, setConfirmando] = useState(false);
  if (!confirmando) {
    return (
      <button type="button" className="botao-de-sair" onClick={() => setConfirmando(true)}>
        Sair da mesa
      </button>
    );
  }
  return (
    <div className="confirmar-saida" role="group" aria-label="Sair da mesa">
      <p>Suas fichas e seu placar ficam para trás.</p>
      <button type="button" className="botao botao-vermelho" onClick={aoSair}>
        Sair mesmo
      </button>
      <button type="button" className="botao" onClick={() => setConfirmando(false)}>
        Ficar
      </button>
    </div>
  );
}

/** No celular abre as conversas direto; no computador copia o link. */
export function BotaoDeConvidar({ codigo, aoNaoCopiar }: { codigo: string; aoNaoCopiar: () => void }) {
  const { copiado, copiar } = useCopiaDoLink(codigo);
  const convidar = async () => {
    if (podeCompartilhar()) return compartilharConvite(codigo);
    if (!(await copiar())) aoNaoCopiar();
  };
  return (
    <button type="button" className="botao botao-vermelho botao-principal botao-com-icone" onClick={() => void convidar()}>
      <Icones.convidar />
      {copiado ? 'Link copiado, é só colar' : 'Chamar amigos'}
    </button>
  );
}

function useCopiaDoLink(codigo: string): { copiado: boolean; copiar: () => Promise<boolean> } {
  const [copiado, setCopiado] = useState(false);
  useEffect(() => {
    if (!copiado) return;
    const espera = window.setTimeout(() => setCopiado(false), MILISSEGUNDOS_COM_COPIADO);
    return () => window.clearTimeout(espera);
  }, [copiado]);
  const copiar = async () => {
    const copiou = await copiarLink(codigo);
    setCopiado(copiou);
    return copiou;
  };
  return { copiado, copiar };
}
