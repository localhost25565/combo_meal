import * as THREE from "three";
import { type Skin, skinFor } from "../data/skins.ts";
import type { Fighter, FighterId, GameEvent, Match, Side } from "../game/types.ts";
import { Effects, dizzyStars } from "./fx.ts";
import { makeExpression, moodFor, moods } from "./face.ts";
import { type Cue, entranceFor } from "./intros.ts";
import { makeLook } from "./looks.ts";
import { type Pose, blend, poseFor, restPose, rollFor, spinFor } from "./pose.ts";
import { type Rig, applyPose } from "./rig.ts";
import { type Serving, makeServing } from "./servings.ts";
import { DONUT } from "./looks.ts";
import { type Stage, makeStage } from "./stage.ts";
import { discard } from "./toon.ts";

type Actor = { id: FighterId; skin: Skin | null; rig: Rig; pose: Pose; stars: THREE.Group; shake: number; serving: Serving | null; servingAge: number };

const crumbColors: Record<FighterId, string[]> = {
  stack: ["#e0a04c", "#7ccf4a", "#ffc93c", "#6d3a24"],
  crinkle: ["#ffd15c", "#f7b733", "#ffffff", "#e0394a"],
  frank: ["#d0503a", "#ffce2e", "#8f2a1e"],
  pao: ["#fff4e2", "#f0567c", "#e6cfa9"],
  dina: ["#d98a35", "#f0b45a", "#b86a24"],
  kwek: ["#f58220", "#ffab45", "#ffffff", "#ffd23f"],
  cone: ["#ff9dbd", "#fff3da", "#d9974a", "#6d3a24"],
  pizza: ["#ffcf4a", "#d9412b", "#d9974a", "#3f9a4a"],
  boba: ["#3a2130", "#d9a877", "#fff3da"],
  donut: ["#d08a3c", "#fff0d2", "#b8732c"],
};

/** The crumbs that fly off this side's fighter. */
function crumbsOf(match: Match, side: Side): string[] {
  const paint = skinFor(match, side)?.paint;
  return crumbColors[match.fighters[side].spec.id].map((color) => paint?.[color] ?? color);
}

/** How much of the scene the lens takes in from top to bottom, in degrees. */
const LENS = 36;

/** Very wide windows, `shape` times wider than they are tall, have room at the sides. The camera need not back away as far there. */
const backing = (gap: number, shape: number) => gap * Math.min(1, 2 / shape);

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

const middle = new THREE.Vector3();

/** How far a fighter's body or head sticks out from where they stand, along `way`. */
function frontOf(rig: Rig, way: THREE.Vector3): number {
  const { root, torso, build } = rig;
  const out = (height: number, radius: number) => torso.localToWorld(middle.set(0, height, 0)).sub(root.position).dot(way) + radius;
  return Math.max(out(build.headY * 0.4, build.back * 0.85), out(build.headY, Math.min(build.back, 0.28)));
}

const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

