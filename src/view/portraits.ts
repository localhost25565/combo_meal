import * as THREE from "three";
import { fighters } from "../data/fighters.ts";
import type { FighterId } from "../game/types.ts";
import { makeLook } from "./looks.ts";
import { restPose } from "./pose.ts";
import { applyPose } from "./rig.ts";

/** Photographs each fighter once at startup, so menu pictures always match the 3D models. */
export function portraits(): Record<FighterId, string> {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setSize(220, 220, false);
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 20);
  const shots = {} as Record<FighterId, string>;
  for (const { id } of fighters) {
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight("#ffffff", "#7d62c4", 2.2));
    const sun = new THREE.DirectionalLight("#fff0d0", 2.6);
    sun.position.set(2, 4, 5);
    scene.add(sun);
    const rig = makeLook(id);
    applyPose(rig, restPose());
    rig.root.rotation.y = 0.3;
    scene.add(rig.root);
    const y = rig.build.hip + rig.build.headY * 0.78;
    camera.position.set(0, y + 0.15, 3.5);
    camera.lookAt(0, y, 0);
    renderer.render(scene, camera);
    shots[id] = renderer.domElement.toDataURL("image/png");
  }
  renderer.dispose();
  renderer.forceContextLoss();
  return shots;
}
