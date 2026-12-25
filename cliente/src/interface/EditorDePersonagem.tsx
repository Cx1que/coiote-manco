import {
  ACESSORIOS,
  BARBAS,
  CABELOS,
  CHAPEUS,
  CORES_DE_CABELO,
  CORES_DE_CHAPEU,
  CORES_DE_ROUPA,
  ROSTOS,
  ROUPAS,
  TAMANHO_MAXIMO_DO_NOME,
  TONS_DE_PELE,
  lerNome,
  sortearAparencia,
  type Aparencia,
  type PerfilDoJogador,
} from '@coiote/compartilhado';
import { useRef, useState, type ReactNode } from 'react';
import { Icones } from './Icones';
import { NOMES_DAS_BARBAS, NOMES_DAS_ROUPAS, NOMES_DOS_ACESSORIOS, NOMES_DOS_CABELOS, NOMES_DOS_CHAPEUS, NOMES_DOS_ROSTOS } from './textos';

const ABAS = ['Rosto', 'Cabelo', 'Barba', 'Roupa', 'Chapéu', 'Detalhe'] as const;
type Aba = (typeof ABAS)[number];

interface PropriedadesDoEditor {
  perfil: PerfilDoJogador;
  aoMudar: (perfil: PerfilDoJogador) => void;
  textoDoBotao: string;
  semConexao: boolean;
  aoConfirmar: () => void;
  /** O que aparece em cima do botão: a escolha da mesa ou um lembrete da mão. */
  children?: ReactNode;
}

