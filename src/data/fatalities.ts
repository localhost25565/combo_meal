import type { FighterId, Match, Side } from "../game/types.ts";
import type { poses } from "../view/pose.ts";
import { skinFor } from "./skins.ts";

type PoseName = keyof typeof poses;

export type FatalityPlan = {
  /** Shown at the start, over "Finish your plate!", and at the end, over "Foodality!". */
  call: string;
  title: string;
  /** The winner's poses as they wind up and as they connect. */
  wind: PoseName;
  hit: PoseName;
  /** How far apart the two stand as it lands, in metres. */
  gap: number;
  /** Lettering for the blow, and for the dish landing. */
  blow: string;
  dish: string;
  /** The two poses they show off with at the end. */
  proud: [PoseName, PoseName];
};

/** What each fighter does to win a match. What they do with the loser in between is in view/trips.ts, and the dish that lands at the end in view/servings.ts. */
export const fatalities: Record<FighterId, FatalityPlan> = {
  stack: { call: "Fire up the grill!", title: "Extra patty", wind: "kneeWind", hit: "knee", gap: 1.15, blow: "Whomp!", dish: "Squish!", proud: ["strikeBothWind", "cheerB"] },
  crinkle: { call: "Needs more salt!", title: "Assault and seasoning", wind: "kickWind", hit: "roundhouse", gap: 1.2, blow: "Snap!", dish: "Crunch!", proud: ["leap", "crouch"] },
  frank: { call: "Turn up the heat!", title: "Wurst case scenario", wind: "crossWind", hit: "cross", gap: 1.4, blow: "Wham!", dish: "Splort!", proud: ["jab", "cross"] },
  pao: { call: "Bounce time!", title: "Bun voyage", wind: "bellyWind", hit: "belly", gap: 1, blow: "Boof!", dish: "Fwump!", proud: ["bellyWind", "belly"] },
  dina: { call: "Drum roll, please!", title: "Beat it", wind: "strikeBothWind", hit: "strikeBoth", gap: 1.35, blow: "Ba-dum!", dish: "Tsss!", proud: ["strikeLeft", "strikeRight"] },
  kwek: { call: "Time for a dip!", title: "Double dipped", wind: "headbuttWind", hit: "headbutt", gap: 1.15, blow: "Bonk!", dish: "Sploosh!", proud: ["headbuttWind", "cheerA"] },
  cone: { call: "Stay frosty!", title: "Brain freeze", wind: "backhandWind", hit: "backhand", gap: 1.2, blow: "Splat!", dish: "Brrr!", proud: ["twirl", "twirl"] },
  pizza: { call: "Roll out the dough!", title: "Thin crust", wind: "launchWind", hit: "launch", gap: 1.1, blow: "Kapow!", dish: "Ding!", proud: ["throwWind", "throwOut"] },
  boba: { call: "Grab a straw!", title: "Tapi-oh no", wind: "stompWind", hit: "stomp", gap: 1.25, blow: "Pop!", dish: "Plop!", proud: ["palmWind", "palm"] },
  donut: { call: "Fore!", title: "Hole in one", wind: "overheadWind", hit: "kick", gap: 1.25, blow: "Thwack!", dish: "Plonk!", proud: ["stompWind", "stomp"] },
};

/** Second flavors that serve a different dish, and need their own names. */
const seconds: Partial<Record<FighterId, Partial<FatalityPlan>>> = {
  kwek: { title: "Got the stick", dish: "Sizzle!" },
};

/** What this side does if they win, in the flavor they are wearing. */
export function fatalityOf(match: Match, side: Side): FatalityPlan {
  const { id } = match.fighters[side].spec;
  return { ...fatalities[id], ...(skinFor(match, side) ? seconds[id] : null) };
}
