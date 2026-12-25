import { useEffect, useState } from 'react';
import { andamento } from '../cena/recursos/recursos';
import type { SituacaoDaConexao } from '../conexao/ConexaoComAMesa';

const MILISSEGUNDOS_ENTRE_LEITURAS = 150;

/** Tela cheia até o saloon aparecer pela primeira vez. */
export function Abertura({ situacao }: { situacao: SituacaoDaConexao }) {
  const { fracao, perdeuArquivo } = useAndamento();
  const semResposta = situacao === 'caiu';
  return (
    <div className="abrindo">
      <p className="nome-da-casa">Coiote Manco</p>
      <p role="status">{descreverAbertura(semResposta, perdeuArquivo)}</p>
      {perdeuArquivo ? (
        <button type="button" className="botao botao-vermelho botao-principal" onClick={() => window.location.reload()}>
          Tentar de novo
        </button>
      ) : (
        <div className="barra-de-abertura" aria-hidden="true">
          <span style={{ transform: `scaleX(${semResposta ? 0 : fracao})` }} />
        </div>
      )}
    </div>
  );
}

function descreverAbertura(semResposta: boolean, perdeuArquivo: boolean): string {
  if (semResposta) return 'O saloon não respondeu. Tentando de novo...';
  return perdeuArquivo ? 'Uma parte do saloon não chegou. Confira a sua internet.' : 'Acendendo os lampiões...';
}

/** Parte dos arquivos do saloon e dos personagens que já chegou. Só cresce, mesmo que apareçam arquivos novos. */
function useAndamento(): { fracao: number; perdeuArquivo: boolean } {
  const [leitura, setLeitura] = useState({ fracao: 0, perdeuArquivo: false });
  useEffect(() => {
    const intervalo = window.setInterval(() => {
      const { pedidos, prontos, perdeuArquivo } = andamento;
      setLeitura((anterior) => ({ fracao: Math.max(anterior.fracao, pedidos === 0 ? 0 : prontos / pedidos), perdeuArquivo }));
    }, MILISSEGUNDOS_ENTRE_LEITURAS);
    return () => window.clearInterval(intervalo);
  }, []);
  return leitura;
}

export function AvisosDeConexao({ situacao, aoVoltar }: { situacao: SituacaoDaConexao; aoVoltar: () => void }) {
  if (situacao === 'caiu') {
    return (
      <p className="faixa-de-conexao" role="status">
        Sem conexão. Tentando voltar...
      </p>
    );
  }
  if (situacao === 'abertaEmOutroLugar') {
    return (
      <div className="tela-de-aviso" role="alertdialog" aria-label="Mesa aberta em outra aba">
        <h2>Você está em outra aba</h2>
        <p>Sua cadeira foi aberta em outra aba ou janela, e só uma pode jogar por vez.</p>
        <button type="button" className="botao botao-vermelho botao-principal" onClick={aoVoltar}>
          Jogar nesta aba
        </button>
      </div>
    );
  }
  return null;
}