export function EditorDePersonagem({ perfil, aoMudar, textoDoBotao, semConexao, aoConfirmar, children }: PropriedadesDoEditor) {
  const [aba, setAba] = useState<Aba>('Rosto');
  const [faltouONome, setFaltouONome] = useState(false);
  const campoDoNome = useRef<HTMLInputElement>(null);
  const confirmar = () => {
    if (lerNome(perfil.nome)) return aoConfirmar();
    setFaltouONome(true);
    campoDoNome.current?.focus();
  };
  const { aparencia } = perfil;
  const mudarAparencia = (mudanca: Partial<Aparencia>) => aoMudar({ ...perfil, aparencia: { ...aparencia, ...mudanca } });

  return (
    <section className="editor" aria-label="Monte seu personagem">
      <div className="linha-do-nome">
        <label htmlFor="nome-do-jogador">Seu nome</label>
        <input
          ref={campoDoNome}
          id="nome-do-jogador"
          className="campo"
          value={perfil.nome}
          maxLength={TAMANHO_MAXIMO_DO_NOME}
          autoComplete="off"
          enterKeyHint="done"
          aria-invalid={faltouONome}
          aria-describedby={faltouONome ? 'falta-o-nome' : undefined}
          onChange={(evento) => {
            setFaltouONome(false);
            aoMudar({ ...perfil, nome: evento.target.value });
          }}
          onKeyDown={(evento) => {
            // No celular, "concluir" só fecha o teclado para dar para ver o personagem.
            if (evento.key === 'Enter') evento.currentTarget.blur();
          }}
        />
        <button type="button" className="botao botao-com-icone" onClick={() => aoMudar({ ...perfil, aparencia: sortearAparencia(Math.random) })}>
          <Icones.dado />
          Sortear
        </button>
        {faltouONome && (
          <p id="falta-o-nome" role="alert">
            Escreva o nome que os amigos vão ver.
          </p>
        )}
      </div>

      <div className="abas" role="tablist" aria-label="Partes do personagem">
        {ABAS.map((nomeDaAba) => (
          <button key={nomeDaAba} type="button" role="tab" id={`aba-${nomeDaAba}`} aria-controls="opcoes-da-aba" aria-selected={aba === nomeDaAba} onClick={() => setAba(nomeDaAba)}>
            {nomeDaAba}
          </button>
        ))}
      </div>

      <div className="opcoes" role="tabpanel" id="opcoes-da-aba" aria-labelledby={`aba-${aba}`}>
        {aba === 'Rosto' && (
          <>
            <Modelos nomes={NOMES_DOS_ROSTOS} modelos={ROSTOS} escolhido={aparencia.rosto} aoEscolher={(rosto) => mudarAparencia({ rosto })} />
            <Cores titulo="Tom de pele" cores={TONS_DE_PELE} escolhida={aparencia.tomDePele} aoEscolher={(tomDePele) => mudarAparencia({ tomDePele })} />
          </>
        )}
        {aba === 'Cabelo' && (
          <>
            <Modelos nomes={NOMES_DOS_CABELOS} modelos={CABELOS} escolhido={aparencia.cabelo} aoEscolher={(cabelo) => mudarAparencia({ cabelo })} />
            <Cores titulo="Cor do cabelo" cores={CORES_DE_CABELO} escolhida={aparencia.corDoCabelo} aoEscolher={(corDoCabelo) => mudarAparencia({ corDoCabelo })} />
          </>
        )}
        {aba === 'Barba' && <Modelos nomes={NOMES_DAS_BARBAS} modelos={BARBAS} escolhido={aparencia.barba} aoEscolher={(barba) => mudarAparencia({ barba })} />}
        {aba === 'Roupa' && (
          <>
            <Modelos nomes={NOMES_DAS_ROUPAS} modelos={ROUPAS} escolhido={aparencia.roupa} aoEscolher={(roupa) => mudarAparencia({ roupa })} />
            <Cores titulo="Cor da roupa" cores={CORES_DE_ROUPA} escolhida={aparencia.corDaRoupa} aoEscolher={(corDaRoupa) => mudarAparencia({ corDaRoupa })} />
          </>
        )}
        {aba === 'Chapéu' && (
          <>
            <Modelos nomes={NOMES_DOS_CHAPEUS} modelos={CHAPEUS} escolhido={aparencia.chapeu} aoEscolher={(chapeu) => mudarAparencia({ chapeu })} />
            {aparencia.chapeu !== 'nenhum' && (
              <Cores titulo="Cor do chapéu" cores={CORES_DE_CHAPEU} escolhida={aparencia.corDoChapeu} aoEscolher={(corDoChapeu) => mudarAparencia({ corDoChapeu })} />
            )}
          </>
        )}
        {aba === 'Detalhe' && <Modelos nomes={NOMES_DOS_ACESSORIOS} modelos={ACESSORIOS} escolhido={aparencia.acessorio} aoEscolher={(acessorio) => mudarAparencia({ acessorio })} />}
      </div>

      <div className="linha-de-entrada">
        {children}
        <button type="button" className="botao botao-vermelho botao-principal" disabled={semConexao} onClick={confirmar}>
          {textoDoBotao}
        </button>
      </div>
    </section>
  );
}

interface PropriedadesDosModelos<Modelo extends string> {
  nomes: Record<Modelo, string>;
  modelos: readonly Modelo[];
  escolhido: Modelo;
  aoEscolher: (modelo: Modelo) => void;
}

function Modelos<Modelo extends string>({ nomes, modelos, escolhido, aoEscolher }: PropriedadesDosModelos<Modelo>) {
  return (
    <div className="modelos">
      {modelos.map((modelo) => (
        <button key={modelo} type="button" aria-pressed={modelo === escolhido} onClick={() => aoEscolher(modelo)}>
          {nomes[modelo]}
        </button>
      ))}
    </div>
  );
}

interface PropriedadesDasCores {
  titulo: string;
  cores: readonly string[];
  escolhida: string;
  aoEscolher: (cor: string) => void;
}

function Cores({ titulo, cores, escolhida, aoEscolher }: PropriedadesDasCores) {
  return (
    <div className="cores" role="group" aria-label={titulo}>
      {cores.map((cor, indice) => (
        <button key={cor} type="button" aria-pressed={cor === escolhida} aria-label={`${titulo} ${indice + 1}`} style={{ background: cor }} onClick={() => aoEscolher(cor)} />
      ))}
    </div>
  );
}
