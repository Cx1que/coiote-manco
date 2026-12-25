import {
  EMOTES,
  proximoAssentoLivre,
  type AcaoDoJogador,
  type Emote,
  type JogadorNaMesa,
  type MesaPublica,
  type PerfilDoJogador,
} from '@coiote/compartilhado';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { Etapa } from './cena/CameraDoJogador';
import { CenaDoJogo } from './cena/CenaDoJogo';
import { DiretorDaCena } from './cena/DiretorDaCena';
import { EstudioDeRetratos, pedirRetrato, type PedidoDeRetrato, type Retratos } from './cena/EstudioDeRetratos';
import { OlharDoJogador } from './cena/OlharDoJogador';
import { ConexaoComAMesa } from './conexao/ConexaoComAMesa';
import { lerCodigoDoEndereco, mostrarCodigoNoEndereco } from './conexao/convite';
import { Abertura, AvisosDeConexao } from './interface/AvisosDeConexao';
import { EditorDePersonagem } from './interface/EditorDePersonagem';
import { EscolhaDaMesa, MesaCheia } from './interface/EscolhaDaMesa';
import type { Fala } from './interface/EtiquetasDaMesa';
import { descreverMomento } from './interface/PainelDeJogo';
import { useRecados } from './interface/Recados';
import { TelaDaMesa } from './interface/TelaDaMesa';
import { carregarPerfil, carregarSom, salvarPerfil, salvarSom } from './perfilSalvo';
import { MesaDeSom } from './som/MesaDeSom';

const MILISSEGUNDOS_DA_FALA = 2800;
const MILISSEGUNDOS_DO_AVISO = 2600;
const MILISSEGUNDOS_DO_TOMATE = 3100;
/** As fotos esperam a câmera sentar, para não disputar a placa de vídeo com ela. */
const MILISSEGUNDOS_ATE_AS_FOTOS = 1900;

