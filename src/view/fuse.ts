import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Rig } from "./rig.ts";
import { INK, INK_WIDTH, discard, outline } from "./toon.ts";

/** Outlines that have already been pushed out from their shape. */
const ink = new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide });

/** Marks something that changes shape or comes and goes, so that `fuse` leaves it as it is. */
export function live<T extends THREE.Object3D>(node: T): T {
  node.userData.live = true;
  return node;
}

/**
 * Joins the parts of a fighter that always move together into one mesh for each color, which looks the same and draws far
 * faster. Nothing can be repainted afterwards.
 */
export function fuse(rig: Rig): Rig {
  const { root, body, torso, head, arms, legs } = rig;
  const joints = [root, body, torso, head, ...[...arms, ...legs].flatMap(({ top, joint, end }) => [top, joint, end])];
  const moving = new Set<THREE.Object3D>(joints);
  for (const joint of joints) fuseTo(joint, moving);
  return rig;
}

/** One color of what hangs from a joint, with or without a shadow. */
type Part = { material: THREE.Material; shadow: boolean; shapes: THREE.BufferGeometry[] };

function fuseTo(joint: THREE.Object3D, moving: Set<THREE.Object3D>): void {
  const parts = new Map<string, Part>();
  const collect = (node: THREE.Object3D, place: THREE.Matrix4): void => {
    if (!node.visible) return;
    if (node instanceof THREE.Mesh) {
      const material = node.material as THREE.Material;
      const key = `${material.uuid}/${node.castShadow}`;
      let part = parts.get(key);
      if (!part) parts.set(key, (part = { material: material === outline ? ink : material, shadow: node.castShadow, shapes: [] }));
      part.shapes.push(settle(node.geometry, place, material === outline));
    }
    for (const child of node.children) step(child, place);
  };
  const step = (node: THREE.Object3D, place: THREE.Matrix4): void => {
    if (moving.has(node) || node.userData.live) return;
    node.updateMatrix();
    collect(node, place.clone().multiply(node.matrix));
  };
  const still = joint.children.filter((node) => !moving.has(node) && !node.userData.live);
  // The face hangs from something that stands still, and has to keep its place.
  const kept = still.filter(holdsLive);
  for (const node of still) step(node, new THREE.Matrix4());
  for (const node of still) if (!kept.includes(node)) discard(node);
  for (const node of kept) strip(node);
  for (const { material, shadow, shapes } of parts.values()) {
    const merged = new THREE.Mesh(mergeGeometries(shapes), material);
    merged.castShadow = shadow;
    joint.add(merged);
    for (const shape of shapes) shape.dispose();
  }
}

function holdsLive(node: THREE.Object3D): boolean {
  return node.children.some((child) => child.userData.live || holdsLive(child));
}

/** Takes everything off a group but the live parts, and what they hang from. */
function strip(node: THREE.Object3D): void {
  for (const child of [...node.children]) {
    if (child.userData.live) continue;
    if (holdsLive(child)) strip(child);
    else discard(child);
  }
}

/** A copy of a shape as it looks from its joint. */
function settle(shape: THREE.BufferGeometry, place: THREE.Matrix4, inked: boolean): THREE.BufferGeometry {
  const { position, normal } = shape.attributes as Record<string, THREE.BufferAttribute>;
  const copy = new THREE.BufferGeometry();
  copy.setAttribute("position", position!.clone());
  copy.setAttribute("normal", normal!.clone());
  const at = copy.attributes.position as THREE.BufferAttribute;
  if (inked) for (let i = 0; i < at.count; i++) {
    at.setXYZ(i, at.getX(i) + normal!.getX(i) * INK_WIDTH, at.getY(i) + normal!.getY(i) * INK_WIDTH, at.getZ(i) + normal!.getZ(i) * INK_WIDTH);
  }
  const corners = shape.index ? Array.from(shape.index.array) : Array.from({ length: at.count }, (_, i) => i);
  copy.applyMatrix4(place);
  // Mirrored shapes come out inside out.
  if (place.determinant() < 0) for (let i = 0; i < corners.length; i += 3) [corners[i], corners[i + 1]] = [corners[i + 1]!, corners[i]!];
  copy.setIndex(corners);
  return copy;
}
