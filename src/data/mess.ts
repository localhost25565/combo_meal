import type { FighterId, Match, Side } from "../game/types.ts";
import { skinFor } from "./skins.ts";

/** What comes off a fighter when they are hit. */
export type Mess = {
  crumbs: string[];
  /** Width, height and depth of one crumb. Fries break into sticks and lettuce into flat bits. */
  shape: [number, number, number];
  /** Drips that leave a stain on the plate, for the usual flavor and the second. */
  sauce: [string, string];
};

export const messes: Record<FighterId, Mess> = {
  stack: { crumbs: ["#e0a04c", "#7ccf4a", "#ffc93c", "#6d3a24"], shape: [1.5, 0.4, 1.3], sauce: ["#d3202f", "#7a2a17"] },
  crinkle: { crumbs: ["#ffd15c", "#f7b733", "#ffd15c", "#e0394a"], shape: [0.6, 0.6, 2.4], sauce: ["#d3202f", "#ffb81f"] },
  frank: { crumbs: ["#d0503a", "#ffce2e", "#8f2a1e"], shape: [1, 0.8, 1.2], sauce: ["#ffc21f", "#d3202f"] },
  pao: { crumbs: ["#fff4e2", "#f0567c", "#e6cfa9"], shape: [1.3, 0.8, 1.2], sauce: ["#f0567c", "#8e1f22"] },
  dina: { crumbs: ["#d98a35", "#f0b45a", "#b86a24"], shape: [1.3, 0.6, 1.1], sauce: ["#a8641f", "#e0341f"] },
  kwek: { crumbs: ["#f58220", "#ffab45", "#ffffff", "#ffd23f"], shape: [1.2, 0.6, 1.1], sauce: ["#d9661a", "#7a3b1a"] },
  cone: { crumbs: ["#ff9dbd", "#fff3da", "#d9974a", "#6d3a24"], shape: [1.3, 0.5, 1.2], sauce: ["#ff8fb4", "#93b84a"] },
  pizza: { crumbs: ["#ffcf4a", "#d9412b", "#d9974a", "#3f9a4a"], shape: [1.3, 0.5, 1.2], sauce: ["#d9412b", "#d9412b"] },
  boba: { crumbs: ["#3a2130", "#d9a877", "#3a2130"], shape: [1, 1, 1], sauce: ["#c08a55", "#a184d0"] },
  donut: { crumbs: ["#d08a3c", "#fff0d2", "#b8732c"], shape: [1.1, 0.8, 1], sauce: ["#f2b45c", "#66351f"] },
};

/** The mess this side's fighter makes, in the flavor they are wearing. */
export function messOf(match: Match, side: Side): { crumbs: string[]; shape: Mess["shape"]; sauce: string } {
  const skin = skinFor(match, side);
  const { crumbs, shape, sauce } = messes[match.fighters[side].spec.id];
  return { crumbs: crumbs.map((color) => skin?.paint[color] ?? color), shape, sauce: sauce[skin ? 1 : 0] };
}
