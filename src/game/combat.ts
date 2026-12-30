import { BODY_RADIUS, MAX_GUARD, MAX_METER } from "./rules.ts";
import { rivalOf } from "./sides.ts";
import type { Height } from "./moves.ts";
import type { Fighter, Match, Side, StateName } from "./types.ts";

const MAX_JUGGLE = 5;
/** How long an attacker staggers after being parried. */
const PARRY_STAGGER = 30;
/** Extra frames of flinching for anyone hit during an attack of their own, except by a jump attack. */
export const COUNTER_FLINCH = 10;
/** Standing still softens middle attacks without pressing block: the share of damage and of flinching that still gets through. */
export const SOFT_DAMAGE = 0.6;
export const SOFT_FLINCH = 0.7;

export function setState(f: Fighter, state: StateName, stun = 0): void {
  f.state = state;
  f.t = 0;
  f.stun = stun;
  if (state !== "attack") f.move = null;
}

export function other(m: Match, side: Side): Fighter {
  return m.fighters[rivalOf(side)];
}

export function canAct(f: Fighter): boolean {
  return f.state === "idle" || f.state === "walk" || f.state === "guard" || f.state === "crouch";
}

export function ducking(f: Fighter): boolean {
  return f.state === "crouch" || (f.state === "attack" && f.move === "low");
}

/** Drops everything pressed ahead of time. */
export function forget(f: Fighter): void {
  f.buffer = null;
  f.tap = f.dash = 0;
}

export function face(m: Match, f: Fighter): void {
  const o = other(m, f.side);
  const dx = o.x - f.x;
  const dz = o.z - f.z;
  const d = Math.hypot(dx, dz) || 1;
  f.hx = dx / d;
  f.hz = dz / d;
}

export function inReach(m: Match, f: Fighter, range: number, width: number): boolean {
  const o = other(m, f.side);
  const dx = o.x - f.x;
  const dz = o.z - f.z;
  const ahead = dx * f.hx + dz * f.hz;
  const aside = Math.abs(dx * f.hz - dz * f.hx);
  return ahead > -0.2 && ahead <= range + BODY_RADIUS * 0.5 && aside <= width && o.y < 2.1;
}

type Blow = {
  damage: number;
  hitstun: number;
  push: number;
  launch: number;
  heavy: boolean;
  /** Only a fighter's ordinary attacks have one. */
  height?: Height;
  finisher?: boolean;
  /** Blocking does not help against a throw. */
  grab?: boolean;
  /** Where the blow came from, when it is not the attacker's own body. */
  from?: { x: number; z: number };
};

export function isOpen(f: Fighter): boolean {
  return f.state !== "down" && f.state !== "getup" && f.state !== "ko" && f.state !== "win";
}

/** Applies a blow to the other fighter. Returns true if it landed unblocked. */
export function strike(m: Match, attacker: Fighter, blow: Blow): boolean {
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
  // Read before the blow changes what they are doing.
  // Jump attacks stun for long enough already. Any longer and jumping in over and over would win.
  const countered = target.state === "attack" && attacker.move !== "air";
  const softened = target.state === "idle" && blow.height === "mid";
  attacker.combo++;
  // Long combos hurt less per hit so one mistake never costs the whole round.
  const scale = Math.max(0.35, 1 - (attacker.combo - 1) * 0.1);
  // Throws cost the same whoever does them.
  const damage = Math.min(target.hp, blow.damage * (blow.grab ? 1 : attacker.spec.power) * (softened ? SOFT_DAMAGE : 1) * scale);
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
    setState(target, "hitstun", Math.round(blow.hitstun * (softened ? SOFT_FLINCH : 1)) + (countered ? COUNTER_FLINCH : 0));
  }

  m.hitstop = finished ? 16 : blow.heavy ? 7 : 4;
  m.events.push({ type: "hit", side: target.side, ...at, damage, heavy: blow.heavy, combo: attacker.combo, counter: countered && target.state === "hitstun", softened });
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