export function App() {
  const [perfil, setPerfil] = useState<PerfilDoJogador>(carregarPerfil);
  const [trocandoDeRoupa, setTrocandoDeRoupa] = useState(false);
  const [cenaPronta, setCenaPronta] = useState(false);
  const [falas, setFalas] = useState<readonly Fala[]>([]);
  const [aviso, setAviso] = useValorTemporario<string>(MILISSEGUNDOS_DO_AVISO);
  const [tomatada, setTomatada] = useValorTemporario<number>(MILISSEGUNDOS_DO_TOMATE);
  const [amigoSelecionado, setAmigoSelecionado] = useState<string | null>(null);
  const movimentoReduzido = useMovimentoReduzido();
  const olhar = useMemo(() => new OlharDoJogador(), []);
  const { som, preferencias, alternarSom } = useSom();
  const { conexao, diretor } = useSessao(som, () => setTomatada(performance.now()));
  const { situacao, codigo, meuId, mesa } = useSyncExternalStore(conexao.assinarEstado, conexao.lerEstado);
  const { recados, mandarRecado } = useRecados(mesa, meuId);

  const eu = mesa?.jogadores.find((jogador) => jogador.id === meuId) ?? null;
  const assentoLivre = mesa && proximoAssentoLivre(mesa);
  const etapa = descobrirEtapa(eu, trocandoDeRoupa, assentoLivre);
  const { retratos, estudio } = useRetratos(mesa, eu, etapa);

  const mostrarFala = useCallback((jogadorId: string, texto: string) => {
    const fala: Fala = { id: performance.now(), jogadorId, texto };
    setFalas((anteriores) => [...anteriores.filter((anterior) => anterior.jogadorId !== jogadorId), fala]);
    window.setTimeout(() => setFalas((atuais) => atuais.filter((atual) => atual.id !== fala.id)), MILISSEGUNDOS_DA_FALA);
  }, []);
  useEffect(
    () =>
      conexao.assinarEventos((evento) => {
        if (evento.tipo === 'sentouDeNovo') return mandarRecado('Sua cadeira tinha sido liberada. Você voltou com 1.000 fichas.');
        diretor.receber(evento);
        if (evento.tipo === 'recusa') setAviso(evento.motivo);
        if (evento.tipo === 'frase') mostrarFala(evento.jogadorId, evento.texto);
      }),
    [conexao, diretor, mandarRecado, mostrarFala, setAviso],
  );
  useEffect(() => {
    if (codigo) mostrarCodigoNoEndereco(codigo);
  }, [codigo]);
  useEffect(() => {
    // O servidor é quem sabe como estou na mesa: pode ter numerado meu nome ou me reconhecido depois de recarregar.
    if (eu) setPerfil({ nome: eu.nome, aparencia: eu.aparencia });
  }, [eu?.id]);

  const enviar = useCallback((acao: AcaoDoJogador) => conexao.enviar(acao), [conexao]);
  const avisarQueACenaEstaPronta = useCallback(() => setCenaPronta(true), []);
  if (!mesa || !codigo) return <Abertura situacao={situacao} />;

  const confirmarPersonagem = () => {
    som.ligar();
    salvarPerfil(perfil);
    olhar.voltarParaAMesa();
    if (eu) conexao.mudarPerfil(perfil);
    else conexao.sentar(perfil);
    setTrocandoDeRoupa(false);
  };
  const momento = eu && descreverMomento(mesa, eu);

  return (
    <div className="jogo">
      <div className="cena">
        <CenaDoJogo
          mesa={mesa}
          eu={eu}
          meuAssento={eu?.assento ?? assentoLivre ?? 0}
          etapa={etapa}
          minhaAparencia={perfil.aparencia}
          diretor={diretor}
          olhar={olhar}
          aoOlhar={(olharAtual) => enviar({ tipo: 'olhar', olhar: olharAtual })}
          aoTocarNoAmigo={setAmigoSelecionado}
          aoTocarNoVazio={() => setAmigoSelecionado(null)}
          aoFicarPronta={avisarQueACenaEstaPronta}
          movimentoReduzido={movimentoReduzido}
        >
          {estudio}
        </CenaDoJogo>
      </div>

      {eu && etapa === 'mesa' ? (
        <TelaDaMesa
          mesa={mesa}
          eu={eu}
          codigo={codigo}
          conectada={situacao === 'conectada'}
          falas={falas}
          aviso={aviso}
          recados={recados}
          tomatada={tomatada}
          retratos={retratos}
          olhar={olhar}
          som={preferencias}
          aoAlternarSom={alternarSom}
          amigoSelecionado={amigoSelecionado}
          aoSelecionarAmigo={setAmigoSelecionado}
          enviar={enviar}
          aoTrocarDeRoupa={() => setTrocandoDeRoupa(true)}
          aoSair={() => conexao.levantar()}
        />
      ) : (
        <div className="interface">
          <div className="letreiro">
            <h1>Coiote Manco</h1>
            <p>Pôquer de saloon para jogar com os amigos</p>
          </div>
          {etapa === 'assistindo' ? (
            <MesaCheia mesa={mesa} />
          ) : (
            <EditorDePersonagem
              perfil={perfil}
              aoMudar={(perfilNovo) => {
                setPerfil(perfilNovo);
                if (perfilNovo.aparencia !== perfil.aparencia) diretor.meuPersonagem.tocarSeEstiverLivre('cumprimentar');
              }}
              textoDoBotao={eu ? 'Voltar para a mesa' : 'Sentar à mesa'}
              semConexao={situacao !== 'conectada'}
              aoConfirmar={confirmarPersonagem}
            >
              {momento ? <p className="lembrete">{momento.texto}</p> : <EscolhaDaMesa mesa={mesa} codigo={codigo} />}
            </EditorDePersonagem>
          )}
        </div>
      )}
      <AvisosDeConexao situacao={situacao} aoVoltar={() => conexao.voltarParaEstaAba()} />
      {!cenaPronta && <Abertura situacao={situacao} />}
    </div>
  );
}

function descobrirEtapa(eu: JogadorNaMesa | null, trocandoDeRoupa: boolean, assentoLivre: number | null): Etapa {
  if (eu) return trocandoDeRoupa ? 'personagem' : 'mesa';
  return assentoLivre === null ? 'assistindo' : 'personagem';
}

