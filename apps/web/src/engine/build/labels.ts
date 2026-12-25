import * as THREE from 'three';
import { fieldToWorld } from '../frame.ts';

export type LabelKind = 'gate' | 'area' | 'road';
export interface MapLabel { readonly text: string; readonly kind: LabelKind; readonly at: readonly [number, number, number] }
export interface ScreenBox { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

const PRIORITY: Record<LabelKind, number> = { gate: 0, area: 1, road: 2 };
/** Distância máxima da câmera (m) por tipo: de longe, nomes de rua só atrapalham. */
const MAX_DISTANCE: Record<LabelKind, number> = { gate: 330, area: 620, road: 420 };
export const MAX_LABELS = 8;

/** Escolhe quais rótulos cabem: percorre na ordem dada e descarta quem encosta em um já aceito. */
export function declutter(boxes: readonly (ScreenBox | null)[], max: number, gap = 10): Set<number> {
  const kept: ScreenBox[] = [];
  const out = new Set<number>();
  for (let i = 0; i < boxes.length && out.size < max; i++) {
    const b = boxes[i];
    if (!b) continue;
    if (kept.some((k) => Math.abs(k.x - b.x) < (k.w + b.w) / 2 + gap && Math.abs(k.y - b.y) < (k.h + b.h) / 2 + gap)) continue;
    kept.push(b);
    out.add(i);
  }
  return out;
}

/** O texto cabe inteiro na tela? Nome cortado na borda não informa nada. */
export const insideScreen = (b: ScreenBox, width: number, height: number, margin = 6) =>
  b.x - b.w / 2 >= margin && b.x + b.w / 2 <= width - margin && b.y - b.h / 2 >= margin && b.y + b.h / 2 <= height - margin;

interface Entry { readonly label: MapLabel; readonly sprite: THREE.Sprite; readonly world: THREE.Vector3; readonly w: number; readonly h: number }

/**
 * Nomes de ruas, praças e portões com tamanho fixo na tela, poucos por vez e nunca por cima do estádio.
 * `blocked` diz se a estrutura tapa o ponto (mesma BVH do cálculo de visão).
 */
export class LabelLayer {
  readonly group = new THREE.Group();
  enabled = true;
  private readonly entries: Entry[];
  private readonly v = new THREE.Vector3();

  constructor(labels: readonly MapLabel[], private readonly blocked: (from: THREE.Vector3, to: THREE.Vector3) => boolean) {
    this.group.name = 'labels';
    this.entries = [...labels].sort((a, b) => PRIORITY[a.kind] - PRIORITY[b.kind]).map((label) => {
      const { sprite, w, h } = makeSprite(label);
      sprite.position.set(...(label.at as [number, number, number]));
      this.group.add(sprite);
      return { label, sprite, world: fieldToWorld(label.at), w, h };
    });
  }

  update(camera: THREE.PerspectiveCamera, width: number, height: number, show: boolean) {
    this.group.visible = this.enabled && show;
    if (!this.group.visible) return;
    camera.updateMatrixWorld();
    const boxes = this.entries.map((e): ScreenBox | null => {
      if (camera.position.distanceTo(e.world) > MAX_DISTANCE[e.label.kind]) return null;
      const p = this.v.copy(e.world).project(camera);
      if (p.z > 1) return null;
      const box = { x: ((p.x + 1) / 2) * width, y: ((1 - p.y) / 2) * height, w: e.w, h: e.h };
      if (!insideScreen(box, width, height)) return null;
      if (this.blocked(camera.position, e.world)) return null;
      return box;
    });
    const keep = declutter(boxes, width < 700 ? 4 : MAX_LABELS);
    // com sizeAttenuation desligado a escala é por unidade de tangente do campo de visão
    const k = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / height;
    this.entries.forEach((e, i) => {
      e.sprite.visible = keep.has(i);
      e.sprite.scale.set(e.w * k, e.h * k, 1);
    });
  }

  dispose() {
    for (const { sprite } of this.entries) {
      sprite.material.map?.dispose();
      sprite.material.dispose();
    }
  }
}

function makeSprite({ text, kind }: MapLabel): { sprite: THREE.Sprite; w: number; h: number } {
  const px = kind === 'road' ? 12 : 13;
  const ratio = 2; // textura em dobro para telas densas
  const font = `600 ${px * ratio}px 'Archivo Variable', system-ui, sans-serif`;
  const c = document.createElement('canvas');
  const x = c.getContext('2d');
  if (x) x.font = font;
  const tw = (x?.measureText(text).width ?? text.length * px * ratio * 0.55) / ratio;
  const pad = kind === 'gate' ? 8 : 4;
  const w = Math.ceil(tw + 2 * pad), h = px + 10;
  c.width = w * ratio;
  c.height = h * ratio;
  if (x) {
    x.scale(ratio, ratio);
    x.font = `600 ${px}px 'Archivo Variable', system-ui, sans-serif`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    if (kind === 'gate') {
      x.fillStyle = '#1f5f96'; // mesma cor da placa do portão
      x.beginPath();
      x.roundRect(0, 0, w, h, 3);
      x.fill();
    } else {
      x.lineJoin = 'round';
      x.lineWidth = 3.5;
      x.strokeStyle = 'rgba(22,24,26,0.78)';
      x.strokeText(text, w / 2, h / 2 + 0.5);
    }
    x.fillStyle = '#ffffff';
    x.fillText(text, w / 2, h / 2 + 0.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true, sizeAttenuation: false, toneMapped: false, fog: false }));
  sprite.name = `label:${text}`;
  sprite.renderOrder = 15;
  sprite.visible = false;
  return { sprite, w, h };
}
