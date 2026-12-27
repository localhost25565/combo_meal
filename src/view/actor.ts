import * as THREE from "three";
import type { Skin } from "../data/skins.ts";
import { MAX_METER } from "../game/sim.ts";
import type { Fighter, FighterId, Match, Side } from "../game/types.ts";
import type { Camera } from "./camera.ts";
import { makeExpression, moodFor, moods } from "./face.ts";
import { fuse } from "./fuse.ts";
import { dizzyStars } from "./fx.ts";
import { entranceFor } from "./intros.ts";
import { DONUT, makeLook } from "./looks.ts";
import { damp } from "./motion.ts";
import { type Pose, blend, poseFor, restPose, rollFor, spinFor } from "./pose.ts";
import { type Rig, applyPose } from "./rig.ts";
import { type Serving, makeServing } from "./servings.ts";
import { discard, mesh, toon } from "./toon.ts";
import type { Act } from "./trips.ts";

/** How fast expressions change. */
const FACE_SPEED = 26;

/**
 * How far a fighter turns from their rival toward the camera, in radians, so their face can be seen. Only for show:
 * the fight itself still has them face each other. Attacks turn less, so they are seen to land. `aside` is the way
 * to the camera. Everyone leads with the same shoulder, which already opens one side up and closes the other off.
 */
function openness(f: Fighter, aside: number): number {
  if (f.state !== "attack") return aside < 0 ? 0.5 : 0.95;
  return f.move === "finisher" ? 0 : 0.35;
}

/** What a fighter has to know about the picture they are in. `cut` puts them straight on their marks. */
export type Moment = { match: Match; time: number; dt: number; camera: Camera; calm: boolean; cut: boolean };

/** One fighter as they are seen: their body, how it moves, and what they wear or are served in. */
export class Actor {
  readonly id: FighterId;
  readonly skin: Skin | null;
  readonly rig: Rig;
  private pose: Pose = restPose();
  private stars = dizzyStars();
  /** A ring of light around anyone whose finisher is ready. */
  private glow = mesh(new THREE.TorusGeometry(0.62, 0.05, 6, 40), toon("#ffb238", { opacity: 0.85, glow: 0.5 }), [0, 0.05, 0], { inked: false, shadow: false });
  /** How much a blow has squashed them, which wears off. */
  private squash = 0;
  private serving: Serving | null = null;
  private servingAge = 0;

  constructor(id: FighterId, skin: Skin | null, side: Side) {
    this.id = id;
    this.skin = skin;
    this.rig = fuse(makeLook(id, skin, side));
    this.glow.rotation.x = Math.PI / 2;
    this.glow.visible = false;
    this.rig.root.add(this.stars, this.glow);
  }

  /** Carries on from where another one was, who only wore another flavor. */
  replace(other: Actor): void {
    this.rig.root.position.copy(other.rig.root.position);
    this.rig.root.rotation.copy(other.rig.root.rotation);
    this.pose = other.pose;
  }

  /** Gives way under a blow, as food does. */
  squeeze(heavy: boolean): void {
    this.squash = heavy ? 0.24 : 0.13;
  }

  /** Alone on the plate, to be looked at. */
  stand(time: number, dt: number, cheering: boolean): void {
    const { root, face, body } = this.rig;
    root.position.set(0, 0, 0);
    root.rotation.y = Math.sin(time * 0.6) * 0.3;
    const stand = { state: cheering ? "win" : "idle", side: 0, t: 0, move: null } as unknown as Fighter;
    const { pose, speed } = poseFor(stand, time);
    blend(this.pose, pose, damp(speed, dt));
    applyPose(this.rig, this.pose);
    if (face) makeExpression(face, moodFor(stand, time), damp(FACE_SPEED, dt));
    body.position.x = 0;
    this.stars.visible = this.glow.visible = false;
    this.clearServing();
  }

