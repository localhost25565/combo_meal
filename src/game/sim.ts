import type {
  Fighter, FighterSpec, GameEvent, Input, Match, MoveButton, MoveId, Side, ShotKind, StateName, Wave,
} from "./types.ts";
import { ROLL_FRAMES, ROLL_START, SWIRL_BEAT, type Move, comboStart, moveFor, moveLength, nextMove, scaled } from "./moves.ts";

export const FPS = 60;
export const ROUND_SECONDS = 30;
export const WINS_NEEDED = 2;
export const MAX_ROUNDS = 4;
export const ARENA_RADIUS = 5.6;
export const MAX_HP = 100;
export const MAX_METER = 100;
export const MAX_GUARD = 100;

/** Round one starts with both fighters making an entrance. Later rounds skip its first ENTRANCE_FRAMES. */
export const INTRO_FRAMES = 114;
export const FIGHT_CALL_FRAME = 90;
export const ENTRANCE_FRAMES = 30;
const ROUND_END_FRAMES = 140;

const BODY_RADIUS = 0.42;
const WALK_SPEED = 0.052;
const BACK_SPEED = 0.044;
/** Two taps the same way this close together are a dash. Anything pressed in between, the other way above all, calls it off. */
const DOUBLE_TAP_FRAMES = 15;
/** A dash slows down as it goes. Attacks can come out of it after DASH_COMMIT frames, but blocks and jumps have to wait for the end. */
const DASH_SPEED = 0.17;
export const DASH_FRAMES = 14;
export const DASH_COMMIT = 10;
/** A backdash moves at first and then catches its balance. Nothing can be done until it ends, and it can be hit throughout. */
const BACKDASH_SPEED = 0.17;
const BACKDASH_MOVING = 12;
export const BACKDASH_FRAMES = 22;
const JUMP_SPEED = 0.148;
const JUMP_DRIFT = 0.062;
const GRAVITY = 0.0072;
const BUFFER_FRAMES = 10;
/** How long after tapping block a hit is parried, and how long before another tap can parry again. */
const PARRY_FRAMES = 6;
const PARRY_REST = 24;
/** How long an attacker staggers after being parried. */
const PARRY_STAGGER = 30;
const MAX_JUGGLE = 5;
/** The two biggest finishers do this much of their damage to someone already in the air, as it is a sure hit. */
const JUGGLE_SLAM = 0.65;
/** The world holds its breath while a finisher is announced. */
const FINISHER_PAUSE = 22;

export const noInput: Input = { x: 0, y: 0, block: false, punch: false, kick: false };

function makeFighter(side: Side, spec: FighterSpec): Fighter {
  const f: Fighter = {
    side, spec, x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0, hx: 1, hz: 0,
    hp: MAX_HP, meter: 50, guard: MAX_GUARD, state: "idle", t: 0, stun: 0,
    move: null, moveHits: 0, hurtHigh: false, combo: 0, juggle: 0, servedBy: null, parry: -PARRY_REST, prev: noInput, buffer: null, bufferAge: 0,
    tap: 0, tapAge: 0, dash: 0, dashAge: 0,
    stats: { hits: 0, bestCombo: 0, damage: 0, blocks: 0 },
  };
  resetForRound(f);
  return f;
}

function resetForRound(f: Fighter): void {
  f.x = f.side === 0 ? -1.5 : 1.5;
  f.z = 0;
  f.y = 0;
  f.vx = f.vz = f.vy = 0;
  f.hx = f.side === 0 ? 1 : -1;
  f.hz = 0;
  f.hp = MAX_HP;
  f.guard = MAX_GUARD;
  f.meter = Math.max(f.meter, 50);
  f.combo = 0;
  f.juggle = 0;
  forget(f);
  f.moveHits = 0;
  f.move = null;
  f.servedBy = null;
  f.parry = -PARRY_REST;
  setState(f, "idle");
}

export function createMatch(a: FighterSpec, b: FighterSpec, seconds: [boolean, boolean] = [false, true]): Match {
  return {
    fighters: [makeFighter(0, a), makeFighter(1, b)],
    projectiles: [], waves: [], phase: "intro", t: 0, clock: ROUND_SECONDS * FPS, round: 1, wins: [0, 0],
    hitstop: 0, roundWinner: null, winner: null, nextId: 1, seconds: [...seconds], events: [{ type: "round", round: 1 }],
  };
}

