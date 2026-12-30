import type { Fighter, FighterSpec, Input, Match, MoveButton, MoveId, Side, StateName } from "./types.ts";
import { canAct, ducking, face, forget, inReach, other, setState, strike } from "./combat.ts";
import { headStart, stepFinisher, stepShots, stepWaves } from "./finishers.ts";
import { type Move, moveFor, moveLength, nextMove, scaled } from "./moves.ts";
import { ARENA_RADIUS, BODY_RADIUS, FPS, MAX_GUARD, MAX_HP, MAX_METER, MAX_ROUNDS, ROUND_SECONDS, WINS_NEEDED, noInput } from "./rules.ts";

export { canAct, ducking } from "./combat.ts";
export * from "./rules.ts";

/** Round one starts with both fighters making an entrance. Later rounds skip its first ENTRANCE_FRAMES. */
export const INTRO_FRAMES = 114;
export const FIGHT_CALL_FRAME = 90;
export const ENTRANCE_FRAMES = 30;
const ROUND_END_FRAMES = 140;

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
/** The world holds its breath while a finisher is announced. */
const FINISHER_PAUSE = 22;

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
  stepShots(m);
  stepWaves(m);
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
    if (launched) f.t = headStart(f.spec.finisher);
    m.hitstop = FINISHER_PAUSE;
    m.events.push({ type: "finisher", side: f.side });
  }
}

function updateAttack(m: Match, f: Fighter): void {
  if (!f.move) return setState(f, "idle");
  if (f.move === "finisher") {
    stepFinisher(m, f);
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
  strike(m, f, { damage: move.damage, hitstun: move.hitstun, push: move.push, launch: move.launch, heavy: move.heavy, height: move.height });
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
