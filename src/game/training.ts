import type { Action } from "../app/settings.ts";
import { kits } from "./moves.ts";
import { FPS, MAX_HP, MAX_METER, ROUND_SECONDS, canAct, createMatch, noInput, step } from "./sim.ts";
import type { FighterSpec, Input, Match, MoveId } from "./types.ts";

/** One part of a drill, and the keys that throw it. Keys in the same step are held together. */
export type DrillStep = { move: MoveId | "parry" | "dash" | "backdash"; keys: Action[]; /** Tap the key twice. */ twice?: true };
export type Drill = {
  name: string;
  hint: string;
  steps: DrillStep[];
  /** What the dummy has to do for this drill, whatever it is set to. */
  dummy?: DummyMode;
};

export const dummyModes = ["Stands still", "Ducks", "Jumps", "Blocks", "Attacks"] as const;
export type DummyMode = (typeof dummyModes)[number];

export type Training = {
  drills: Drill[];
  /** The drill being practised. */
  current: number;
  /** Drills landed so far. */
  done: Set<number>;
  dummy: DummyMode;
  /** The moves that have landed in this combo, in order. */
  landed: DrillStep["move"][];
  last: { hits: number; damage: number };
  /** The most damage one combo has done. */
  best: number;
  /** Frames left to hit with something for it to count as coming out of a dash. */
  dashing: number;
  /** Frames until the next drill comes up. 0 when nothing was just finished. */
  nextIn: number;
  plan: Input[];
  wait: number;
};

const PRAISE_FRAMES = 80;
const DASH_COUNTS_FOR = 45;
/** More than any single blow does, so nobody is ever knocked out. */
const SAFE_HP = 50;

const punch = (n: number): DrillStep => ({ move: `p${n}`, keys: ["punch"] });
const launch: DrillStep = { move: "launcher", keys: ["kick"] };
const finish: DrillStep = { move: "finisher", keys: ["kick"] };

export function drillsFor(spec: FighterSpec): Drill[] {
  const kit = kits[spec.id];
  return [
    { name: kit.comboName, hint: "Keep tapping punch.", steps: kit.combo.map((_, i) => punch(i)) },
    { name: "Kick", hint: "Reaches further than a punch, and hits people who duck.", steps: [{ move: "kick", keys: ["kick"] }] },
    { name: "Dash punch", hint: "Tap forward twice to dash in, then punch.", steps: [{ move: "dash", keys: ["right"], twice: true }, punch(0)] },
    { name: "Backdash", hint: "Tap back twice. You cannot block until it ends.", steps: [{ move: "backdash", keys: ["left"], twice: true }] },
    { name: "Trip", hint: "Goes under punches. Jumping beats it.", steps: [{ move: "low", keys: ["down", "kick"] }] },
    { name: "Jump attack", hint: "Jump toward them, then punch on the way down.", steps: [{ move: "air", keys: ["up", "punch"] }] },
    { name: "Launcher", hint: "Sends them up. Risky if they block it.", steps: [{ move: "launcher", keys: ["down", "punch"] }] },
    { name: "Combo launcher", hint: "Kick after a punch to launch.", steps: [punch(0), punch(1), launch] },
    { name: "Air combo", hint: "Launch them, then punch before they land.", steps: [punch(0), punch(1), launch, punch(0)] },
    { name: "Throw", hint: "Goes through a block. Get close first.", steps: [{ move: "throw", keys: ["block", "punch"] }], dummy: "Blocks" },
    { name: "Parry", hint: "Tap block just before a hit, then punch.", steps: [{ move: "parry", keys: ["block"] }, punch(0)], dummy: "Attacks" },
    { name: spec.finisherName, hint: "With a full bar, kick is your finisher.", steps: [finish] },
    { name: "Launcher to finisher", hint: "Kick the moment your launcher hits.", steps: [{ move: "launcher", keys: ["down", "punch"] }, finish] },
  ];
}

export function createTraining(spec: FighterSpec): Training {
  return {
    drills: drillsFor(spec), current: 0, done: new Set(), dummy: "Stands still", landed: [],
    last: { hits: 0, damage: 0 }, best: 0, dashing: 0, nextIn: 0, plan: [], wait: 0,
  };
}

/** A match with no intro, ready to go. */
export function createTrainingMatch(a: FighterSpec, b: FighterSpec, seconds?: [boolean, boolean]): Match {
  const m = createMatch(a, b, seconds);
  m.phase = "fight";
  m.events = [];
  return m;
}

/** Puts both fighters back in the middle. */
export function resetTraining(t: Training, m: Match): void {
  const { fighters } = createTrainingMatch(m.fighters[0].spec, m.fighters[1].spec);
  // Buttons still held down must not count as new presses.
  for (const f of fighters) f.prev = m.fighters[f.side].prev;
  Object.assign(m.fighters[0], fighters[0]);
  Object.assign(m.fighters[1], fighters[1]);
  m.projectiles = [];
  m.waves = [];
  m.hitstop = 0;
  t.landed = [];
  t.plan = [];
}

/** You and the dummy each change to your other flavor. */
export function swapFlavors(m: Match): void {
  m.seconds = [!m.seconds[0], !m.seconds[1]];
}

export function chooseDrill(t: Training, index: number): void {
  t.current = (index + t.drills.length) % t.drills.length;
  t.plan = [];
  t.wait = 40;
  t.landed = [];
  t.nextIn = 0;
}

