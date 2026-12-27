import { ducking, face, inReach, isOpen, other, strike } from "./combat.ts";
import { ARENA_RADIUS } from "./rules.ts";
import type { Fighter, Finisher, Match, ShotKind, Wave } from "./types.ts";

/** When the donut starts to roll, and for how many frames. */
export const ROLL_START = 16;
export const ROLL_FRAMES = 44;
/** Frames between hits of the swirl, which is also one full turn. */
export const SWIRL_BEAT = 8;
/** The two biggest finishers do this much of their damage to someone already in the air, as it is a sure hit. */
const JUGGLE_SLAM = 0.65;

/** One kind of finisher. To add another, give it a type in `types.ts`, a style here and somebody to use it in `fighters.ts`. */
type Style<F extends Finisher> = {
  /** Slow ones skip this many frames of wind-up after a launcher that hit, so they land before the target does. On their own
   *  they keep the full wind-up, which is what makes them dodgeable. */
  headStart?: number;
  /** How long it takes from press to being able to act again. */
  length(s: F): number;
  /** Called every frame while it goes on. `o` is the other fighter. */
  step(m: Match, f: Fighter, s: F, o: Fighter): void;
};

const styles: { [K in Finisher["kind"]]: Style<Extract<Finisher, { kind: K }>> } = {
  // Jump straight up, land, send a ring outward.
  slam: {
    headStart: 12,
    length: () => 68,
    step(m, f, s, o) {
      if (f.t > 12 && f.t < 34) f.y = Math.sin(((f.t - 12) / 22) * Math.PI) * 1.5;
      if (f.t === 34) {
        f.y = 0;
        m.events.push({ type: "slam", x: f.x, z: f.z });
        ring(m, f, s.radius, s.damage * (o.state === "launched" ? JUGGLE_SLAM : 1), 0.14);
        m.hitstop = 5;
      }
    },
  },
  bounce: {
    headStart: 14,
    length: () => 78,
    step(m, f, s, o) {
      if (f.t <= 24) face(m, f);
      if (f.t > 14 && f.t < 46) {
        f.y = Math.sin(((f.t - 14) / 32) * Math.PI) * 2.1;
        const d = Math.hypot(o.x - f.x, o.z - f.z);
        // Steers on the way up, commits on the way down.
        const pace = f.t < 30 ? Math.min(0.17, d * 0.09) : 0.02;
        f.x += f.hx * pace;
        f.z += f.hz * pace;
      }
      if (f.t === 46) {
        f.y = 0;
        m.events.push({ type: "slam", x: f.x, z: f.z });
        if (Math.hypot(o.x - f.x, o.z - f.z) <= s.radius) {
          face(m, f);
          strike(m, f, { damage: s.damage * (o.state === "launched" ? JUGGLE_SLAM : 1), hitstun: 40, push: 0.09, launch: 0.13, heavy: true, finisher: true });
        }
        m.hitstop = Math.max(m.hitstop, 5);
      }
    },
  },
  rush: {
    length: () => 58,
    step(m, f, s) {
      if (f.t <= 12) face(m, f);
      if (f.t > 14 && f.t < 36 && f.moveHits === 0) {
        f.x += f.hx * 0.2;
        f.z += f.hz * 0.2;
        if (inReach(m, f, 0.95, 0.6)) {
          f.moveHits = 1;
          strike(m, f, { damage: s.damage, hitstun: 40, push: 0.2, launch: 0.11, heavy: true, finisher: true });
        }
      }
    },
  },
  fries: {
    length: (s) => 20 + s.count * 6 + 16,
    step(m, f, s) {
      const since = f.t - 18;
      if (f.t <= 16) face(m, f);
      if (since >= 0 && since % 6 === 0 && since / 6 < s.count) {
        const spread = (((since / 6) * 2) % s.count) - (s.count - 1) / 2;
        shoot(m, f, "fry", 0.21, spread * 0.035, s.damage);
      }
    },
  },
  beats: {
    length: (s) => 18 + s.count * 14 + 14,
    step(m, f, s) {
      if (f.t <= 16) face(m, f);
      const since = f.t - 18;
      if (since >= 0 && since % 14 === 0 && since / 14 < s.count) {
        const last = since / 14 === s.count - 1;
        m.events.push({ type: "slam", x: f.x, z: f.z });
        ring(m, f, s.radius, s.damage, last ? 0.14 : 0);
      }
    },
  },
  lob: {
    headStart: 18,
    length: () => 48,
    step(m, f, s, o) {
      if (f.t <= 18) face(m, f);
      if (f.t === 20) {
        // Aim at where the target is standing now. Walking away beats it.
        const distance = Math.max(0.9, Math.min(5, Math.hypot(o.x - f.x, o.z - f.z)));
        shoot(m, f, "egg", (distance - 0.6) / LOB_FRAMES, 0, s.damage);
      }
    },
  },
  boomerang: {
    length: () => 64,
    step(m, f, s) {
      if (f.t <= 16) face(m, f);
      if (f.t === 20) shoot(m, f, "pizza", PIZZA_SPEED, 0, s.damage);
    },
  },
  stream: {
    length: (s) => 18 + s.count * 4 + 16,
    step(m, f, s) {
      if (f.t <= 16) face(m, f);
      const since = f.t - 18;
      if (since >= 0 && since % 4 === 0 && since / 4 < s.count) shoot(m, f, "pearl", 0.25, 0, s.damage);
    },
  },
  // Runs up to the target and grinds away. Jumping lets it pass underneath.
  roll: {
    length: () => ROLL_START + ROLL_FRAMES + 14,
    step(m, f, s, o) {
      if (f.t <= ROLL_START) face(m, f);
      const since = f.t - ROLL_START;
      if (since < 0 || since >= ROLL_FRAMES) return;
      const d = Math.hypot(o.x - f.x, o.z - f.z);
      if (d > 1) {
        f.x += f.hx * 0.12;
        f.z += f.hz * 0.12;
      }
      if (since % 7 === 0 && d <= 1.35 && o.y < 0.9 && f.moveHits < s.hits) {
        const last = ++f.moveHits === s.hits;
        strike(m, f, { damage: s.damage, hitstun: 18, push: last ? 0.14 : 0.03, launch: last ? 0.14 : 0, heavy: last, finisher: true });
      }
    },
  },
  // Spins toward the target, hitting everything close by. Backing away beats it.
  swirl: {
    length: (s) => 18 + s.hits * SWIRL_BEAT + 18,
    step(m, f, s, o) {
      face(m, f);
      const since = f.t - 18;
      const end = (s.hits - 1) * SWIRL_BEAT;
      if (since >= 0 && since <= end) {
        f.x += f.hx * 0.03;
        f.z += f.hz * 0.03;
        if (since % SWIRL_BEAT === 0) {
          const last = since === end;
          m.events.push({ type: "whiff", side: f.side, heavy: last });
          if (Math.hypot(o.x - f.x, o.z - f.z) <= s.radius && o.y < 2.1) {
            f.moveHits++;
            strike(m, f, { damage: s.damage, hitstun: 18, push: last ? 0.12 : 0.03, launch: last ? 0.14 : 0, heavy: last, finisher: true });
          }
        }
      }
    },
  },
};