export class View {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private covered = 0;
  /** How many times more the lens takes in than usual. */
  private wide = 1;
  private camera = new THREE.PerspectiveCamera(LENS, 1, 0.1, 80);
  private stage: Stage;
  private effects: Effects;
  private actors: [Actor | null, Actor | null] = [null, null];
  private eye = new THREE.Vector3(0, 1.6, 7);
  private target = new THREE.Vector3(0, 1, 0);
  private quake = 0;
  /** How much further apart the fighters are drawn than they really are, so their bodies do not run into each other. */
  private spread = 0;
  /** The camera is on a replay, so it cuts to and from there instead of flying. */
  private filming = false;
  private zoom = 0;
  /** Which fighter this screen belongs to. They always stand on the left. */
  private viewer: Side = 0;
  private spotlight: { side: Side; left: number } | null = null;
  private calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, matchMedia("(pointer: coarse)").matches ? 1.5 : 2));
    this.renderer.shadowMap.enabled = true;
    this.stage = makeStage(this.scene);
    this.effects = new Effects(this.scene);
    const fit = () => {
      this.renderer.setSize(innerWidth, innerHeight, false);
      this.camera.aspect = innerWidth / innerHeight;
      this.frame();
    };
    addEventListener("resize", fit);
    fit();
  }

  setViewer(side: Side): void {
    if (side === this.viewer) return;
    this.viewer = side;
    this.stage.face(side);
    // Start from the other side of the ring rather than flying through the fighters to get there.
    this.eye.set(-this.eye.x, this.eye.y, -this.eye.z);
  }

  setFighter(side: Side, id: FighterId | null, skin: Skin | null = null): void {
    const old = this.actors[side];
    if (old?.id === id && old.skin === skin) return;
    if (old) {
      discard(old.rig.root);
      this.actors[side] = null;
    }
    if (!id) return;
    const rig = makeLook(id, skin, side);
    const stars = dizzyStars();
    rig.root.add(stars);
    this.scene.add(rig.root);
    const same = old?.id === id ? old : null;
    if (same) {
      // Only the flavor changed, so carry on from the same spot.
      rig.root.position.copy(same.rig.root.position);
      rig.root.rotation.copy(same.rig.root.rotation);
    }
    this.actors[side] = { id, skin, rig, pose: same?.pose ?? restPose(), stars, shake: 0, serving: null, servingAge: 0 };
  }

  /** The chosen fighter alone on the plate. */
  drawMenu(time: number, dt: number, cheering: boolean): void {
    const actor = this.actors[0];
    if (actor) {
      const { root } = actor.rig;
      root.position.set(0, 0, 0);
      root.rotation.y = Math.sin(time * 0.6) * 0.3;
      const stand = { state: cheering ? "win" : "idle", side: 0, t: 0, move: null } as unknown as Fighter;
      const { pose, speed } = poseFor(stand, time);
      blend(actor.pose, pose, damp(speed, dt));
      applyPose(actor.rig, actor.pose);
      if (actor.rig.face) makeExpression(actor.rig.face, moodFor(stand, time), damp(FACE_SPEED, dt));
      actor.rig.body.position.x = 0;
      actor.stars.visible = false;
      this.clearServing(actor);
    }
    this.widen(1);
    const tall = this.camera.aspect < 0.9;
    this.eye.lerp(new THREE.Vector3(0, 1.7, tall ? 8.6 : 6.6), damp(4, dt));
    this.target.lerp(new THREE.Vector3(0, tall ? 0.35 : 0.6, 0), damp(4, dt));
    this.zoom = 0;
    this.spotlight = null;
    this.render(null, time, dt);
  }

  /** Keeps the fight in the middle of what a panel on the right leaves free. `width` is in pixels. */
  setCovered(width: number): void {
    if (width === this.covered) return;
    this.covered = width;
    this.frame();
  }

  /** Takes in more from the same spot. Backing away instead would put the camera behind the lights and condiments. */
  private widen(by: number): void {
    if (by === this.wide) return;
    this.wide = by;
    this.frame();
  }

  private frame(): void {
    this.camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(LENS / 2)) * this.wide));
    // This also updates the projection.
    this.camera.setViewOffset(innerWidth, innerHeight, this.covered / 2, 0, innerWidth, innerHeight);
  }

  drawMatch(match: Match, time: number, dt: number): void {
    this.drawFighters(match, time, dt);

    const [a, b] = match.fighters;
    const side = this.lens();
    const gap = Math.hypot(b.x - a.x, b.z - a.z);
    const shape = this.camera.aspect * (1 - this.covered / innerWidth);
    this.widen(Math.max(1, 1.5 / shape));
    const closing = match.phase === "roundEnd" || match.phase === "matchEnd";
    this.zoom += ((closing ? 1 : 0) - this.zoom) * damp(3, dt);
    const distance = 4.5 + backing(gap, shape) * 0.78 - this.zoom * 0.9;
    const lift = Math.max(a.y, b.y) * 0.25;

    let cx = (a.x + b.x) / 2;
    let cz = (a.z + b.z) / 2;
    if (match.phase === "matchEnd" && match.winner !== null) {
      const w = match.fighters[match.winner];
      // Frame the winner left of centre, leaving room for the receipt.
      cx = w.x + side.z * 0.75;
      cz = w.z - side.x * 0.75;
    }
    let close = distance;
    if (this.spotlight && (this.spotlight.left -= dt) > 0) {
      const star = match.fighters[this.spotlight.side];
      cx += (star.x - cx) * 0.8;
      cz += (star.z - cz) * 0.8;
      close = distance * 0.62;
    }
    this.eye.lerp(new THREE.Vector3(cx + side.x * close, 1.55 + lift - this.zoom * 0.35, cz + side.z * close), this.filming ? 1 : damp(this.spotlight && this.spotlight.left > 0 ? 12 : 6, dt));
    this.target.lerp(new THREE.Vector3(cx, 1.12 + lift, cz), this.filming ? 1 : damp(9, dt));
    this.filming = false;
    this.render(match, time, dt);
  }

  /**
   * The K.O. again, from low down and over the winner's shoulder. `dt` is slowed with the action, `real` is not.
   * `progress` goes from 0 to 1 and swings the camera round.
   */
  drawReplay(match: Match, time: number, dt: number, real: number, progress: number): void {
    this.drawFighters(match, time, dt);
    const [a, b] = match.fighters;
    const side = this.lens();
    const winner = a.hp > 0 ? a : b;
    const loser = winner === a ? b : a;
    const behind = winner.x < loser.x ? -1 : 1;
    const angle = this.calm ? 0.45 : 0.2 + progress * 0.55;
    this.widen(Math.max(1, 1.5 / this.camera.aspect));
    const distance = 3.7 + backing(Math.abs(b.x - a.x), this.camera.aspect) * 0.6;
    const cx = (a.x + b.x) / 2;
    const lift = Math.max(a.y, b.y) * 0.35;
    const eye = new THREE.Vector3(cx + behind * Math.sin(angle) * distance, 0.95 + lift * 0.5, side.z * Math.cos(angle) * distance);
    const target = new THREE.Vector3(cx, 1.1 + lift, 0);
    // A cut, not a flight, from wherever the camera was.
    this.eye.lerp(eye, this.filming ? damp(8, real) : 1);
    this.target.lerp(target, this.filming ? damp(8, real) : 1);
    this.filming = true;
    this.spotlight = null;
    this.zoom = 1;
    this.render(match, time, dt);
  }

  /** Toward the camera. Player two films from behind the ring, which puts them on the left. */
  private lens(): { x: number; z: number } {
    return { x: 0, z: this.viewer === 0 ? 1 : -1 };
  }

  private drawFighters(match: Match, time: number, dt: number): void {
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
    for (const f of match.fighters) this.drawFighter(match, f, time, dt);
  }

  private drawFighter(match: Match, f: Fighter, time: number, dt: number): void {
    const actor = this.actors[f.side];
    if (!actor) return;
    const { root } = actor.rig;
    const follow = damp(38, dt);
    const rival = match.fighters[f.side === 0 ? 1 : 0];
    const gap = Math.hypot(rival.x - f.x, rival.z - f.z) || 1;
    const x = f.x - ((rival.x - f.x) / gap) * this.spread * 0.5;
    const z = f.z - ((rival.z - f.z) / gap) * this.spread * 0.5;
    // A new round teleports fighters back to their marks; do not slide them there.
    const entrance = entranceFor(match, f, this.calm);
    const jump = entrance?.t === 0 || Math.hypot(root.position.x - x, root.position.z - z) > 1.4;
    root.position.x += (x - root.position.x) * (jump ? 1 : follow);
    root.position.z += (z - root.position.z) * (jump ? 1 : follow);
    root.position.y += (f.y - root.position.y) * (jump ? 1 : follow);
    if (entrance) {
      root.position.x = x - f.hx * entrance.back;
      root.position.y = f.y + entrance.up;
    }

    const lens = this.lens();
    const camera = Math.atan2(lens.x, lens.z);
    let facing = Math.atan2(f.hx, f.hz);
    if (f.state === "win") facing = camera;
    // A rolling donut goes where it faces.
    else if (!entrance || entrance.wheel === null) {
      const aside = Math.atan2(Math.sin(camera - facing), Math.cos(camera - facing));
      facing += THREE.MathUtils.clamp(aside, -1, 1) * openness(f, aside);
    }
    let turn = facing - root.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    root.rotation.y += turn * damp(24, dt);

    const goal = entrance ?? poseFor(f, time);
    if (match.hitstop === 0 || f.t < 2) blend(actor.pose, goal.pose, entrance?.t === 0 ? 1 : damp(goal.speed, dt));
    applyPose(actor.rig, actor.pose);
    // Faces keep moving while a hit freezes the action, so the reaction shows.
    if (actor.rig.face) makeExpression(actor.rig.face, entrance ? moods[entrance.mood] : moodFor(f, time, rival), damp(FACE_SPEED, dt));

    const { body } = actor.rig;
    const roll = entrance ? entrance.wheel : rollFor(f);
    if (roll === null) body.rotation.y = entrance ? entrance.spin : spinFor(f);
    else {
      // Turn the face to the camera, then roll like a wheel around the middle of the ring.
      const side = f.side === this.viewer ? -1 : 1;
      body.rotation.set(0, (side * Math.PI) / 2, side * roll);
      body.position.y = DONUT.radius - DONUT.middle * Math.cos(roll);
      body.position.z = -DONUT.middle * Math.sin(roll);
    }
    this.drawServing(match, actor, f, dt);

    actor.shake = match.hitstop > 0 && (f.state === "hitstun" || f.state === "launched") ? 0.05 : 0;
    if (actor.shake) actor.rig.body.position.x = (Math.random() - 0.5) * actor.shake * 2;
    else actor.rig.body.position.x = 0;

    actor.stars.visible = f.state === "dizzy";
    actor.stars.position.y = actor.rig.build.hip + actor.rig.build.headY + 0.5;
    actor.stars.rotation.y = time * 6;
  }

  private clearServing(actor: Actor): void {
    if (actor.serving) discard(actor.serving.group);
    actor.serving = null;
  }

  /** Drops the finisher's dish over a beaten fighter. */
  private drawServing(match: Match, actor: Actor, f: Fighter, dt: number): void {
    if (!f.servedBy || f.state !== "ko") return this.clearServing(actor);
    const server: Side = f.side === 0 ? 1 : 0;
    if (!actor.serving) {
      actor.serving = makeServing(f.servedBy, skinFor(match, server));
      actor.servingAge = 0;
      actor.rig.root.add(actor.serving.group);
    }
    const before = actor.servingAge;
    actor.servingAge += dt;
    const { group } = actor.serving;
    const t = Math.min(1, Math.max(0, (actor.servingAge - 0.12) / 0.22));
    group.visible = t > 0;
    group.position.y = (1 - t * t) * 3.2;
    const settle = Math.max(0, 1 - (actor.servingAge - 0.34) * 4);
    group.scale.y = t < 1 ? 1 : 1 - Math.sin(settle * Math.PI) * 0.16;
    if (before < 0.34 && actor.servingAge >= 0.34) {
      this.quake = 0.9;
      this.effects.crumble({ x: f.x, y: 0.2, z: f.z }, crumbsOf(match, server), 34, 4);
    }
  }

  private render(match: Match | null, time: number, dt: number): void {
    this.stage.update(time);
    this.quake = Math.max(0, this.quake - dt * 2.4);
    const q = this.calm ? 0 : this.quake * this.quake * 0.22;
    this.camera.position.set(
      this.eye.x + (Math.random() - 0.5) * q,
      this.eye.y + (Math.random() - 0.5) * q,
      this.eye.z + (Math.random() - 0.5) * q,
    );
    this.camera.lookAt(this.target);
    this.effects.update(match, dt, this.camera);
    this.renderer.render(this.scene, this.camera);
  }

  /** Crumbs shaken loose during an entrance. */
  puff(match: Match, side: Side, { puff, height = 0.1 }: Cue): void {
    if (document.hidden || !puff) return;
    const f = match.fighters[side];
    this.effects.crumble({ x: f.x, y: height, z: f.z }, crumbsOf(match, side), puff, 2.6);
  }

  react(match: Match, e: GameEvent): void {
    // A hidden tab never draws, so effects would only pile up until it is opened again.
    if (document.hidden) return;
    switch (e.type) {
      case "hit": {
        const colors = crumbsOf(match, e.side);
        this.effects.crumble(e, colors, e.heavy ? 22 : 9, e.heavy ? 4.2 : 2.6);
        this.effects.flash(e, "#ffffff", e.heavy ? 0.85 : 0.5);
        this.effects.flash(e, e.heavy ? "#ffb238" : "#ffe58a", e.heavy ? 0.62 : 0.34, 0.2);
        this.quake = Math.max(this.quake, e.heavy ? 0.85 : 0.4);
        break;
      }
      case "block":
        this.effects.flash(e, "#8fe3ff", 0.42);
        break;
      case "parry":
        this.effects.flash(e, "#ffffff", 1.1, 0.28);
        this.effects.flash(e, "#d4ec4a", 0.8, 0.34);
        this.quake = Math.max(this.quake, 0.5);
        break;
      case "throwBreak":
        this.effects.flash(e, "#ffb238", 0.9, 0.25);
        this.quake = Math.max(this.quake, 0.5);
        break;
      case "slam":
        this.quake = 1.2;
        this.effects.crumble({ x: e.x, y: 0.1, z: e.z }, ["#fff3e2", "#ff8fb0", "#ffffff"], 30, 4);
        break;
      case "dash": {
        // Dust kicked up from under the shoes, on the side they push off from.
        const f = match.fighters[e.side];
        const behind = e.back ? 0.3 : -0.3;
        this.effects.crumble({ x: f.x + f.hx * behind, y: 0.08, z: f.z + 0.1 }, ["#fff3e2", "#ffd9e4", "#ffffff"], 9, 1.7);
        break;
      }
      case "land":
        this.quake = Math.max(this.quake, 0.5);
        this.effects.crumble({ x: e.x, y: 0.1, z: e.z }, ["#ffd9e4", "#ffffff"], 10, 2);
        break;
      case "finisher": {
        this.spotlight = { side: e.side, left: 0.42 };
        const f = match.fighters[e.side];
        this.effects.flash({ x: f.x, y: 1.1, z: f.z }, f.spec.color, 1.5, 0.35);
        break;
      }
      case "guardbreak": {
        const f = match.fighters[e.side];
        this.effects.flash({ x: f.x, y: 1.2, z: f.z }, "#8fe3ff", 1.3, 0.3);
        this.quake = 0.9;
        break;
      }
      case "ko":
        this.quake = 1.3;
        break;
    }
  }
}