function setState(f: Fighter, state: StateName, stun = 0): void {
  f.state = state;
  f.t = 0;
  f.stun = stun;
  if (state !== "attack") f.move = null;
}

function other(m: Match, side: Side): Fighter {
  return m.fighters[side === 0 ? 1 : 0];
}

export function canAct(f: Fighter): boolean {
  return f.state === "idle" || f.state === "walk" || f.state === "guard" || f.state === "crouch";
}

export function ducking(f: Fighter): boolean {
  return f.state === "crouch" || (f.state === "attack" && f.move === "low");
}

/** Advances the match by one 60th of a second. Fills match.events with what happened. */
export function step(m: Match, inputs: readonly [Input, Input]): void {
  m.events = [];

  const live = m.phase === "fight";
  for (const f of m.fighters) {
    if (live) readButtons(f, inputs[f.side]);
    // Mashing on after a K.O. must not start new moves or spend a full bar.
    else forget(f);
  }

  if (m.hitstop > 0) {
    m.hitstop--;
    remember(m, inputs);
    return;
  }

  m.t++;
  if (m.phase === "intro") {
    if (m.t === FIGHT_CALL_FRAME) m.events.push({ type: "fight" });
    if (m.t >= INTRO_FRAMES) enterPhase(m, "fight");
    for (const f of m.fighters) f.t++;
    remember(m, inputs);
    return;
  }

  // Whoever moves first wins a tie, so the fighters take turns at it.
  const [a, b] = m.fighters;
  for (const f of m.t % 2 ? [b, a] : [a, b]) updateFighter(m, f, live ? inputs[f.side] : noInput, live);
  updateProjectiles(m);
  updateWaves(m);
  separate(m);
  remember(m, inputs);

  if (live) {
    m.clock--;
    if (m.guessing) m.clock = Math.max(0, m.clock);
    else checkRoundOver(m);
  } else if (m.phase === "roundEnd" && m.t >= ROUND_END_FRAMES && !m.guessing) {
    nextRound(m);
  }
}

function remember(m: Match, inputs: readonly [Input, Input]): void {
  for (const f of m.fighters) f.prev = { ...inputs[f.side] };
}

function enterPhase(m: Match, phase: Match["phase"]): void {
  m.phase = phase;
  m.t = 0;
}

/** Drops everything pressed ahead of time. */
function forget(f: Fighter): void {
  f.buffer = null;
  f.tap = f.dash = 0;
}

/** 1 is toward the opponent, -1 is away. */
function toward(f: Fighter, input: Input): number {
  return f.side === 0 ? input.x : -input.x;
}

/** Spots double taps of the same direction. */
function readTaps(f: Fighter, input: Input): void {
  if (f.tap && ++f.tapAge > DOUBLE_TAP_FRAMES) f.tap = 0;
  if (f.dash && ++f.dashAge > BUFFER_FRAMES) f.dash = 0;
  const way = toward(f, input);
  if (way !== 0 && way !== toward(f, f.prev)) {
    if (f.tap === way) {
      f.dash = way;
      f.dashAge = 0;
      f.tap = 0;
    } else {
      f.tap = way;
      f.tapAge = 0;
    }
  }
  if ((input.punch && !f.prev.punch) || (input.kick && !f.prev.kick)) f.tap = 0;
  if (input.y !== 0 || input.block) f.tap = f.dash = 0;
}

function readButtons(f: Fighter, input: Input): void {
  readTaps(f, input);
  if (f.buffer && ++f.bufferAge > BUFFER_FRAMES) f.buffer = null;
  const pressed: MoveButton | null =
    input.kick && !f.prev.kick ? "kick"
    : input.punch && !f.prev.punch ? (input.block ? "throw" : "punch")
    : null;
  // Tapping again too soon starts the rest over, so hammering block never parries.
  if (input.block && !f.prev.block) f.parry = f.parry <= -PARRY_REST ? PARRY_FRAMES : 0;
  if (pressed) {
    f.buffer = pressed;
    f.bufferAge = 0;
  }
}

function face(m: Match, f: Fighter): void {
  const o = other(m, f.side);
  const dx = o.x - f.x;
  const dz = o.z - f.z;
  const d = Math.hypot(dx, dz) || 1;
  f.hx = dx / d;
  f.hz = dz / d;
}