  /** Moves to where the fight has them. `spread` is how much further apart the two are drawn than they really are. */
  follow(f: Fighter, spread: number, scene: Moment): void {
    const { match, time, dt, camera, calm, cut } = scene;
    const { root } = this.rig;
    const follow = damp(38, dt);
    const rival = match.fighters[f.side === 0 ? 1 : 0];
    const gap = Math.hypot(rival.x - f.x, rival.z - f.z) || 1;
    const x = f.x - ((rival.x - f.x) / gap) * spread * 0.5;
    const z = f.z - ((rival.z - f.z) / gap) * spread * 0.5;
    // A new round teleports fighters back to their marks; do not slide them there.
    const entrance = entranceFor(match, f, calm);
    const jump = cut || entrance?.t === 0 || Math.hypot(root.position.x - x, root.position.z - z) > 1.4;
    root.position.x += (x - root.position.x) * (jump ? 1 : follow);
    root.position.z += (z - root.position.z) * (jump ? 1 : follow);
    root.position.y += (f.y - root.position.y) * (jump ? 1 : follow);
    if (entrance) {
      root.position.x = x - f.hx * entrance.back;
      root.position.y = f.y + entrance.up;
    }

    const outward = camera.front === 1 ? 0 : Math.PI;
    let facing = Math.atan2(f.hx, f.hz);
    if (f.state === "win") facing = outward;
    // A rolling donut goes where it faces.
    else if (!entrance || entrance.wheel === null) {
      const aside = Math.atan2(Math.sin(outward - facing), Math.cos(outward - facing));
      facing += THREE.MathUtils.clamp(aside, -1, 1) * openness(f, aside);
    }
    let turn = facing - root.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    root.rotation.y += turn * (cut ? 1 : damp(24, dt));

    const goal = entrance ?? poseFor(f, time);
    if (match.hitstop === 0 || f.t < 2) blend(this.pose, goal.pose, cut || entrance?.t === 0 ? 1 : damp(goal.speed, dt));
    // Whoever is hit gives like food, and springs back.
    this.squash *= Math.exp(-14 * dt);
    applyPose(this.rig, this.squash > 0.005 ? { ...this.pose, squash: this.pose.squash + this.squash } : this.pose);
    // Faces keep moving while a hit freezes the action, so the reaction shows.
    if (this.rig.face) makeExpression(this.rig.face, entrance ? moods[entrance.mood] : moodFor(f, time, rival), damp(FACE_SPEED, dt));

    const { body } = this.rig;
    const roll = entrance ? entrance.wheel : rollFor(f);
    if (roll === null) body.rotation.y = entrance ? entrance.spin : spinFor(f);
    else {
      // Turn the face to the camera, then roll like a wheel around the middle of the ring.
      const side = f.side === camera.viewer ? -1 : 1;
      body.rotation.set(0, (side * Math.PI) / 2, side * roll);
      body.position.y = DONUT.radius - DONUT.middle * Math.cos(roll);
      body.position.z = -DONUT.middle * Math.sin(roll);
    }

    const shaken = match.hitstop > 0 && (f.state === "hitstun" || f.state === "launched");
    body.position.x = shaken ? (Math.random() - 0.5) * 0.1 : 0;

    this.glow.visible = f.meter >= MAX_METER && match.phase === "fight" && f.y < 0.1;
    this.glow.scale.setScalar(calm ? 1 : 1 + Math.sin(time * 5) * 0.06);
    this.stars.visible = f.state === "dizzy";
    this.liftStars();
    this.stars.rotation.y = time * 6;
  }

  /** Plays a part in the scene that ends a match. Time in the story moves by `moved`, and by `dt` out here. */
  perform(act: Act, at: THREE.Vector3, facing: number, moved: number, dt: number, cut: boolean): void {
    const { rig } = this;
    rig.root.position.copy(at);
    rig.root.rotation.y = facing;
    rig.root.scale.set(...act.stretch);
    blend(this.pose, act.pose, cut ? 1 : damp(act.speed, moved));
    applyPose(rig, this.pose);
    rig.body.rotation.x += act.tumble;
    rig.body.rotation.y = act.spin;
    if (rig.face) makeExpression(rig.face, moods[act.mood], cut ? 1 : damp(FACE_SPEED, dt));
    this.glow.visible = false;
    this.stars.visible = act.mood === "dizzy";
    this.liftStars();
    this.stars.rotation.y += moved * 6;
  }

  /** Back to an ordinary size after that scene. */
  recover(): void {
    this.rig.root.scale.setScalar(1);
    if (this.serving) this.serving.group.scale.y = 1;
  }

  private liftStars(): void {
    this.stars.position.y = this.rig.build.hip + this.rig.build.headY + 0.5;
  }

  /** Holds the dish of `server` over them, `height` up and squashed by `squashed`. */
  holdDish(server: FighterId, skin: Skin | null, height: number, squashed: number): void {
    // Already landed, as far as the results screen is concerned.
    if (!this.serving) this.serve(server, skin, 1);
    const { group } = this.serving!;
    group.visible = true;
    group.position.y = height;
    group.scale.y = 1 - squashed;
  }

  /** Drops the dish of `server` on them. Returns true as it lands. */
  dropDish(server: FighterId, skin: Skin | null, dt: number): boolean {
    if (!this.serving) this.serve(server, skin, 0);
    const before = this.servingAge;
    const age = (this.servingAge += dt);
    const { group } = this.serving!;
    const t = Math.min(1, Math.max(0, (age - 0.12) / 0.22));
    group.visible = t > 0;
    group.position.y = (1 - t * t) * 3.2;
    const settle = Math.max(0, 1 - (age - 0.34) * 4);
    group.scale.y = t < 1 ? 1 : 1 - Math.sin(settle * Math.PI) * 0.16;
    return before < 0.34 && age >= 0.34;
  }

  private serve(server: FighterId, skin: Skin | null, age: number): void {
    this.serving = makeServing(server, skin);
    this.servingAge = age;
    this.rig.root.add(this.serving.group);
  }

  clearServing(): void {
    if (this.serving) discard(this.serving.group);
    this.serving = null;
  }
}
