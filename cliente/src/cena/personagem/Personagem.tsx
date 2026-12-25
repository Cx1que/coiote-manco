import type { Aparencia } from '@coiote/compartilhado';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useState } from 'react';
import type { Lugar } from '../disposicao';
import { Animador } from './Animador';
import { montarBoneco, type Boneco, type Traje } from './Boneco';
import type { ControleDoPersonagem } from './ControleDoPersonagem';
import { ObjetosDaMao } from './objetosDaMao';

interface PropriedadesDoPersonagem {
  aparencia: Aparencia;
  lugar: Lugar;
  controle: ControleDoPersonagem;
  /** Substitui a roupa escolhida no editor (o barril de quem quebrou e a roupa do dealer). */
  traje?: Traje | undefined;
  dealer?: boolean;
  /** Esconde a cabeça, porque a câmera está dentro dela. */
  primeiraPessoa?: boolean;
  /** Só a pessoa, sem copo e parada, para as fotos da interface. */
  retrato?: boolean;
  aoTocar?: (() => void) | undefined;
  aoAparecer?: (() => void) | undefined;
}

export function Personagem(propriedades: PropriedadesDoPersonagem) {
  const { aparencia, lugar, controle, traje, dealer = false, primeiraPessoa = false, retrato = false, aoTocar, aoAparecer } = propriedades;
  const boneco = useBoneco(aparencia, traje, primeiraPessoa);
  const montagem = useMemo(() => {
    if (!boneco) return null;
    const objetos = new ObjetosDaMao(boneco, !dealer && !retrato);
    boneco.grupo.add(objetos.grupo);
    return { animador: new Animador(boneco), objetos };
  }, [boneco, dealer, retrato]);

  useEffect(() => {
    if (boneco) aoAparecer?.();
  }, [boneco, aoAparecer]);

  useFrame((_, segundos) => montagem?.animador.atualizar(controle, lugar, montagem.objetos, Math.min(segundos, 0.1), { dealer, primeiraPessoa, retrato }));

  return (
    <group position={lugar.posicao} rotation-y={lugar.giro}>
      {boneco && <primitive object={boneco.grupo} />}
      {aoTocar && (
        <mesh
          visible={false}
          position={[0, 1, 0.05]}
          onClick={(evento) => {
            // Arrastar para olhar em volta não conta como toque no amigo.
            if (evento.delta > 8) return;
            evento.stopPropagation();
            aoTocar();
          }}
        >
          <capsuleGeometry args={[0.26, 0.6, 4, 10]} />
        </mesh>
      )}
    </group>
  );
}

/** Monta o personagem e troca pelo novo só quando ele fica pronto, sem piscar no meio. */
function useBoneco(aparencia: Aparencia, traje: Traje | undefined, primeiraPessoa: boolean): Boneco | null {
  const [boneco, setBoneco] = useState<Boneco | null>(null);
  // A aparência chega em um objeto novo a cada mensagem da mesa; o que conta é o conteúdo.
  const chave = JSON.stringify([aparencia, traje, primeiraPessoa]);

  useEffect(() => {
    let aindaInteressa = true;
    montarBoneco(aparencia, { traje, primeiraPessoa }).then(
      (pronto) => (aindaInteressa ? setBoneco(pronto) : pronto.descartar()),
      (erro: unknown) => console.error('Não foi possível montar o personagem.', erro),
    );
    return () => {
      aindaInteressa = false;
    };
  }, [chave]);

  useEffect(() => () => boneco?.descartar(), [boneco]);
  return boneco;
}
