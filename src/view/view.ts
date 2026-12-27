import * as THREE from "three";
import { messOf } from "../data/mess.ts";
import { isCalm } from "../app/settings.ts";
import { type Skin, skinFor } from "../data/skins.ts";
import { MAX_METER } from "../game/sim.ts";
import type { Fighter, FighterId, GameEvent, Match, Side } from "../game/types.ts";
import { Effects, dizzyStars } from "./fx.ts";
import type { Beat, Fatality, Ink } from "./fatality.ts";
import { type Props, makeProps } from "./props.ts";
import { type Act, type Cue as TripCue, SPOT } from "./trips.ts";
import { makeExpression, moodFor, moods } from "./face.ts";
import { type Cue, entranceFor } from "./intros.ts";
import { makeLook } from "./looks.ts";
import { type Pose, blend, poseFor, restPose, rollFor, spinFor } from "./pose.ts";
import { fuse } from "./fuse.ts";
import { type Rig, applyPose } from "./rig.ts";
import { type Serving, makeServing } from "./servings.ts";
import { DONUT } from "./looks.ts";
import { Sharpness } from "./sharpness.ts";
import { type Stage, makeStage } from "./stage.ts";
import { INK, discard, mesh, toon } from "./toon.ts";

type Actor = { id: FighterId; skin: Skin | null; rig: Rig; pose: Pose; stars: THREE.Group; glow: THREE.Mesh; shake: number; squash: number; serving: Serving | null; servingAge: number };

/** Dust off the plate, a little darker than the plate itself so that it shows. */
const DUST = "#f0d9cf";
/** How long the confetti falls, in seconds. */
const PARTY = 5;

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
const UP = new THREE.Vector3(0, 1, 0);

/** How far a fighter's body or head sticks out from where they stand, along `way`. */
function frontOf(rig: Rig, way: THREE.Vector3): number {
  const { root, torso, build } = rig;
  const out = (height: number, radius: number) => torso.localToWorld(middle.set(0, height, 0)).sub(root.position).dot(way) + radius;
  return Math.max(out(build.headY * 0.4, build.back * 0.85), out(build.headY, Math.min(build.back, 0.28)));
}

/** Uneven wedges of ink that all point at the middle and leave it clear. */
function inkBurst(): THREE.BufferGeometry {
  const corners: number[] = [];
  const count = 46;
  for (let i = 0; i < count; i++) {
    // Uneven, but the same every time.
    const odd = (n: number) => Math.abs(Math.sin(i * 12.9 + n * 78.2) * 43758.5) % 1;
    const a = ((i + odd(1) * 0.8) / count) * Math.PI * 2;
    const wide = 0.012 + odd(2) ** 2 * 0.055;
    const point = (angle: number, out: number) => corners.push(Math.cos(angle) * out, Math.sin(angle) * out, 0);
    point(a, 1.9 + odd(3) * 1.5);
    point(a + wide, 30);
    point(a - wide, 30);
  }
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(corners, 3));
}

const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

