import { describe, expect, test } from "bun:test";
import * as THREE from "three";
import { fighters } from "../src/data/fighters.ts";
import { skins } from "../src/data/skins.ts";
import { fuse } from "../src/view/fuse.ts";
import { makeLook } from "../src/view/looks.ts";
import { restPose } from "../src/view/pose.ts";
import { applyPose } from "../src/view/rig.ts";

function shown(root: THREE.Object3D): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  root.traverseVisible((node) => { if (node instanceof THREE.Mesh) meshes.push(node); });
  return meshes;
}
const corners = (meshes: THREE.Mesh[]) => meshes.reduce((sum, { geometry: g }) => sum + (g.index?.count ?? g.attributes.position!.count), 0);
/** Only what is drawn in color, as outlines are pushed out by the graphics card before they are fused and by hand after. */
function size(meshes: THREE.Mesh[]): THREE.Box3 {
  const box = new THREE.Box3();
  for (const m of meshes) if (m.material instanceof THREE.MeshToonMaterial) box.union(new THREE.Box3().setFromObject(new THREE.Mesh(m.geometry.clone().applyMatrix4(m.matrixWorld))));
  return box;
}

describe("fused fighters", () => {
  for (const { id } of fighters) for (const skin of [null, skins[id]]) test(`${id}, ${skin ? "second" : "usual"} flavor: the same shape in far fewer pieces`, () => {
    const [loose, fused] = [makeLook(id, skin), fuse(makeLook(id, skin))];
    const pose = { ...restPose(), lean: 0.3, twist: 0.4 };
    for (const rig of [loose, fused]) {
      applyPose(rig, pose);
      rig.root.updateMatrixWorld(true);
    }
    const [before, after] = [shown(loose.root), shown(fused.root)];
    expect(corners(after)).toBe(corners(before));
    expect(after.length).toBeLessThan(before.length * 0.8);
    const [a, b] = [size(before), size(after)];
    expect(a.min.distanceTo(b.min)).toBeLessThan(1e-4);
    expect(a.max.distanceTo(b.max)).toBeLessThan(1e-4);
    // The face still has its own parts to move.
    expect(fused.face).toBeDefined();
  });
});