export function nextDummy(t: Training): void {
  t.dummy = dummyModes[(dummyModes.indexOf(t.dummy) + 1) % dummyModes.length]!;
  t.plan = [];
  t.wait = 30;
}

/** What the dummy is doing now. */
export function dummyDoing(t: Training): DummyMode {
  return t.drills[t.current]!.dummy ?? t.dummy;
}

/** What has landed, as this drill sees it. Dashing in first is fine for the drills that do not ask for it. */
function landedFor(t: Training, drill: Drill): DrillStep["move"][] {
  return t.landed[0] === "dash" && drill.steps[0]!.move !== "dash" ? t.landed.slice(1) : t.landed;
}

/** How many steps of the current drill have landed. */
export function progress(t: Training): number {
  const drill = t.drills[t.current]!;
  const { steps } = drill;
  const landed = landedFor(t, drill);
  if (t.nextIn > 0) return steps.length;
  return landed.length <= steps.length && landed.every((move, i) => move === steps[i]!.move) ? landed.length : 0;
}

/** Advances training by one frame. Returns true when the current drill has just been landed. */
export function stepTraining(t: Training, m: Match, input: Input, random: () => number): boolean {
  const [me, dummy] = m.fighters;
  m.clock = ROUND_SECONDS * FPS;
  // A full bar turns kick into the finisher, so it is only full for the drills that want that.
  if (me.move !== "finisher") me.meter = t.drills[t.current]!.steps.some((s) => s.move === "finisher") ? MAX_METER : 0;
  dummy.meter = 0;
  for (const f of m.fighters) f.hp = canAct(f) ? MAX_HP : Math.max(SAFE_HP, f.hp);

  step(m, [input, dummyInput(t, m, random)]);

  let finished = false;
  const land = (move: DrillStep["move"]) => {
    t.landed.push(move);
    t.drills.forEach((drill, i) => {
      const landed = landedFor(t, drill);
      if (drill.steps.length !== landed.length || !drill.steps.every((s, at) => s.move === landed[at])) return;
      t.done.add(i);
      if (i === t.current && t.nextIn === 0) finished = true;
    });
  };
  if (t.dashing > 0) t.dashing--;
  for (const e of m.events) {
    if (e.type === "parry" && e.side === 0) t.landed = ["parry"];
    // Dashing after a parry or in the middle of a combo does not start anything new.
    if (e.type === "dash" && e.side === 0 && me.combo === 0 && t.landed[0] !== "parry") {
      t.landed = [];
      t.dashing = DASH_COUNTS_FOR;
      land(e.back ? "backdash" : "dash");
    }
    if (e.type !== "hit" || e.side !== 1) continue;
    if (e.combo === 1) {
      if (t.landed[0] !== "parry" && t.landed[0] !== "dash") t.landed = [];
      t.last = { hits: 0, damage: 0 };
    }
    t.last.hits = e.combo;
    t.last.damage += e.damage;
    t.best = Math.max(t.best, t.last.damage);
    // Thrown food can land after the throw is over.
    const move = me.move ?? "finisher";
    // Every hit of a finisher counts as the one move.
    if (move === "finisher" && t.landed.at(-1) === "finisher") continue;
    land(move);
  }
  // A parry counts for as long as it leaves the dummy open, and a dash for a moment.
  if (me.combo === 0 && !(t.landed[0] === "parry" && !canAct(dummy)) && !(t.landed[0] === "dash" && t.dashing > 0)) t.landed = [];

  if (finished) t.nextIn = PRAISE_FRAMES;
  else if (t.nextIn > 1) t.nextIn--;
  else if (t.nextIn === 1 && canAct(me) && canAct(dummy)) chooseDrill(t, nextUndone(t));
  return finished;
}

/** The next drill not landed yet, or simply the next one once they all are. */
function nextUndone(t: Training): number {
  for (let by = 1; by < t.drills.length; by++) {
    const i = (t.current + by) % t.drills.length;
    if (!t.done.has(i)) return i;
  }
  return t.current + 1;
}

const hold = (input: Input, frames: number): Input[] => Array.from({ length: frames }, () => input);

function dummyInput(t: Training, m: Match, random: () => number): Input {
  const [me, dummy] = m.fighters;
  switch (dummyDoing(t)) {
    case "Stands still": return noInput;
    case "Ducks": return { ...noInput, y: -1 };
    case "Jumps": return { ...noInput, y: m.t % 70 < 2 ? 1 : 0 };
    case "Blocks": return { ...noInput, block: true };
    case "Attacks": {
      if (!canAct(dummy) && dummy.state !== "attack") {
        t.plan = [];
        t.wait = 20;
        return noInput;
      }
      const queued = t.plan.shift();
      if (queued) return queued;
      if (t.wait > 0) {
        t.wait--;
        return noInput;
      }
      if (dummy.x - me.x > 1.4) return { ...noInput, x: -1 };
      // Long enough between attacks to block, hit back and get ready again.
      t.wait = 50 + Math.floor(random() * 40);
      const duck = { ...noInput, y: -1 };
      const tap = [...hold({ ...noInput, punch: true }, 2), ...hold(noInput, 11)];
      const attacks = [
        hold({ ...noInput, kick: true }, 2),
        [...hold(duck, 6), ...hold({ ...duck, kick: true }, 2), ...hold(duck, 4)],
        [...hold(duck, 6), ...hold({ ...duck, punch: true }, 2)],
        [...tap, ...tap, ...tap],
      ];
      t.plan = attacks[Math.floor(random() * attacks.length)]!;
      return t.plan.shift()!;
    }
  }
}
