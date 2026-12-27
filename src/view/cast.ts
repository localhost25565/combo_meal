import * as THREE from "three";
import { messOf } from "../data/mess.ts";
import { type Skin, skinFor } from "../data/skins.ts";
import type { Fighter, FighterId, Match, Side } from "../game/types.ts";
import { Actor, type Moment } from "./actor.ts";
import type { Effects } from "./fx.ts";
import { damp } from "./motion.ts";
import type { Rig } from "./rig.ts";
import { discard } from "./toon.ts";

const middle = new THREE.Vector3();

/** How far a fighter's body or head sticks out from where they stand, along `way`. */
function frontOf(rig: Rig, way: THREE.Vector3): number {
  const { root, torso, build } = rig;
  const out = (height: number, radius: number) => torso.localToWorld(middle.set(0, height, 0)).sub(root.position).dot(way) + radius;
  return Math.max(out(build.headY * 0.4, build.back * 0.85), out(build.headY, Math.min(build.back, 0.28)));
}

/** Both fighters in the ring, and what depends on the two of them. */
export class Cast {
  private actors: [Actor | null, Actor | null] = [null, null];
  /** How much further apart they are drawn than they really are, so their bodies do not run into each other. */
  private spread = 0;
  private scene: THREE.Scene;
  private effects: Effects;
  /** Called when a finisher's dish lands on `loser`. */
  private onDish: (match: Match, loser: Fighter) => void;

  constructor(scene: THREE.Scene, effects: Effects, onDish: (match: Match, loser: Fighter) => void) {
    this.scene = scene;
    this.effects = effects;
    this.onDish = onDish;
  }

  on(side: Side): Actor | null {
    return this.actors[side];
  }

  /** Puts a fighter on this side, or nobody. */
  put(side: Side, id: FighterId | null, skin: Skin | null = null): void {
    const old = this.actors[side];
    if (old?.id === id && old.skin === skin) return;
    if (old) discard(old.rig.root);
    const actor = id ? new Actor(id, skin, side) : null;
    if (old && actor?.id === old.id) actor.replace(old);
    if (actor) this.scene.add(actor.rig.root);
    this.actors[side] = actor;
  }

  follow(moment: Moment): void {
    const { match, dt } = moment;
    const [a, b] = match.fighters;
    const [one, two] = this.actors;
    const gap = Math.hypot(b.x - a.x, b.z - a.z);
    const level = [a, b].every((f) => f.state !== "launched" && f.state !== "down" && f.state !== "ko");
    let goal = 0;
    // Someone in the air passes over, and someone on the floor is stepped around.
    if (one && two && gap > 0.05 && level && Math.abs(a.y - b.y) < 0.5) {
      const way = new THREE.Vector3((b.x - a.x) / gap, 0, (b.z - a.z) / gap);
      goal = THREE.MathUtils.clamp(frontOf(one.rig, way) + frontOf(two.rig, way.clone().negate()) - gap, 0, 0.9);
    }
    this.spread += (goal - this.spread) * damp(goal > this.spread ? 30 : 8, dt);
    for (const f of match.fighters) {
      const actor = this.actors[f.side];
      if (!actor) continue;
      actor.follow(f, this.spread, moment);
      this.serve(match, actor, f, dt);
      this.trail(match, actor.rig, f, dt);
    }
  }

  /** The scene that ends a match is about to use them. */
  clear(): void {
    for (const actor of this.actors) actor?.clearServing();
    this.spread = 0;
  }

  /** It is over. */
  recover(): void {
    for (const actor of this.actors) actor?.recover();
  }

  /** Drops the finisher's dish over a beaten fighter. */
  private serve(match: Match, actor: Actor, f: Fighter, dt: number): void {
    if (!f.servedBy || f.state !== "ko") return actor.clearServing();
    if (actor.dropDish(f.servedBy, skinFor(match, f.side === 0 ? 1 : 0), dt)) this.onDish(match, f);
  }

  /** The streak behind a fist or a shoe, and what a finisher leaves behind. */
  private trail(match: Match, rig: Rig, f: Fighter, dt: number): void {
    const finisher = f.move === "finisher";
    const swinging = f.state === "attack" && f.move !== "throw" && !(finisher && f.y > 0.2);
    // While a hit freezes the action there is nothing to follow.
    if (match.hitstop > 0) return;
    this.effects.swooshes.follow(f.side, rig, swinging ? (finisher ? messOf(match, f.side).sauce : "#ffd34d") : null, dt);
    if (!finisher || match.phase !== "fight") return;
    const { kind } = f.spec.finisher;
    if (f.y > 0.2) this.effects.wake({ x: f.x, y: f.y + 0.3, z: f.z }, match, f.side, true, dt);
    else if (kind === "swirl" || (f.t > 14 && f.t < 60 && (kind === "rush" || kind === "roll"))) {
      const a = Math.random() * Math.PI * 2;
      const out = kind === "swirl" ? 0.8 : 0.25;
      this.effects.wake({ x: f.x - f.hx * 0.3 + Math.cos(a) * out, y: 0.4 + Math.random() * 0.8, z: f.z + Math.sin(a) * out }, match, f.side, false, dt);
    }
  }
}