/** TypeScript cannot tell that a finisher is always looked up under its own kind. */
const styleOf = (s: Finisher) => styles[s.kind] as Style<Finisher>;

export const headStart = (s: Finisher): number => styleOf(s).headStart ?? 0;
export const finisherLength = (s: Finisher): number => styleOf(s).length(s);

export function stepFinisher(m: Match, f: Fighter): void {
  const s = f.spec.finisher;
  styleOf(s).step(m, f, s, other(m, f.side));
}

const LOB_FRAMES = 34;
const LOB_GRAVITY = 0.0085;
/** The pizza slows by a steady amount, stops, then flies home. */
const PIZZA_SPEED = 0.25;
const PIZZA_DRAG = 0.0095;

function ring(m: Match, f: Fighter, max: number, damage: number, launch: number): void {
  const wave: Wave = { id: m.nextId++, owner: f.side, x: f.x, z: f.z, r: 0.3, max, damage, launch, hit: false };
  m.waves.push(wave);
}

function shoot(m: Match, f: Fighter, kind: ShotKind, speed: number, angle: number, damage: number): void {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const dx = f.hx * c - f.hz * s;
  const dz = f.hx * s + f.hz * c;
  m.projectiles.push({
    id: m.nextId++, owner: f.side, kind, x: f.x + dx * 0.6, y: 1.15, z: f.z + dz * 0.6,
    vx: dx * speed, vz: dz * speed, vy: (LOB_GRAVITY * LOB_FRAMES) / 2 - 1.05 / LOB_FRAMES, life: kind === "egg" ? LOB_FRAMES : 60, damage, spent: false,
  });
  m.events.push({ type: "shoot", side: f.side, kind });
}

