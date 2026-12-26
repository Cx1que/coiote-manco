import type { Aparencia } from '@coiote/compartilhado';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import type { Lugar } from '../disposicao';
import { Animador } from './Animador';
import { Boneco, type Traje } from './Boneco';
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
}

export function Personagem(propriedades: PropriedadesDoPersonagem) {
  const { aparencia, lugar, controle, traje, dealer = false, primeiraPessoa = false, retrato = false, aoTocar } = propriedades;
  const boneco = useBoneco(aparencia, traje, primeiraPessoa);
  const { animador, objetos } = useMemo(
    () => ({ animador: new Animador(boneco), objetos: new ObjetosDaMao(boneco, { copo: !dealer && !retrato, mesa: !retrato }) }),
    [boneco, dealer, retrato],
  );

  useFrame((_, segundos) => animador.atualizar(controle, lugar, objetos, Math.min(segundos, 0.1), { dealer, primeiraPessoa, retrato }));

  return (
    <group position={lugar.posicao} rotation-y={lugar.giro}>
      <primitive object={boneco.grupo} />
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

function useBoneco(aparencia: Aparencia, traje: Traje | undefined, primeiraPessoa: boolean): Boneco {
  // A aparência chega em um objeto novo a cada mensagem da mesa; o que conta é o conteúdo.
  const chave = JSON.stringify([aparencia, traje, primeiraPessoa]);
  const boneco = useMemo(() => new Boneco(aparencia, { traje, primeiraPessoa }), [chave]);
  useEffect(() => () => boneco.descartar(), [boneco]);
  return boneco;
}