function updateFighter(m: Match, f: Fighter, input: Input, live: boolean): void {
  f.t++;
  if (f.parry > -PARRY_REST) f.parry--;
  if (f.state !== "guard" && f.state !== "blockstun" && f.state !== "dizzy") {
    f.guard = Math.min(MAX_GUARD, f.guard + 0.45);
  }

  // Knockback slides out.
  f.x += f.vx;
  f.z += f.vz;
  const drag = f.y > 0 ? 0.985 : 0.86;
  f.vx *= drag;
  f.vz *= drag;

  switch (f.state) {
    case "idle":
    case "walk":
    case "guard":
    case "crouch":
      face(m, f);
      if (live) actFreely(m, f, input);
      else if (f.state !== "idle") setState(f, "idle");
      break;

    case "dash": {
      if (f.buffer && f.t >= DASH_COMMIT) {
        startBuffered(m, f, input);
        break;
      }
      // Stops short of shoving them along.
      const room = Math.abs(other(m, f.side).x - f.x) - BODY_RADIUS * 2;
      f.x += f.hx * Math.max(0, Math.min(room, DASH_SPEED * (1 - (0.7 * f.t) / DASH_FRAMES) * f.spec.speed));
      if (f.t >= DASH_FRAMES) setState(f, "idle");
      break;
    }

    case "backdash":
      if (f.t <= BACKDASH_MOVING) f.x -= f.hx * BACKDASH_SPEED * (1 - (0.6 * f.t) / BACKDASH_MOVING) * f.spec.speed;
      if (f.t >= BACKDASH_FRAMES) setState(f, "idle");
      break;

    case "jump":
      if (f.buffer) startMove(m, f, "air");
      if (fly(f)) setState(f, "idle");
      break;

    case "attack":
      updateAttack(m, f);
      break;

    case "hitstun":
    case "blockstun":
    case "dizzy":
      if (f.t >= f.stun) {
        if (f.state === "dizzy") f.guard = MAX_GUARD;
        recover(m, f);
      }
      break;

    case "launched":
      f.y += f.vy;
      f.vy -= GRAVITY;
      if (f.y <= 0) {
        f.y = 0;
        f.vy = 0;
        m.events.push({ type: "land", x: f.x, z: f.z });
        setState(f, f.hp <= 0 ? "ko" : "down");
        endCombo(m, f);
      }
      break;

    case "down":
      if (f.t >= 26) setState(f, "getup");
      break;

    case "getup":
      face(m, f);
      if (f.t >= 18) setState(f, "idle");
      break;

    case "ko":
      if (f.y > 0) {
        f.y = Math.max(0, f.y + f.vy);
        f.vy -= GRAVITY;
      }
      break;

    case "win":
      break;
  }
}

/** Rises and falls. Returns true on landing. */
function fly(f: Fighter): boolean {
  f.y += f.vy;
  f.vy -= GRAVITY;
  if (f.y > 0) return false;
  f.y = 0;
  f.vy = 0;
  return true;
}

function recover(m: Match, f: Fighter): void {
  setState(f, "idle");
  endCombo(m, f);
}

/** The victim got free, so the attacker's combo count starts again. */
function endCombo(m: Match, victim: Fighter): void {
  other(m, victim.side).combo = 0;
  victim.juggle = 0;
}

/** Starts the move that the waiting button press stands for. */
function startBuffered(m: Match, f: Fighter, input: Input): void {
  const duck = input.y < 0;
  const kick = f.buffer === "kick";
  startMove(m, f, f.buffer === "throw" ? "throw" : kick && f.meter >= MAX_METER ? "finisher" : duck ? (kick ? "low" : "launcher") : kick ? "kick" : "p0");
}