/** Moves everything that has been thrown. */
export function stepShots(m: Match): void {
  m.projectiles = m.projectiles.filter((p) => {
    p.x += p.vx;
    p.z += p.vz;
    p.life--;
    const target = other(m, p.owner);
    if (p.kind === "egg") {
      p.y += p.vy;
      p.vy -= LOB_GRAVITY;
      if (p.life > 0) return true;
      const s = m.fighters[p.owner].spec.finisher;
      m.events.push({ type: "slam", x: p.x, z: p.z });
      if (s.kind === "lob" && Math.hypot(target.x - p.x, target.z - p.z) <= s.radius) {
        strike(m, m.fighters[p.owner], { damage: p.damage, hitstun: 40, push: 0.1, launch: 0.15, heavy: true, finisher: true, from: p });
      }
      return false;
    }
    const owner = m.fighters[p.owner];
    if (p.kind === "pizza") {
      const before = p.vx * owner.hx + p.vz * owner.hz;
      p.vx -= owner.hx * PIZZA_DRAG;
      p.vz -= owner.hz * PIZZA_DRAG;
      const home = before <= PIZZA_DRAG;
      if (before > 0 && home) p.spent = false;
      if (home && Math.hypot(owner.x - p.x, owner.z - p.z) < 0.6) return false;
    }
    // Thrown food flies at chest height: duck under it or jump over it.
    if (!p.spent && Math.hypot(target.x - p.x, target.z - p.z) < 0.48 && !ducking(target) && (target.y < 0.9 || target.state === "launched")) {
      const landed = strike(m, owner, {
        damage: p.damage, hitstun: 22, push: 0.05, launch: 0, heavy: p.kind === "pizza", finisher: true, from: p,
      });
      if (landed || (isOpen(target) && !m.guessing)) {
        if (p.kind !== "pizza") return false;
        p.spent = true;
      }
    }
    return p.life > 0 && Math.hypot(p.x, p.z) < ARENA_RADIUS + 3;
  });
}

/** Spreads every shockwave. */
export function stepWaves(m: Match): void {
  m.waves = m.waves.filter((w) => {
    w.r += 0.13;
    const target = other(m, w.owner);
    const d = Math.hypot(target.x - w.x, target.z - w.z);
    // Jumping clears a shockwave, but being thrown into the air does not.
    if (!w.hit && d <= w.r && (target.y < 0.4 || target.state === "launched")) {
      w.hit = true;
      strike(m, m.fighters[w.owner], { damage: w.damage, hitstun: 26, push: w.launch ? 0.1 : 0.02, launch: w.launch, heavy: true, finisher: true, from: w });
    }
    return w.r < w.max;
  });
}