// ---------------------------------------------------------------------------
// Ligações com a mesa, as fotos, o som e o navegador
// ---------------------------------------------------------------------------

function useSessao(som: MesaDeSom, aoLevarTomate: () => void): { conexao: ConexaoComAMesa; diretor: DiretorDaCena } {
  const aoLevarTomateAtual = useRef(aoLevarTomate);
  aoLevarTomateAtual.current = aoLevarTomate;
  const [sessao] = useState(() => {
    const conexao = new ConexaoComAMesa(lerCodigoDoEndereco());
    const diretor = new DiretorDaCena(() => conexao.lerEstado().meuId, som, { aoLevarTomate: () => aoLevarTomateAtual.current() });
    return { conexao, diretor };
  });
  useEffect(() => {
    sessao.conexao.ligar();
    return () => {
      sessao.conexao.encerrar();
      sessao.diretor.encerrar();
    };
  }, [sessao]);
  return sessao;
}

function useRetratos(mesa: MesaPublica | null, eu: JogadorNaMesa | null, etapa: Etapa) {
  const [retratos, setRetratos] = useState<Retratos>(new Map());
  const [podeFotografar, setPodeFotografar] = useState(false);
  const guardarRetrato = useCallback((chave: string, imagem: string) => setRetratos((anteriores) => new Map(anteriores).set(chave, imagem)), []);
  const pedidos = usePedidosDeRetrato(mesa, eu);

  useEffect(() => {
    if (etapa !== 'mesa') return setPodeFotografar(false);
    const espera = window.setTimeout(() => setPodeFotografar(true), MILISSEGUNDOS_ATE_AS_FOTOS);
    return () => window.clearTimeout(espera);
  }, [etapa]);
  return { retratos, estudio: podeFotografar && <EstudioDeRetratos pedidos={pedidos} aoRevelar={guardarRetrato} /> };
}

function usePedidosDeRetrato(mesa: MesaPublica | null, eu: JogadorNaMesa | null): readonly PedidoDeRetrato[] {
  const jogadores = mesa?.jogadores;
  // A lista de jogadores muda a cada carta; as fotos, só quando muda a cara de alguém.
  const chave = jogadores?.map((jogador) => pedirRetrato(jogador.aparencia, jogador.usaBarril).chave).join(';');
  return useMemo(() => {
    if (!jogadores) return [];
    const emotes: readonly Emote[] = eu ? EMOTES : [];
    return [
      ...emotes.map((emote) => pedirRetrato(eu!.aparencia, eu!.usaBarril, emote)),
      ...jogadores.map((jogador) => pedirRetrato(jogador.aparencia, jogador.usaBarril)),
    ];
  }, [chave, eu?.id]);
}

function useSom() {
  const [preferencias, setPreferencias] = useState(carregarSom);
  const som = useMemo(() => new MesaDeSom(), []);
  useEffect(() => {
    som.definirEfeitos(preferencias.efeitos);
    som.definirMusica(preferencias.musica);
    salvarSom(preferencias);
  }, [som, preferencias]);
  const alternarSom = (qual: keyof typeof preferencias) => setPreferencias((atuais) => ({ ...atuais, [qual]: !atuais[qual] }));
  return { som, preferencias, alternarSom };
}

function useValorTemporario<Valor>(milissegundos: number) {
  const [valor, setValor] = useState<Valor | null>(null);
  useEffect(() => {
    if (valor === null) return;
    const espera = window.setTimeout(() => setValor(null), milissegundos);
    return () => window.clearTimeout(espera);
  }, [valor, milissegundos]);
  return [valor, setValor] as const;
}

const PREFERENCIA_DE_MOVIMENTO = '(prefers-reduced-motion: reduce)';

function useMovimentoReduzido(): boolean {
  return useSyncExternalStore(
    (ouvinte) => {
      const consulta = window.matchMedia(PREFERENCIA_DE_MOVIMENTO);
      consulta.addEventListener('change', ouvinte);
      return () => consulta.removeEventListener('change', ouvinte);
    },
    () => window.matchMedia(PREFERENCIA_DE_MOVIMENTO).matches,
  );
}
