import * as THREE from "three";
import { fighters } from "../data/fighters.ts";
import { skins } from "../data/skins.ts";
import type { FighterId, Side } from "../game/types.ts";
import { makeLook } from "./looks.ts";
import { restPose } from "./pose.ts";
import { applyPose } from "./rig.ts";
import { discard } from "./toon.ts";

/** Milliseconds between photographs that nobody is waiting for. */
const REST = 200;
/** Milliseconds before trying again after one has failed. */
const RETRY = 1000;
/** Pixels along each side. */
const SIZE = 220;

type Shot = { id: FighterId; second: boolean; side: Side };

const keyOf = ({ id, second, side }: Shot): string => `${id} ${second ? "second" : "usual"} ${side}`;

/**
 * Photographs of each fighter in both flavors and glove colors, so menu pictures always match the 3D models. Each is taken
 * once: first whatever a menu is asking for, then the rest while there is nothing better to do.
 */
export class Portraits {
  private renderer: THREE.WebGLRenderer;
  private taken = new Map<string, string>();
  /** What still has to be photographed, by key. */
  private left = new Map<string, Shot>();
  /** Pictures on the page that are waiting for theirs. */
  private waiting = new Map<HTMLImageElement, Shot>();
  private scene = new THREE.Scene();
  /** Whether one is being developed, and when the last one was taken. */
  private busy = false;
  private takenAt = 0;
  private camera = new THREE.PerspectiveCamera(26, 1, 0.1, 20);

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    const sun = new THREE.DirectionalLight("#fff0d0", 2.6);
    sun.position.set(2, 4, 5);
    this.scene.add(new THREE.HemisphereLight("#ffffff", "#7d62c4", 2.2), sun);
    for (const side of [0, 1] as const) for (const second of [false, true]) for (const { id } of fighters) {
      const shot = { id, second, side };
      this.left.set(keyOf(shot), shot);
    }
  }

  /** Shows a fighter in a picture that is already on the page. */
  show(picture: HTMLImageElement, id: FighterId, second: boolean, side: Side): void {
    const shot = { id, second, side };
    const url = this.taken.get(keyOf(shot));
    if (url) {
      this.waiting.delete(picture);
      picture.src = url;
    } else {
      picture.removeAttribute("src");
      this.waiting.set(picture, shot);
    }
  }

  image(id: FighterId, second = false, side: Side = 0): HTMLImageElement {
    const picture = document.createElement("img");
    picture.alt = "";
    this.show(picture, id, second, side);
    return picture;
  }

  /** Call every frame, after drawing. Takes one photograph at most. `idle` says that nobody will mind a slow frame. */
  work(idle: boolean): void {
    if (this.left.size === 0 || this.busy) return;
    for (const picture of this.waiting.keys()) if (!picture.isConnected) this.waiting.delete(picture);
    const [wanted] = this.waiting.values();
    const [next] = this.left.values();
    const now = performance.now();
    const shot = wanted ?? (idle && now - this.takenAt > REST ? next : undefined);
    if (!shot || now < this.takenAt) return;
    this.takenAt = now;
    this.busy = true;
    void this.take(shot).then((url) => this.hang(shot, url), () => {
      // Phones can take the graphics card away for a while.
      this.takenAt = performance.now() + RETRY;
    }).finally(() => { this.busy = false; });
  }

  /** Puts a photograph up everywhere it is wanted. */
  private hang(shot: Shot, url: string): void {
    const key = keyOf(shot);
    this.taken.set(key, url);
    this.left.delete(key);
    for (const [picture, wanted] of this.waiting) if (keyOf(wanted) === key) {
      picture.src = url;
      this.waiting.delete(picture);
    }
  }

  private async take({ id, second, side }: Shot): Promise<string> {
    const { renderer, scene, camera } = this;
    const rig = makeLook(id, second ? skins[id] : null, side);
    applyPose(rig, restPose());
    rig.root.rotation.y = 0.3;
    scene.add(rig.root);
    const y = rig.build.hip + rig.build.headY * 0.78;
    camera.position.set(0, y + 0.15, 3.5);
    camera.lookAt(0, y, 0);

    const film = new THREE.WebGLRenderTarget(SIZE, SIZE, { samples: 4, colorSpace: THREE.SRGBColorSpace });
    const alpha = renderer.getClearAlpha();
    renderer.setClearAlpha(0);
    renderer.setRenderTarget(film);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.setClearAlpha(alpha);
    discard(rig.root);
    // Waiting for the graphics card here would hold up the game.
    try {
      return develop(await renderer.readRenderTargetPixelsAsync(film, 0, 0, SIZE, SIZE, new Uint8Array(SIZE * SIZE * 4)) as Uint8Array);
    } finally {
      film.dispose();
    }
  }
}

/** What a color would have been, had its pixel not been mixed with nothing. The graphics card mixes light, not the numbers for it. */
const unmix = (value: number, alpha: number): number => Math.min(255, value * (255 / alpha) ** (1 / 2.2));

/** Turns pixels from the graphics card, which start at the bottom, into a picture. */
function develop(pixels: Uint8Array): string {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const g = canvas.getContext("2d")!;
  const image = g.createImageData(SIZE, SIZE);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const from = ((SIZE - 1 - y) * SIZE + x) * 4;
    const to = (y * SIZE + x) * 4;
    const alpha = pixels[from + 3]!;
    if (alpha === 0) continue;
    for (let c = 0; c < 3; c++) image.data[to + c] = unmix(pixels[from + c]!, alpha);
    image.data[to + 3] = alpha;
  }
  g.putImageData(image, 0, 0);
  return canvas.toDataURL("image/png");
}
