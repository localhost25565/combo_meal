import type { Fighter, Input, Match, Side } from "./types.ts";
import { kits } from "./moves.ts";
import { MAX_METER, canAct, noInput } from "./sim.ts";

export type Brain = {
  /** 0 is a pushover, 1 is hard. */
  skill: number;
  plan: Input[];
  hold: Input;
  think: number;
  /** Set for bots that learn what the opponent keeps doing and answer it. */
  reads: Reads | null;
};

type Reads = {
  /** The kinds of attack the opponent used lately, newest last. */
  habits: string[];
  /** The kind of attack being watched, and its age when last seen. */
  kind: string;
  age: number;
  /** Frames until the bot reacts to that attack. Below 0 it did not notice. */
  react: number;
  /** Whether to come out of the current stun with the right answer. Null until decided. */
  ready: boolean | null;
};

const MEMORY = 6;

export function createBrain(skill = 0.45, reads = false): Brain {
  return { skill, plan: [], hold: noInput, think: 0, reads: reads ? { habits: [], kind: "", age: 0, react: -1, ready: null } : null };
}

/** Groups attacks the way a person would: "keeps punching", "keeps jumping in". */
function kindOf(f: Fighter): string {
  if (f.state === "jump" || f.move === "air") return "jump";
  if (f.state !== "attack" || !f.move) return "";
  return f.move.startsWith("p") ? "punch" : f.move;
}

/** The attack they lean on, and how much: 0 when they mix it up, 1 when they only ever do one thing. */
function favourite(habits: string[]): { kind: string; lean: number } {
  let kind = "";
  let most = 0;
  for (const h of habits) {
    const count = habits.filter((other) => other === h).length;
    if (count > most) [kind, most] = [h, count];
  }
  return { kind, lean: habits.length < 4 ? 0 : Math.max(0, (most / habits.length - 0.4) / 0.6) };
}

/** Hits back with something that beats this kind of attack. */
function answer(brain: Brain, me: Fighter, kind: string): Input {
  const duck = { ...noInput, y: -1 };
  // Punches fly over a trip, and a launcher reaches people who are ducking. With a full bar kick is the finisher.
  if (kind === "punch" && me.meter < MAX_METER) {
    brain.plan = [...hold({ ...duck, kick: true }, 2), ...hold(duck, 6)];
    return duck;
  }
  if (kind === "low" || kind === "punch") {
    press(brain, ["punch", "punch", "punch"]);
    brain.plan = [...hold({ ...duck, punch: true }, 2), ...hold(noInput, 14), ...brain.plan];
    return duck;
  }
  return press(brain, ["punch", "punch", "kick", "punch"]);
}

/** Reacts to what the opponent is doing, at human speed. Returns null to carry on as normal. */
function read(brain: Brain, reads: Reads, me: Fighter, foe: Fighter, distance: number, random: () => number): Input | null {
  const block = { ...noInput, block: true };
  const kind = kindOf(foe);
  const fresh = kind !== "" && (kind !== reads.kind || foe.t < reads.age) && !(kind === "jump" && reads.kind === "jump" && foe.state === "attack");
  reads.kind = kind;
  reads.age = foe.t;
  if (kind === "") reads.react = -1;
  if (fresh) {
    reads.habits.push(kind);
    if (reads.habits.length > MEMORY) reads.habits.shift();
  }
  const habit = favourite(reads.habits);
  const sharp = Math.min(0.95, brain.skill * 0.5 + habit.lean * (0.3 + brain.skill * 0.5));
  if (fresh) reads.react = random() < sharp ? Math.round(20 - brain.skill * 10 + random() * 4) : -1;

  if (!canAct(me)) {
    if (me.state === "attack" || me.state === "jump") return null;
    // Knocked about: forget the plan, and decide once whether to come out of it swinging.
    reads.ready ??= random() < sharp;
    brain.plan = [];
    brain.think = 0;
    brain.hold = reads.ready ? block : noInput;
    return brain.hold;
  }

  if (reads.ready !== null) {
    const ready = reads.ready;
    reads.ready = null;
    if (ready && distance < 2.3) return answer(brain, me, kind || habit.kind);
  }
  if (brain.plan.length > 0) return null;

  // A parry left them reeling.
  if (foe.state === "hitstun" && me.state === "guard" && distance < 1.7) return press(brain, ["punch", "punch", "kick", "punch"]);

  if (reads.react > 0) reads.react--;
  if (reads.react === 0 && distance < 2.6) {
    reads.react = -1;
    if (kind === "punch") return answer(brain, me, kind);
    brain.hold = block;
    brain.think = 16;
    return block;
  }

  // They keep doing the same thing, so be ready for it before it starts.
  if (brain.think <= 1 && distance < 2.4 && random() < habit.lean * sharp) {
    if (habit.kind === "punch") return answer(brain, me, habit.kind);
    if (me.guard > 45) {
      brain.hold = block;
      brain.think = 20;
      return block;
    }
  }
  return null;
}