function actFreely(m: Match, f: Fighter, input: Input): void {
  // Before attacks, so a punch pressed just after the double tap comes out of the dash.
  if (f.dash) {
    const back = f.dash < 0;
    f.dash = 0;
    setState(f, back ? "backdash" : "dash");
    m.events.push({ type: "dash", side: f.side, back });
    return;
  }
  if (f.buffer) return startBuffered(m, f, input);
  if (input.block) {
    if (f.state !== "guard") setState(f, "guard");
    return;
  }

  const duck = input.y < 0;
  const forward = toward(f, input);
  if (input.y > 0 && f.prev.y <= 0) {
    setState(f, "jump");
    f.vy = JUMP_SPEED;
    f.y = 0.01;
    f.vx = f.hx * forward * JUMP_DRIFT * f.spec.speed;
    return;
  }

  const next: StateName = duck ? "crouch" : forward !== 0 ? "walk" : "idle";
  if (f.state !== next) setState(f, next);
  if (next === "walk") f.x += f.hx * (forward > 0 ? WALK_SPEED : -BACK_SPEED) * f.spec.speed;
}

function startMove(m: Match, f: Fighter, id: MoveId): void {
  const launched = f.move === "launcher" && f.moveHits > 0 && other(m, f.side).state === "launched";
  face(m, f);
  setState(f, "attack");
  f.move = id;
  f.moveHits = 0;
  f.buffer = null;
  if (id === "finisher") {
    f.meter = 0;
    if (launched) f.t = comboStart[f.spec.finisher.kind] ?? 0;
    m.hitstop = FINISHER_PAUSE;
    m.events.push({ type: "finisher", side: f.side });
  }
}

function updateAttack(m: Match, f: Fighter): void {
  if (!f.move) return setState(f, "idle");
  if (f.move === "finisher") {
    updateFinisher(m, f);
  } else if (f.move === "air") {
    const move = moveFor(f.spec, "air");
    // Once landed, stun holds the frame the recovery ends on.
    if (f.stun > 0) {
      if (f.t >= f.stun) setState(f, "idle");
      return;
    }
    if (f.t === move.startup) m.events.push({ type: "whiff", side: f.side, heavy: move.heavy });
    if (f.t >= move.startup && f.t < move.startup + move.active) tryHit(m, f, move);
    if (f.state === "attack" && fly(f)) f.stun = f.t + scaled(move.recovery, f.spec);
    return;
  } else {
    const move = moveFor(f.spec, f.move);
    const startup = scaled(move.startup, f.spec);
    if (f.t <= startup) {
      // Track the opponent early, then commit. That gap is what a sidestep beats.
      if (f.t <= startup * 0.4) face(m, f);
      f.x += f.hx * move.lunge;
      f.z += f.hz * move.lunge;
    } else if (f.t <= startup + move.active) {
      if (f.t === startup + 1) m.events.push({ type: "whiff", side: f.side, heavy: move.heavy });
      tryHit(m, f, move);
    }
    // A buffered press continues the string once this hit is out.
    if (f.t > startup + move.active && f.buffer) {
      const finish = f.buffer === "kick" && f.moveHits > 0 && f.meter >= MAX_METER && f.move !== "throw";
      const next = finish ? "finisher" : f.buffer === "throw" ? null : nextMove(f.spec, f.move, f.buffer);
      if (next) {
        startMove(m, f, next);
        return;
      }
    }
  }
  if (f.state === "attack" && f.move && f.t >= moveLength(f.spec, f.move)) {
    f.y = 0;
    setState(f, "idle");
  }
}

function tryHit(m: Match, f: Fighter, move: Move): void {
  if (m.guessing || f.moveHits > 0 || !inReach(m, f, move.range * f.spec.reach, 0.5)) return;
  const o = other(m, f.side);
  if (f.move === "throw") return tryThrow(m, f, o, move);
  if (move.height === "high" && ducking(o)) return;
  if (o.state !== "launched" && o.y > (move.height === "low" ? 0.3 : 1.25)) return;
  f.moveHits = 1;
  strike(m, f, { damage: move.damage, hitstun: move.hitstun, push: move.push, launch: move.launch, heavy: move.heavy });
}

function tryThrow(m: Match, f: Fighter, o: Fighter, move: Move): void {
  // Nobody can be thrown out of the air, or while already reeling from a hit or a block.
  if (o.y > 0 || !(canAct(o) || o.state === "attack" || o.state === "dash" || o.state === "backdash" || o.state === "dizzy")) return;
  f.moveHits = 1;
  if (o.move === "throw" && o.moveHits === 0) {
    // Both went for it, so they push each other away.
    m.events.push({ type: "throwBreak", x: (f.x + o.x) / 2, y: 1.2, z: (f.z + o.z) / 2 });
    for (const one of [f, o]) {
      setState(one, "blockstun", 16);
      forget(one);
      one.vx = -one.hx * 0.13;
      one.vz = -one.hz * 0.13;
    }
    m.hitstop = 6;
    return;
  }
  m.events.push({ type: "throw", side: f.side });
  strike(m, f, { damage: move.damage, hitstun: move.hitstun, push: move.push, launch: move.launch, heavy: true, grab: true });
}

