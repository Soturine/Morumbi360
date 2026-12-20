import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createFieldRoot, fieldToWorld, worldToField } from './frame.ts';
import { CameraController } from './controls.ts';

// Orientação real (ciclo 7): o frame do campo (X leste, Y cima, Z norte) é canhoto em termos físicos;
// sem o espelho, o estádio aparecia invertido. Referência: foto aérea de 2022 tirada do leste mostra as
// piscinas do clube (ao sul, conferido no OSM) à ESQUERDA.
function screenX(camField: [number, number, number], targetField: [number, number, number], pointField: [number, number, number]) {
  const root = createFieldRoot();
  const obj = new THREE.Object3D();
  obj.position.set(...pointField);
  root.add(obj);
  root.updateMatrixWorld(true);
  const cam = new THREE.PerspectiveCamera(60, 1.5, 0.1, 5000);
  cam.position.copy(fieldToWorld(camField));
  cam.lookAt(fieldToWorld(targetField));
  cam.updateMatrixWorld(true);
  return obj.getWorldPosition(new THREE.Vector3()).project(cam).x;
}

describe('orientação do mundo 3D', () => {
  it('vendo do leste para oeste, o sul fica à esquerda e o norte à direita (como na foto aérea)', () => {
    expect(screenX([300, 120, 0], [0, 0, 0], [0, 0, -100])).toBeLessThan(0);
    expect(screenX([300, 120, 0], [0, 0, 0], [0, 0, 100])).toBeGreaterThan(0);
  });
  it('torcedor no lado oeste olhando o campo: gol norte à esquerda', () => {
    expect(screenX([-60, 15, 0], [0, 0, 0], [0, 0, 52])).toBeLessThan(0);
  });
  it('vista de cima com norte para cima: leste à direita (igual à planta 2D)', () => {
    const root = createFieldRoot();
    const east = new THREE.Object3D(); east.position.set(100, 0, 0); root.add(east); root.updateMatrixWorld(true);
    const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 5000);
    cam.position.set(0, 500, 0);
    cam.up.copy(fieldToWorld([0, 0, 1])); // norte para cima na tela
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld(true);
    expect(east.getWorldPosition(new THREE.Vector3()).project(cam).x).toBeGreaterThan(0);
  });
  it('o grupo do campo e as conversões concordam', () => {
    const root = createFieldRoot();
    const o = new THREE.Object3D(); o.position.set(12, 3, -40); root.add(o); root.updateMatrixWorld(true);
    expect(o.getWorldPosition(new THREE.Vector3()).toArray()).toEqual(fieldToWorld([12, 3, -40]).toArray());
    expect(worldToField(fieldToWorld([12, 3, -40]))).toEqual([12, 3, -40]);
  });
  it('controlador: pose aplicada e lida de volta no frame do campo (ida e volta)', () => {
    const el = { addEventListener() {}, removeEventListener() {} } as unknown as HTMLElement;
    const cam = new THREE.PerspectiveCamera(60, 1.5, 0.1, 5000);
    const c = new CameraController(cam, el);
    const pose = { eye: [-50, 14, 20] as [number, number, number], yaw: 1.3, pitch: -0.2, vFovDeg: 60 };
    c.enterSeat(pose, 0);
    c.update(10_000, 0.016); // transição concluída
    cam.updateMatrixWorld(true);
    const back = c.currentPose();
    expect(back.eye[0]).toBeCloseTo(-50, 6);
    expect(back.eye[2]).toBeCloseTo(20, 6);
    expect(back.yaw).toBeCloseTo(1.3, 6);
    expect(back.pitch).toBeCloseTo(-0.2, 6);
  });
});