export class View {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  /** The most pixels to draw for each one on the page. Phones have many more than anybody can see. */
  private sharpest = matchMedia("(pointer: coarse)").matches ? 1.5 : 2;
  private sharpness = new Sharpness();
  private fit: () => void;
  private covered = 0;
  private below = 0;
  private snapped = false;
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
  /** The scene that ends a match is on, so the camera cuts to and from there instead of flying. */
  private filming = false;
  /** The scene has just ended, so everyone is put straight back on their marks. */
  private cut = false;
  /** Which shot of it the camera is on, how far the camera leans, and how much the dish is still squashed. */
  private shot = "";
  private tilt = 0;
  private settle = 0;
  private ink: Ink | null = null;
  /** What the winner has brought along, while the scene is on. */
  private props: Props | null = null;
  private sky: THREE.Scene["background"];
  /** Ink bursting out behind the biggest hits, and the shadow of a falling dish. */
  private burst = new THREE.Mesh(inkBurst(), new THREE.MeshBasicMaterial({ color: INK, fog: false, side: THREE.DoubleSide }));
  private shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: INK, transparent: true, opacity: 0.45, depthWrite: false }));
  private zoom = 0;
  /** Which fighter this screen belongs to. They always stand on the left. */
  private viewer: Side = 0;
  private spotlight: { side: Side; left: number } | null = null;
  calm = isCalm();
  /** Seconds since the match was won. */
  private party = 0;
  /** Called when a finisher's dish lands on the loser. */
  onDish: () => void = () => {};

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.shadowMap.enabled = true;
    this.stage = makeStage(this.scene);
    this.effects = new Effects(this.scene, this.calm);
    this.sky = this.scene.background;
    this.burst.visible = this.shadow.visible = false;
    this.scene.add(this.burst, this.shadow);
    const fit = () => {
      this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.sharpest) * this.sharpness.share);
      this.renderer.setSize(innerWidth, innerHeight, false);
      this.camera.aspect = innerWidth / innerHeight;
      this.frame();
    };
    addEventListener("resize", fit);
    this.fit = fit;
    fit();
  }

  /** Takes how many frames were drawn in the last second or so, and gives up a little sharpness when that is too few. */
  keepUp(fps: number): void {
    if (this.sharpness.hear(fps)) this.fit();
  }

  /** Shows both fighters of a match in the flavors they are wearing. Either can be left out. */
  dress(match: Match, shown: readonly [boolean, boolean] = [true, true]): void {
    for (const { side, spec } of match.fighters) this.setFighter(side, shown[side] ? spec.id : null, skinFor(match, side));
  }

  /** With less motion nothing shakes or flashes, and less flies about. */
  setCalm(calm: boolean): void {
    this.calm = calm;
    this.effects.setCalm(calm);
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
    const rig = fuse(makeLook(id, skin, side));
    const stars = dizzyStars();
    const glow = mesh(new THREE.TorusGeometry(0.62, 0.05, 6, 40), toon("#ffb238", { opacity: 0.85, glow: 0.5 }), [0, 0.05, 0], { inked: false, shadow: false });
    glow.rotation.x = Math.PI / 2;
    glow.visible = false;
    rig.root.add(stars, glow);
    this.scene.add(rig.root);
    const same = old?.id === id ? old : null;
    if (same) {
      // Only the flavor changed, so carry on from the same spot.
      rig.root.position.copy(same.rig.root.position);
      rig.root.rotation.copy(same.rig.root.rotation);
    }
    this.actors[side] = { id, skin, rig, pose: same?.pose ?? restPose(), stars, glow, shake: 0, squash: 0, serving: null, servingAge: 0 };
  }

  /** The chosen fighter alone on the plate. */
  drawMenu(time: number, dt: number, cheering: boolean): void {
    this.endFilm();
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
      actor.stars.visible = actor.glow.visible = false;
      this.clearServing(actor);
    }
    this.widen(this.roomier());
    const tall = this.camera.aspect < 0.9;
    this.eye.lerp(new THREE.Vector3(0, 1.5, tall ? 8.6 : 5.4), damp(4, dt));
    this.target.lerp(new THREE.Vector3(0, tall ? 0.35 : 0.95, 0), damp(4, dt));
    this.zoom = 0;
    this.spotlight = null;
    this.effects.wipe();
    this.render(null, time, dt);
  }

  /** Keeps the action in the middle of what is left free by things on the right, or on the left when `width` is negative,
   *  and along the bottom. Both are in pixels. */
  setCovered(width: number, below = 0): void {
    if (width === this.covered && below === this.below) return;
    this.covered = width;
    this.below = below;
    this.frame();
  }

  /** Puts everyone straight on their marks, after they were used for something else. */
  snap(): void {
    this.snapped = true;
  }

  /** With things along the bottom, everyone has to fit in what is left above them. */
  private roomier(): number {
    const taken = this.below / innerHeight;
    return Math.max(1 + 0.6 * taken, 0.6 / Math.max(0.2, 1 - taken));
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
    this.camera.setViewOffset(innerWidth, innerHeight, this.covered / 2, this.below / 2, innerWidth, innerHeight);
  }

  drawMatch(match: Match, time: number, dt: number): void {
    const cut = this.filming || this.snapped;
    this.snapped = false;
    this.endFilm();
    this.cut = cut;
    this.drawFighters(match, time, dt);

    const [a, b] = match.fighters;
    const side = this.lens();
    const gap = Math.hypot(b.x - a.x, b.z - a.z);
    const shape = this.camera.aspect * (1 - Math.abs(this.covered) / innerWidth);
    this.widen(Math.max(this.roomier(), 1.5 / shape));
    const closing = match.phase === "roundEnd" || match.phase === "matchEnd";
    this.zoom += ((closing ? 1 : 0) - this.zoom) * damp(3, dt);
    const distance = 4.5 + backing(gap, shape) * 0.78 - this.zoom * 0.9;
    const lift = Math.max(a.y, b.y) * 0.25;

    let cx = (a.x + b.x) / 2;
    let cz = (a.z + b.z) / 2;
    if (match.phase !== "matchEnd") this.party = 0;
    if (match.phase === "matchEnd" && match.winner !== null) {
      const w = match.fighters[match.winner];
      if ((this.party += dt) < PARTY) this.effects.celebrate(w.x, w.z, dt);
      // Frame the winner left of centre, leaving room for the receipt. On an upright phone it is below them.
      const aside = this.camera.aspect < 0.9 ? 0 : 0.75;
      cx = w.x + side.z * aside;
      cz = w.z - side.x * aside;
    }
    let close = distance;
    if (this.spotlight && (this.spotlight.left -= dt) > 0) {
      const star = match.fighters[this.spotlight.side];
      cx += (star.x - cx) * 0.8;
      cz += (star.z - cz) * 0.8;
      close = distance * 0.62;
    }
    this.eye.lerp(new THREE.Vector3(cx + side.x * close, 1.55 + lift - this.zoom * 0.35, cz + side.z * close), cut ? 1 : damp(this.spotlight && this.spotlight.left > 0 ? 12 : 6, dt));
    this.target.lerp(new THREE.Vector3(cx, 1.12 + lift, cz), cut ? 1 : damp(9, dt));
    this.render(match, time, dt);
  }

  /** The scene that ends a match. `dt` is in real seconds, though the story sometimes stops for a moment. */
  drawFatality(match: Match, film: Fatality, time: number, dt: number): void {
    const { winner, loser, shot } = film.act();
    if (!this.filming) for (const actor of this.actors) if (actor) this.clearServing(actor);
    this.filming = true;
    const moved = film.frozen ? 0 : dt;
    // A new shot is a cut, so nobody is caught halfway between two poses.
    const cut = shot.id !== this.shot;
    this.shot = shot.id;
    this.drawAct(film, film.winner, winner, moved, dt, cut);
    this.drawAct(film, film.loser, loser, moved, dt, cut);

    const one = this.actors[film.winner];
    const swinging = shot.id === "swing";
    if (one) this.effects.swooshes.follow(film.winner, one.rig, swinging ? messOf(match, film.winner).sauce : null, moved);

    const two = this.actors[film.loser];
    if (two && film.dish !== null) {
      if (!two.serving) {
        two.serving = makeServing(match.fighters[film.winner].spec.id, skinFor(match, film.winner));
        two.rig.root.add(two.serving.group);
        // Already landed, as far as the results screen is concerned.
        two.servingAge = 1;
      }
      const { group } = two.serving;
      group.visible = true;
      group.position.y = film.dish;
      this.settle += (0 - this.settle) * damp(9, moved);
      group.scale.y = 1 - this.settle;
    }
    if (!this.props) {
      this.props = makeProps(match.fighters[film.winner].spec.id, skinFor(match, film.winner));
      for (const prop of Object.values(this.props)) this.scene.add(prop);
    }
    const placed = film.props;
    const hand = this.hand(film);
    const front = this.lens().z === 1 ? 0 : Math.PI;
    for (const [name, prop] of Object.entries(this.props)) {
      const where = placed[name];
      prop.visible = where !== undefined;
      if (!where) continue;
      const [x, y, z] = where.turn ?? [0, 0, 0];
      prop.position.copy(this.place(film, where.at));
      // Seen in a mirror, turns about two of the three axes go the other way.
      prop.rotation.set(x, y * hand, z * hand);
      prop.scale.set(...(where.size ?? [1, 1, 1]));
      // Anything that reaches out to one side has to reach the other way too.
      if (hand < 0) prop.scale.x *= -1;
      prop.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(UP, front));
    }

    this.shadow.position.copy(this.place(film, [SPOT[0], 0.03, SPOT[2]]));
    this.shadow.visible = film.shadow > 0;
    this.shadow.scale.setScalar(0.3 + film.shadow);

    this.widen(Math.max(1, 1.5 / this.camera.aspect));
    this.eye.copy(this.place(film, shot.eye));
    this.target.copy(this.place(film, shot.target));
    if (shot.id === "wind" && one) {
      // Meets tall and short fighters eye to eye.
      const taller = (one.rig.build.hip + one.rig.build.headY - 1.55) * 0.9;
      this.eye.y += taller;
      this.target.y += taller;
    }
    this.tilt = this.calm ? 0 : shot.tilt * this.hand(film);
    this.spotlight = null;
    this.spread = 0;
    this.zoom = 1;
    this.draftInk(film.ink, messOf(match, film.loser).sauce);
    // Even while time stands still, the bits creep.
    this.render(null, time, film.frozen ? dt * 0.12 : dt, dt);
  }

  /** 1 when the winner stands on the left of this screen, and -1 on the right. */
  private hand(film: Fatality): number {
    return film.winner === this.viewer ? 1 : -1;
  }

  /** From the story, where the winner is on the left and the camera at +z, to the ring. */
  private place(film: Fatality, [x, y, z]: [number, number, number]): THREE.Vector3 {
    const lens = this.lens().z;
    return new THREE.Vector3(x * lens * this.hand(film), y, z * lens);
  }

  private drawAct(film: Fatality, side: Side, act: Act, moved: number, dt: number, cut: boolean): void {
    const actor = this.actors[side];
    if (!actor) return;
    const { rig } = actor;
    rig.root.position.copy(this.place(film, act.at));
    const way = this.place(film, [Math.sin(act.yaw), 0, Math.cos(act.yaw)]);
    rig.root.rotation.y = Math.atan2(way.x, way.z);
    rig.root.scale.set(...act.stretch);
    blend(actor.pose, act.pose, cut ? 1 : damp(act.speed, moved));
    applyPose(rig, actor.pose);
    rig.body.rotation.x += act.tumble;
    rig.body.rotation.y = act.spin;
    if (rig.face) makeExpression(rig.face, moods[act.mood], cut ? 1 : damp(FACE_SPEED, dt));
    actor.glow.visible = false;
    actor.stars.visible = act.mood === "dizzy";
    actor.stars.position.y = rig.build.hip + rig.build.headY + 0.5;
    actor.stars.rotation.y += moved * 6;
  }

  /** Swaps the table for a blank page with ink bursting out from the middle, or back again for null. */
  private draftInk(ink: Ink | null, loud: string): void {
    if (ink === this.ink) return;
    this.ink = ink;
    this.stage.show(ink === null);
    this.burst.visible = ink !== null;
    // Turning everything black or white is far easier to do to the finished picture.
    this.renderer.domElement.style.filter = ink === "light" || ink === "dark" ? "grayscale(1) contrast(6)" : "";
    if (ink === null) {
      this.scene.background = this.sky;
      return;
    }
    this.scene.background = new THREE.Color(ink === "light" ? "#ffffff" : ink === "dark" ? "#000000" : loud);
    (this.burst.material as THREE.MeshBasicMaterial).color.set(ink === "dark" ? "#ffffff" : INK);
  }

  /** Puts back everything that only the scene at the end of a match changes. */
  private endFilm(): void {
    if (!this.filming) return;
    this.filming = false;
    this.shot = "";
    this.tilt = 0;
    this.shadow.visible = false;
    for (const prop of Object.values(this.props ?? {})) discard(prop);
    this.props = null;
    this.draftInk(null, INK);
    for (const actor of this.actors) if (actor) {
      actor.rig.root.scale.setScalar(1);
      if (actor.serving) actor.serving.group.scale.y = 1;
    }
  }

  /** Bits, flashes and shaking for the winner's own part of the scene that ends a match. */
  reactCue(match: Match, film: Fatality, { burst, from, shake = 0 }: TripCue): void {
    if (document.hidden) return;
    this.quake = Math.max(this.quake, shake);
    if (!burst || !from) return;
    const { effects } = this;
    const at = this.place(film, from);
    switch (burst) {
      case "crumbs": {
        const { crumbs, shape } = messOf(match, film.loser);
        effects.crumble(at, crumbs, 9, 3.2, shape);
        effects.flash(at, "#ffffff", 0.7, 0.12);
        break;
      }
      case "sauce": case "dressing":
        effects.splash(at, burst === "sauce" ? messOf(match, film.loser).sauce : "#a4551f", 22, 3.8);
        break;
      case "smoke": effects.puff(at, "#ffffff", 9, 1.5, 0.17); break;
      case "flour": effects.puff(at, "#fff3e2", 7, 1.7, 0.11); break;
      case "sparks": effects.crumble(at, ["#ffd23f", "#ff7a2e", "#ff5a2e"], 9, 2.6, [0.6, 0.6, 0.6]); break;
      case "salt": effects.crumble(at, ["#ffffff", "#e6eeff"], 22, 1.6, [0.6, 0.6, 0.6]); break;
      case "ice": effects.crumble(at, ["#9fe6ff", "#ffffff", "#5cc8f0"], 26, 4.2, [2, 2, 2]); break;
      case "ring": effects.flash(at, "#ffffff", 1.4, 0.25, "ring", true); break;
      case "twinkle":
        effects.flash(at, "#ffffff", 3.4, 0.5, "lines");
        effects.flash(at, "#ffe58a", 1.8, 0.5);
        effects.flash(at, "#ffffff", 1, 0.5);
        break;
    }
  }

  /** Bits, flashes and shaking for each beat of the scene that ends a match. */
  reactFilm(match: Match, film: Fatality, beat: Beat): void {
    if (document.hidden) return;
    const { effects } = this;
    const { at } = film.act().loser;
    const spot = this.place(film, at);
    const high = { x: spot.x, y: spot.y + 1.1, z: spot.z };
    const low = { x: spot.x, y: 0.1, z: spot.z };
    const { crumbs, shape, sauce } = messOf(match, film.loser);
    const way = Math.sign(this.place(film, [1, 0, 0]).x);
    switch (beat) {
      case "wind": {
        const { x } = this.place(film, [-1.1, 0, 0]);
        effects.backdrop.show(x, 1.2, match.fighters[film.winner].spec.color, 0.75);
        break;
      }
      case "hit":
        this.quake = 1.6;
        effects.backdrop.clear();
        // Between the two of them, so both faces can be seen.
        high.x -= way * 0.42;
        effects.crumble(high, crumbs, 40, 5.5, shape, way);
        effects.splash(high, sauce, 24, 5, way);
        effects.flash(high, "#ffffff", 0.62, 0.3);
        effects.flash(high, "#ffb238", 0.4, 0.35);
        break;
      case "land":
        this.quake = 1;
        effects.crumble(low, crumbs, 16, 3, shape);
        effects.puff(low, DUST, 18, 2.8, 0.18);
        effects.flash({ ...low, y: 0.05 }, "#ffffff", 1.8, 0.35, "ring", true);
        break;
      case "dish": {
        const dish = messOf(match, film.winner);
        this.quake = 1.6;
        this.settle = 0.3;
        effects.crumble({ ...low, y: 0.5 }, dish.crumbs, 44, 5, dish.shape);
        effects.splash({ ...low, y: 0.5 }, dish.sauce, 26, 4.4);
        effects.puff(low, DUST, 18, 3.2, 0.2);
        break;
      }
      case "fall": case "look": case "title":
        break;
    }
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
    const jump = this.cut || entrance?.t === 0 || Math.hypot(root.position.x - x, root.position.z - z) > 1.4;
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
    root.rotation.y += turn * (this.cut ? 1 : damp(24, dt));

    const goal = entrance ?? poseFor(f, time);
    if (match.hitstop === 0 || f.t < 2) blend(actor.pose, goal.pose, this.cut || entrance?.t === 0 ? 1 : damp(goal.speed, dt));
    // Whoever is hit gives like food, and springs back.
    actor.squash *= Math.exp(-14 * dt);
    applyPose(actor.rig, actor.squash > 0.005 ? { ...actor.pose, squash: actor.pose.squash + actor.squash } : actor.pose);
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

    this.drawAttack(match, actor, f, dt);

    // A ring of light around anyone whose finisher is ready.
    actor.glow.visible = f.meter >= MAX_METER && match.phase === "fight" && f.y < 0.1;
    actor.glow.scale.setScalar(this.calm ? 1 : 1 + Math.sin(time * 5) * 0.06);

    actor.stars.visible = f.state === "dizzy";
    actor.stars.position.y = actor.rig.build.hip + actor.rig.build.headY + 0.5;
    actor.stars.rotation.y = time * 6;
  }

  /** The streak behind a fist or a shoe, and what a finisher leaves behind. */
  private drawAttack(match: Match, actor: Actor, f: Fighter, dt: number): void {
    const finisher = f.move === "finisher";
    const swinging = f.state === "attack" && f.move !== "throw" && !(finisher && f.y > 0.2);
    // While a hit freezes the action there is nothing to follow.
    if (match.hitstop > 0) return;
    this.effects.swooshes.follow(f.side, actor.rig, swinging ? (finisher ? messOf(match, f.side).sauce : "#ffd34d") : null, dt);
    if (!finisher || match.phase !== "fight") return;
    const { kind } = f.spec.finisher;
    if (f.y > 0.2) this.effects.wake({ x: f.x, y: f.y + 0.3, z: f.z }, match, f.side, true, dt);
    else if (kind === "swirl" || (f.t > 14 && f.t < 60 && (kind === "rush" || kind === "roll"))) {
      const a = Math.random() * Math.PI * 2;
      const out = kind === "swirl" ? 0.8 : 0.25;
      this.effects.wake({ x: f.x - f.hx * 0.3 + Math.cos(a) * out, y: 0.4 + Math.random() * 0.8, z: f.z + Math.sin(a) * out }, match, f.side, false, dt);
    }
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
      const { crumbs, shape, sauce } = messOf(match, server);
      this.effects.crumble({ x: f.x, y: 0.2, z: f.z }, crumbs, 34, 4, shape);
      this.effects.splash({ x: f.x, y: 0.3, z: f.z }, sauce, 14, 3.4);
      this.effects.puff({ x: f.x, y: 0.1, z: f.z }, DUST, 14, 2.4, 0.18);
      this.onDish();
    }
  }

  /** `real` is how much time has passed for the camera, which goes on shaking while the bits hold still. */
  private render(match: Match | null, time: number, dt: number, real = dt): void {
    this.quake = Math.max(0, this.quake - real * 2.4);
    const q = this.calm ? 0 : this.quake * this.quake * 0.22;
    this.camera.position.set(
      this.eye.x + (Math.random() - 0.5) * q,
      this.eye.y + (Math.random() - 0.5) * q,
      this.eye.z + (Math.random() - 0.5) * q,
    );
    this.camera.lookAt(this.target);
    if (this.tilt) this.camera.rotateZ(this.tilt);
    if (this.burst.visible) {
      this.burst.quaternion.copy(this.camera.quaternion);
      this.burst.position.copy(this.target).addScaledVector(this.camera.getWorldDirection(middle), 5);
    }
    this.effects.update(match, dt, this.camera);
    this.renderer.render(this.scene, this.camera);
  }

  /** Crumbs shaken loose during an entrance. */
  puff(match: Match, side: Side, { puff, height = 0.1 }: Cue): void {
    if (document.hidden || !puff) return;
    const f = match.fighters[side];
    const { crumbs, shape } = messOf(match, side);
    this.effects.crumble({ x: f.x, y: height, z: f.z }, crumbs, puff, 2.6, shape);
  }

  react(match: Match, e: GameEvent): void {
    // A hidden tab never draws, so effects would only pile up until it is opened again.
    if (document.hidden) return;
    const { effects } = this;
    const shake = (by: number) => { this.quake = Math.max(this.quake, by); };
    switch (e.type) {
      case "hit": {
        const { crumbs, shape, sauce } = messOf(match, e.side);
        // Bits fly the way the punch was going.
        const way = -match.fighters[e.side].hx;
        // From about 0.2 for a jab to 1 for the biggest hits.
        const might = Math.min(1, e.damage / 18);
        effects.crumble(e, crumbs, e.heavy ? 14 + might * 14 : 8, e.heavy ? 4.2 : 2.8, shape, way);
        effects.splash(e, sauce, e.heavy ? 5 + might * 6 : 2, e.heavy ? 3.4 : 2.2, way);
        effects.flash(e, "#ffffff", e.heavy ? 0.75 + might * 0.35 : 0.5);
        effects.flash(e, e.heavy ? "#ffb238" : "#ffe58a", e.heavy ? 0.6 + might * 0.2 : 0.34, 0.2);
        if (e.heavy) {
          effects.flash(e, "#ffffff", 1.1 + might * 0.5, 0.24, "lines");
          effects.flash(e, sauce, 0.9 + might * 0.35, 0.22, "ring");
        }
        const actor = this.actors[e.side];
        if (actor) actor.squash = e.heavy ? 0.24 : 0.13;
        shake(e.heavy ? 0.65 + might * 0.35 : 0.4);
        break;
      }
      case "block":
        effects.flash(e, "#8fe3ff", 0.42);
        effects.flash(e, "#c9f3ff", 0.75, 0.22, "shield");
        effects.crumble(e, ["#8fe3ff", "#ffffff"], 5, 2.2, [0.5, 0.5, 1.4], match.fighters[e.side].hx);
        break;
      case "parry":
        effects.flash(e, "#ffffff", 0.9, 0.24);
        effects.flash(e, "#d4ec4a", 0.65, 0.3);
        effects.flash(e, "#d4ec4a", 1.45, 0.36, "ring");
        effects.flash(e, "#ffffff", 1.6, 0.36, "lines");
        effects.crumble(e, ["#d4ec4a", "#ffffff"], 14, 3.4, [0.5, 0.5, 1.6]);
        shake(0.5);
        break;
      case "throwBreak":
        effects.flash(e, "#ffb238", 0.9, 0.25);
        effects.flash(e, "#ffb238", 1.3, 0.3, "ring");
        shake(0.5);
        break;
      case "slam":
        this.quake = 1.2;
        effects.crumble({ x: e.x, y: 0.1, z: e.z }, ["#fff3e2", "#ff8fb0", "#ffffff"], 24, 4);
        effects.puff({ x: e.x, y: 0.12, z: e.z }, DUST, 16, 3, 0.15);
        effects.flash({ x: e.x, y: 0.05, z: e.z }, "#ffffff", 2.4, 0.35, "ring", true);
        break;
      case "shoot": {
        const f = match.fighters[e.side];
        effects.puff({ x: f.x + f.hx * 0.6, y: 1.1, z: f.z }, "#ffffff", 4, 0.9, 0.1);
        break;
      }
      case "dash": {
        // Dust kicked up from under the shoes, on the side they push off from.
        const f = match.fighters[e.side];
        const behind = e.back ? 0.3 : -0.3;
        effects.puff({ x: f.x + f.hx * behind, y: 0.1, z: f.z + 0.1 }, DUST, 9, 1.2, 0.15);
        break;
      }
      case "land":
        shake(0.5);
        effects.crumble({ x: e.x, y: 0.1, z: e.z }, ["#ffd9e4", "#ffffff"], 6, 2);
        effects.puff({ x: e.x, y: 0.1, z: e.z }, DUST, 12, 2, 0.16);
        break;
      case "finisher": {
        this.spotlight = { side: e.side, left: 0.42 };
        const f = match.fighters[e.side];
        const { crumbs, shape } = messOf(match, e.side);
        effects.backdrop.show(f.x, 1.2, f.spec.color, 0.5);
        effects.flash({ x: f.x, y: 1.1, z: f.z }, "#ffffff", 1.9, 0.4, "lines");
        effects.crumble({ x: f.x, y: 0.4, z: f.z }, crumbs, 18, 3.6, shape);
        break;
      }
      case "guardbreak": {
        const f = match.fighters[e.side];
        const at = { x: f.x, y: 1.2, z: f.z };
        effects.flash(at, "#8fe3ff", 1.3, 0.3);
        effects.flash(at, "#c9f3ff", 1.7, 0.4, "shield");
        // The shield goes to pieces.
        effects.crumble(at, ["#8fe3ff", "#c9f3ff", "#ffffff"], 26, 4, [1.8, 0.3, 1.4]);
        shake(0.9);
        break;
      }
      case "ko": {
        const f = match.fighters[e.side];
        const at = { x: f.x, y: f.y + 1.1, z: f.z };
        this.quake = 1.3;
        effects.backdrop.show(f.x, 1.2, "#ff5c8a", 0.55);
        effects.flash(at, "#ffffff", 2.4, 0.5, "lines");
        effects.flash(at, "#ffb238", 2.2, 0.45, "ring");
        effects.splash(at, messOf(match, e.side).sauce, 16, 4, -f.hx);
        break;
      }
      case "round":
        effects.wipe();
        break;
    }
  }
}