function inReach(m: Match, f: Fighter, range: number, width: number): boolean {
  const o = other(m, f.side);
  const dx = o.x - f.x;
  const dz = o.z - f.z;
  const ahead = dx * f.hx + dz * f.hz;
  const aside = Math.abs(dx * f.hz - dz * f.hx);
  return ahead > -0.2 && ahead <= range + BODY_RADIUS * 0.5 && aside <= width && o.y < 2.1;
}

function updateFinisher(m: Match, f: Fighter): void {
  const s = f.spec.finisher;
  const o = other(m, f.side);
  switch (s.kind) {
    case "slam": {
      // Jump straight up, land, send a ring outward.
      if (f.t > 12 && f.t < 34) f.y = Math.sin(((f.t - 12) / 22) * Math.PI) * 1.5;
      if (f.t === 34) {
        f.y = 0;
        m.events.push({ type: "slam", x: f.x, z: f.z });
        ring(m, f, s.radius, s.damage * (o.state === "launched" ? JUGGLE_SLAM : 1), 0.14);
        m.hitstop = 5;
      }
      break;
    }
    case "bounce": {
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
      break;
    }
    case "rush": {
      if (f.t <= 12) face(m, f);
      if (f.t > 14 && f.t < 36 && f.moveHits === 0) {
        f.x += f.hx * 0.2;
        f.z += f.hz * 0.2;
        if (inReach(m, f, 0.95, 0.6)) {
          f.moveHits = 1;
          strike(m, f, { damage: s.damage, hitstun: 40, push: 0.2, launch: 0.11, heavy: true, finisher: true });
        }
      }
      break;
    }
    case "fries": {
      const since = f.t - 18;
      if (f.t <= 16) face(m, f);
      if (since >= 0 && since % 6 === 0 && since / 6 < s.count) {
        const spread = (((since / 6) * 2) % s.count) - (s.count - 1) / 2;
        shoot(m, f, "fry", 0.21, spread * 0.035, s.damage);
      }
      break;
    }
    case "beats": {
      if (f.t <= 16) face(m, f);
      const since = f.t - 18;
      if (since >= 0 && since % 14 === 0 && since / 14 < s.count) {
        const last = since / 14 === s.count - 1;
        m.events.push({ type: "slam", x: f.x, z: f.z });
        ring(m, f, s.radius, s.damage, last ? 0.14 : 0);
      }
      break;
    }
    case "lob": {
      if (f.t <= 18) face(m, f);
      if (f.t === 20) {
        // Aim at where the target is standing now. Walking away beats it.
        const distance = Math.max(0.9, Math.min(5, Math.hypot(o.x - f.x, o.z - f.z)));
        shoot(m, f, "egg", (distance - 0.6) / LOB_FRAMES, 0, s.damage);
      }
      break;
    }
    case "boomerang":
      if (f.t <= 16) face(m, f);
      if (f.t === 20) shoot(m, f, "pizza", PIZZA_SPEED, 0, s.damage);
      break;
    case "stream": {
      if (f.t <= 16) face(m, f);
      const since = f.t - 18;
      if (since >= 0 && since % 4 === 0 && since / 4 < s.count) shoot(m, f, "pearl", 0.25, 0, s.damage);
      break;
    }
    case "roll": {
      // Runs up to the target and grinds away. Jumping lets it pass underneath.
      if (f.t <= ROLL_START) face(m, f);
      const since = f.t - ROLL_START;
      if (since < 0 || since >= ROLL_FRAMES) break;
      const d = Math.hypot(o.x - f.x, o.z - f.z);
      if (d > 1) {
        f.x += f.hx * 0.12;
        f.z += f.hz * 0.12;
      }
      if (since % 7 === 0 && d <= 1.35 && o.y < 0.9 && f.moveHits < s.hits) {
        const last = ++f.moveHits === s.hits;
        strike(m, f, { damage: s.damage, hitstun: 18, push: last ? 0.14 : 0.03, launch: last ? 0.14 : 0, heavy: last, finisher: true });
      }
      break;
    }
    case "swirl": {
      // Spins toward the target, hitting everything close by. Backing away beats it.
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
      break;
    }
  }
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

function updateProjectiles(m: Match): void {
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

function updateWaves(m: Match): void {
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

type Blow = {
  damage: number;
  hitstun: number;
  push: number;
  launch: number;
  heavy: boolean;
  finisher?: boolean;
  /** Blocking does not help against a throw. */
  grab?: boolean;
  /** Where the blow came from, when it is not the attacker's own body. */
  from?: { x: number; z: number };
};

function isOpen(f: Fighter): boolean {
  return f.state !== "down" && f.state !== "getup" && f.state !== "ko" && f.state !== "win";
}

/** Applies a blow to the other fighter. Returns true if it landed unblocked. */
function strike(m: Match, attacker: Fighter, blow: Blow): boolean {
  if (m.guessing) return false;
  const target = other(m, attacker.side);
  if (!isOpen(target) || m.phase !== "fight") return false;
  if (target.state === "launched" && target.juggle >= MAX_JUGGLE) return false;

  let px = target.x - (blow.from?.x ?? attacker.x);
  let pz = target.z - (blow.from?.z ?? attacker.z);
  const pd = Math.hypot(px, pz);
  px = pd > 0.01 ? px / pd : attacker.hx;
  pz = pd > 0.01 ? pz / pd : attacker.hz;
  const at = { x: target.x - px * 0.3, y: target.y + (blow.heavy ? 1.05 : 1.3), z: target.z - pz * 0.3 };

  // Holding block always works, including on the single idle frame between two blocked hits.
  const guarding = !blow.grab && (target.state === "guard" || target.state === "blockstun" || (canAct(target) && (target.prev.block || target.parry > 0)));
  if (guarding && target.parry > 0) {
    parried(m, attacker, target, blow, at);
    return false;
  }
  if (guarding) {
    target.guard -= blow.damage * 3.4;
    target.stats.blocks++;
    target.meter = Math.min(MAX_METER, target.meter + 5);
    target.vx = px * (0.05 + blow.push * 0.6);
    target.vz = pz * (0.05 + blow.push * 0.6);
    m.hitstop = 3;
    if (target.guard <= 0) {
      setState(target, "dizzy", 75);
      m.events.push({ type: "guardbreak", side: target.side });
    } else {
      // Finishers sting a little through a block, but cannot finish a round.
      if (blow.finisher) target.hp = Math.max(Math.min(1, target.hp), target.hp - blow.damage * 0.15);
      setState(target, "blockstun", blow.heavy ? 17 : 13);
      m.events.push({ type: "block", side: target.side, ...at });
    }
    return false;
  }

  // Being hit ends the dizzy spell, so the guard comes back just as it does when the spell wears off.
  if (target.state === "dizzy") target.guard = MAX_GUARD;
  attacker.combo++;
  // Long combos hurt less per hit so one mistake never costs the whole round.
  const scale = Math.max(0.35, 1 - (attacker.combo - 1) * 0.1);
  // Throws cost the same whoever does them.
  const damage = Math.min(target.hp, blow.damage * (blow.grab ? 1 : attacker.spec.power) * scale);
  target.hp -= damage;
  if (target.hp < 0.01) target.hp = 0;
  attacker.meter = Math.min(MAX_METER, attacker.meter + (blow.finisher ? 0 : damage * 1.5));
  target.meter = Math.min(MAX_METER, target.meter + damage * 1.1);
  attacker.stats.hits++;
  attacker.stats.damage += damage;
  attacker.stats.bestCombo = Math.max(attacker.stats.bestCombo, attacker.combo);
  target.hurtHigh = !target.hurtHigh;

  const finished = target.hp <= 0;
  if (finished && blow.finisher) target.servedBy = attacker.spec.id;
  const airborne = target.y > 0 || target.state === "launched";
  target.vx = px * blow.push;
  target.vz = pz * blow.push;
  forget(target);
  if (airborne || blow.launch > 0 || finished) {
    target.juggle++;
    const lift = airborne ? Math.max(0.075, 0.105 - target.juggle * 0.008) : Math.max(blow.launch, finished ? 0.12 : 0);
    target.vy = lift;
    target.y = Math.max(target.y, 0.02);
    if (finished) {
      target.vx = px * 0.09;
      target.vz = pz * 0.09;
    }
    setState(target, "launched");
  } else {
    setState(target, "hitstun", blow.hitstun);
  }

  m.hitstop = finished ? 16 : blow.heavy ? 7 : 4;
  m.events.push({ type: "hit", side: target.side, ...at, damage, heavy: blow.heavy, combo: attacker.combo });
  return true;
}

/** A block timed to the hit costs nothing. It also staggers the attacker, unless they threw something or it is a finisher. */
function parried(m: Match, attacker: Fighter, target: Fighter, blow: Blow, at: { x: number; y: number; z: number }): void {
  target.meter = Math.min(MAX_METER, target.meter + 10);
  target.stats.blocks++;
  target.vx = target.vz = 0;
  setState(target, "guard");
  m.hitstop = 10;
  m.events.push({ type: "parry", side: target.side, ...at });
  if (blow.finisher) return;
  forget(attacker);
  attacker.vx = attacker.vz = 0;
  if (attacker.y > 0) {
    // Knocked out of a jump attack.
    attacker.vy = 0.05;
    setState(attacker, "launched");
  } else setState(attacker, "hitstun", PARRY_STAGGER);
}

/** How close two fighters can get. One in the air can come closer. */
export function elbowRoom(a: Fighter, b: Fighter): number {
  return Math.abs(a.y - b.y) > 0.9 ? BODY_RADIUS : BODY_RADIUS * 2;
}

/** Keeps fighters apart, on the plate, and always on their own sides. */
function separate(m: Match): void {
  const [a, b] = m.fighters;
  const apart = elbowRoom(a, b);
  const overlap = apart - (b.x - a.x);
  if (overlap > 0) {
    a.x -= overlap / 2;
    b.x += overlap / 2;
  }
  a.x = Math.max(-ARENA_RADIUS, Math.min(ARENA_RADIUS - apart, a.x));
  b.x = Math.min(ARENA_RADIUS, Math.max(a.x + apart, b.x));
  a.x = Math.min(a.x, b.x - apart);
  a.z = b.z = 0;
}

function checkRoundOver(m: Match): void {
  const [a, b] = m.fighters;
  const aOut = a.hp <= 0;
  const bOut = b.hp <= 0;
  if (!aOut && !bOut && m.clock > 0) return;

  let winner: Side | null;
  if (aOut || bOut) {
    winner = aOut && bOut ? null : aOut ? 1 : 0;
    const loser = aOut ? a : b;
    m.events.push({ type: "ko", side: loser.side, perfect: winner !== null && m.fighters[winner].hp >= MAX_HP, served: loser.servedBy !== null });
  } else {
    winner = Math.abs(a.hp - b.hp) < 0.01 ? null : a.hp > b.hp ? 0 : 1;
    m.events.push({ type: "timeup" });
  }

  m.clock = Math.max(0, m.clock);
  m.roundWinner = winner;
  m.projectiles = [];
  m.waves = [];
  if (winner !== null) m.wins[winner]++;
  m.events.push({ type: "roundEnd", winner });
  enterPhase(m, "roundEnd");
}

/** Once a round is over: who has won the whole match, null for a draw, or undefined if there is another round to come. */
export function matchWinner(m: Match): Side | null | undefined {
  const [a, b] = m.wins;
  if (Math.max(a, b) < WINS_NEEDED && m.round < MAX_ROUNDS) return undefined;
  return a === b ? null : a > b ? 0 : 1;
}

function nextRound(m: Match): void {
  const winner = matchWinner(m);
  if (winner !== undefined) {
    m.winner = winner;
    for (const f of m.fighters) if (f.side === m.winner) setState(f, "win");
    m.events.push({ type: "matchEnd", winner: m.winner });
    enterPhase(m, "matchEnd");
    return;
  }
  m.round++;
  m.roundWinner = null;
  m.clock = ROUND_SECONDS * FPS;
  m.projectiles = [];
  m.waves = [];
  for (const f of m.fighters) resetForRound(f);
  enterPhase(m, "intro");
  m.t = ENTRANCE_FRAMES;
  m.events.push({ type: "round", round: m.round });
}

export type { GameEvent };