/** Picks the CPU's input for this frame. `random` returns 0 to 1. */
export function think(m: Match, side: Side, brain: Brain, random: () => number): Input {
  if (m.phase !== "fight") {
    brain.plan = [];
    return noInput;
  }
  const me = m.fighters[side];
  const foe = m.fighters[side === 0 ? 1 : 0];
  const forward = side === 0 ? 1 : -1;
  const distance = Math.hypot(foe.x - me.x, foe.z - me.z);
  const reaction = brain.reads && read(brain, brain.reads, me, foe, distance, random);
  if (reaction) return reaction;
  const queued = brain.plan.shift();
  if (queued) return queued;
  if (--brain.think > 0) return brain.hold;

  const reach = 1.35 * me.spec.reach;
  brain.think = Math.round(16 - brain.skill * 9 + random() * 10);
  brain.hold = noInput;
  if (!canAct(me)) return noInput;

  // Something is coming at us: mostly block, sometimes duck or jump.
  const thrown = m.projectiles.some((p) => p.owner !== side) || m.waves.some((w) => w.owner !== side);
  if ((thrown || (foe.state === "attack" && distance < 2.6)) && random() < 0.25 + brain.skill * 0.55) {
    const roll = random();
    brain.think = 18;
    brain.hold = roll < 0.65 ? { ...noInput, block: true } : { ...noInput, y: roll < 0.85 ? -1 : 1 };
    return brain.hold;
  }

  if (me.meter >= MAX_METER && random() < 0.3 + brain.skill * 0.4) {
    const wanted = { fries: 4.5, lob: 4, slam: 2.8, bounce: 2.8, rush: 2.8, beats: 2, swirl: 1.7, boomerang: 3.2, stream: 4.5, roll: 3.2 }[me.spec.finisher.kind];
    if (distance < wanted) return { ...noInput, kick: true };
  }

  if (distance > reach + 0.15) {
    if (random() < 0.1 && distance < 3.2) {
      brain.plan = [...hold({ ...noInput, x: forward, y: 1 }, 3), ...hold(noInput, 17), ...hold({ ...noInput, kick: me.meter < MAX_METER, punch: me.meter >= MAX_METER }, 2)];
      return { ...noInput, x: forward, y: 1 };
    }
    // Far enough away that a dash ends in range.
    if (distance > reach + 0.8 && random() < 0.08 + brain.skill * 0.12) return dash(brain, forward);
    brain.hold = { ...noInput, x: forward };
    brain.think = Math.min(brain.think, 10);
    return brain.hold;
  }

  // Someone hiding behind a block gets thrown.
  if (foe.state === "guard" && random() < 0.15 + brain.skill * 0.4) {
    const grab = { ...noInput, block: true, punch: true };
    brain.plan = [grab];
    return grab;
  }

  const roll = random();
  if (roll < 0.14 - brain.skill * 0.08) return noInput;
  if (roll < 0.2) {
    brain.hold = { ...noInput, block: true };
    return brain.hold;
  }
  if (roll < 0.26) {
    if (random() < 0.3) return dash(brain, -forward);
    brain.hold = { ...noInput, x: -forward };
    return brain.hold;
  }
  if (roll < 0.38) return press(brain, ["kick"]);
  if (roll < 0.46) {
    const duck = { ...noInput, y: -1 };
    brain.plan = [...hold(duck, 3), ...hold({ ...duck, kick: true }, 2), ...hold(duck, 6)];
    return duck;
  }
  const combo = kits[me.spec.id].combo;
  if (roll < 0.62) return press(brain, ["punch", "punch"]);
  if (roll < 0.78) return press(brain, combo.map(() => "punch"));
  return press(brain, random() < brain.skill ? ["punch", "punch", "kick", "punch", "punch"] : ["punch", "punch", "kick"]);
}

const hold = (input: Input, frames: number): Input[] => Array.from({ length: frames }, () => input);

/** Taps a direction twice, as a person would. */
function dash(brain: Brain, x: number): Input {
  const way = { ...noInput, x };
  brain.plan = [...hold(way, 3), ...hold(noInput, 3), ...hold(way, 2)];
  return noInput;
}

/** Queues button taps with gaps, the way a person would mash out a string. */
function press(brain: Brain, buttons: ("punch" | "kick")[]): Input {
  brain.plan = buttons.flatMap((b) => [
    { ...noInput, [b]: true },
    { ...noInput, [b]: true },
    ...Array.from({ length: 11 }, () => noInput),
  ]);
  return brain.plan.shift() ?? noInput;
}
