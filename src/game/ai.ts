import type { Input, Match, Side } from "./types.ts";
import { kits } from "./moves.ts";
import { MAX_METER, canAct, noInput } from "./sim.ts";

export type Brain = {
  /** 0 is a pushover, 1 is hard. */
  skill: number;
  plan: Input[];
  hold: Input;
  think: number;
};

export function createBrain(skill = 0.45): Brain {
  return { skill, plan: [], hold: noInput, think: 0 };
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
  const queued = brain.plan.shift();
  if (queued) return queued;
  if (--brain.think > 0) return brain.hold;

  const distance = Math.hypot(foe.x - me.x, foe.z - me.z);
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
    const wanted = { ice: 4.5, fries: 4.5, lob: 4, slam: 2.8, bounce: 2.8, rush: 2.8, beats: 2, flurry: 1.5, swirl: 1.7, boomerang: 3.2, stream: 4.5, reel: 4, roll: 3.2, drill: 2.6 }[me.spec.finisher.kind];
    if (distance < wanted) return { ...noInput, kick: true };
  }

  if (distance > reach + 0.15) {
    if (random() < 0.1 && distance < 3.2) {
      brain.plan = [...hold({ ...noInput, x: forward, y: 1 }, 3), ...hold(noInput, 17), ...hold({ ...noInput, kick: me.meter < MAX_METER, punch: me.meter >= MAX_METER }, 2)];
      return { ...noInput, x: forward, y: 1 };
    }
    brain.hold = { ...noInput, x: forward };
    brain.think = Math.min(brain.think, 10);
    return brain.hold;
  }

  const roll = random();
  if (roll < 0.14 - brain.skill * 0.08) return noInput;
  if (roll < 0.2) {
    brain.hold = { ...noInput, block: true };
    return brain.hold;
  }
  if (roll < 0.26) {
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

/** Queues button taps with gaps, the way a person would mash out a string. */
function press(brain: Brain, buttons: ("punch" | "kick")[]): Input {
  brain.plan = buttons.flatMap((b) => [
    { ...noInput, [b]: true },
    { ...noInput, [b]: true },
    ...Array.from({ length: 11 }, () => noInput),
  ]);
  return brain.plan.shift() ?? noInput;
}
