import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Object3D, type SpotLight } from 'three';
import { ALTURA_DA_MESA, POSICAO_DO_LUSTRE } from './disposicao';

/**
 * Luz de quem se mexe: personagens, mesa, cartas e fichas. O resto do saloon já vem iluminado
 * de fábrica. A principal desce do lustre; a do feltro devolve um pouco de luz para os rostos
 * que ficam embaixo da aba do chapéu; a azulada é a lua que entra pela porta.
 */
export function Iluminacao({ comSombras, telaPequena }: { comSombras: boolean; telaPequena: boolean }) {
  const lustreRef = useRef<SpotLight>(null);
  const quadros = useRef(0);
  const qualidadeDaSombra = telaPequena ? 1024 : 2048;
  // Redesenhar a sombra custa quase um quadro inteiro. No celular ela anda a cada dois, e não dá para notar.
  useFrame(() => {
    quadros.current++;
    if (lustreRef.current) lustreRef.current.shadow.needsUpdate = !telaPequena || quadros.current % 2 === 0;
  });
  const centroDaMesa = useMemo(() => {
    const alvo = new Object3D();
    alvo.position.set(0, ALTURA_DA_MESA, 0);
    return alvo;
  }, []);
  return (
    <>
      <primitive object={centroDaMesa} />
      <spotLight
        ref={lustreRef}
        target={centroDaMesa}
        color="#ffe0b4"
        position={[...POSICAO_DO_LUSTRE]}
        intensity={8}
        angle={1.12}
        penumbra={0.5}
        decay={2}
        castShadow={comSombras}
        shadow-autoUpdate={false}
        shadow-mapSize={[qualidadeDaSombra, qualidadeDaSombra]}
        shadow-camera-near={0.6}
        shadow-camera-far={3.2}
        shadow-bias={-0.0005}
        shadow-normalBias={0.003}
        shadow-radius={3}
      />
      <pointLight color="#ffc592" position={[0, ALTURA_DA_MESA + 0.34, 0]} intensity={1.15} distance={3.4} decay={2} />
      <directionalLight color="#a9b6cc" position={[-4, 2.4, -1]} intensity={0.4} />
    </>
  );
}
