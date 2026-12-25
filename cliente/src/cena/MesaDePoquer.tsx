import { CircleGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, RepeatWrapping, Vector3 } from 'three';
import { ALTURA_DA_MESA, RAIO_DO_FELTRO, lugarDoDealer, lugarDoJogador, type Lugar } from './disposicao';
import { carregarMoveis } from './moveis';
import { carregarTextura } from './recursos/recursos';
import { usePronto } from './usePronto';

const TODAS_AS_CADEIRAS = [0, 1, 2, 3, 4];
/** O quadril de quem senta fica um pouco à frente do encosto. */
const RECUO_DA_CADEIRA = 0.03;

export function MesaDePoquer() {
  const mesa = usePronto(montarMesaDePoquer);
  return mesa && <primitive object={mesa} />;
}

async function montarMesaDePoquer(): Promise<Group> {
  const [mesa, coisasDoDealer, cadeira, feltro] = await Promise.all([
    carregarMoveis('mesa/mesa.bin', 'mesa.'),
    carregarMoveis('mesa/mesa.bin', 'dealer.'),
    carregarMoveis('mesa/mesa.bin', 'cadeira.'),
    montarFeltro(),
  ]);
  const cadeiras = [...TODAS_AS_CADEIRAS.map(lugarDoJogador), lugarDoDealer()];
  return new Group().add(...mesa.malhas, ...coisasDoDealer.malhas, ...cadeira.malhas.map((peca) => repetirNosLugares(peca, cadeiras)), feltro);
}

async function montarFeltro(): Promise<Mesh> {
  const [cor, trama] = await Promise.all([carregarTextura('mesa/feltro-cor.webp'), carregarTextura('salao/pano-relevo.webp', 'relevo')]);
  cor.anisotropy = 8;
  const tramaDoFeltro = trama.clone();
  tramaDoFeltro.wrapS = tramaDoFeltro.wrapT = RepeatWrapping;
  tramaDoFeltro.repeat.setScalar(8);
  const material = new MeshStandardMaterial({ map: cor, normalMap: tramaDoFeltro, roughness: 0.97 });
  material.normalScale.setScalar(0.7);
  const feltro = new Mesh(new CircleGeometry(RAIO_DO_FELTRO, 72), material);
  feltro.rotation.x = -Math.PI / 2;
  feltro.position.y = ALTURA_DA_MESA;
  feltro.receiveShadow = true;
  return feltro;
}

function repetirNosLugares(peca: Mesh, lugares: readonly Lugar[]): InstancedMesh {
  const repetidas = new InstancedMesh(peca.geometry, peca.material, lugares.length);
  const eixoVertical = new Vector3(0, 1, 0);
  lugares.forEach(({ posicao, giro }, indice) => {
    const virada = new Quaternion().setFromAxisAngle(eixoVertical, giro);
    const lugar = new Vector3(0, 0, -RECUO_DA_CADEIRA).applyQuaternion(virada).add(posicao);
    repetidas.setMatrixAt(indice, new Matrix4().compose(lugar, virada, new Vector3(1, 1, 1)));
  });
  repetidas.castShadow = repetidas.receiveShadow = true;
  return repetidas;
}
