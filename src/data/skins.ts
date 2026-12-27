import type { FighterId, FighterSpec, Match, Side } from "../game/types.ts";

export type Paint = Record<string, string>;

export type Skin = {
  /** Shown over the health bar of whoever wears it. */
  name: string;
  /** What the usual flavor is called, when it is more than the fighter's own name. */
  usual?: string;
  /** Colors from the usual look, and what each becomes. */
  paint: Paint;
};

/** A second flavor of every fighter. */
export const skins: Record<FighterId, Skin> = {
  stack: {
    // Its bacon is modelled with the burger and only shows in this flavor.
    name: "Bacon Burger",
    usual: "Cheese Burger",
    paint: { "#e0a04c": "#c8743a", "#2f7fd6": "#d2382f", "#1f56a0": "#8f1f2b" },
  },
  crinkle: {
    // Every fry is modelled in both cuts, and this flavor swaps one for the other.
    name: "Crinkle Cut Fries",
    usual: "Straight Cut Fries",
    paint: { "#ffd15c": "#f7a531", "#f7b733": "#e0821f", "#e0394a": "#ffdc26", "#b3202f": "#d9a406", "#d3202f": "#fff3da" },
  },
  frank: {
    // The batter is modelled with the sausage and only shows in this flavor.
    name: "Corn Dog",
    usual: "Hot Dog",
    paint: { "#d0503a": "#cf8630", "#8f2a1e": "#a8641f", "#3b4fa8": "#c9302c" },
  },
  pao: {
    // The filling is modelled with the bun and only shows in this flavor.
    name: "Asado Siopao",
    paint: { "#f0567c": "#8e1f22", "#e6cfa9": "#a83a22", "#ffb3c4": "#f0a08a" },
  },
  dina: {
    name: "Spicy Chicken",
    paint: { "#d98a35": "#c9341f", "#f0b45a": "#ec6a35", "#b86a24": "#8a1f14", "#3f7fe0": "#ffce2e", "#2b57a8": "#3a3340", "#8fe3ff": "#ffce2e" },
  },
  kwek: {
    // A different street food altogether, with its own model. The paint is for its crumbs.
    name: "Isaw",
    usual: "Kwek-Kwek",
    paint: { "#f58220": "#dd9455", "#ffab45": "#7a3b1a", "#e0394a": "#d3203f", "#ffd23f": "#f3dcae" },
  },
  cone: {
    name: "Matcha Ice Cream",
    usual: "Strawberry Ice Cream",
    paint: { "#ff9dbd": "#a3c65c", "#6d3a24": "#3f6b35", "#35b8cf": "#4f7f34", "#8d5be0": "#3f6b35" },
  },
  pizza: {
    // Its pineapple is modelled with the pizza and only shows in this flavor.
    name: "Hawaiian Pizza",
    paint: { "#ffcf4a": "#ffedb8", "#d9412b": "#f58a9b", "#3f9a4a": "#1fa58a" },
  },
  boba: {
    name: "Taro Milk Tea",
    paint: { "#dcae80": "#b79be0", "#c99566": "#a184d0", "#d9a877": "#b79be0", "#7a4ed1": "#2f9e8a", "#ff5c8a": "#ffce2e" },
  },
  donut: {
    name: "Chocolate Donut",
    usual: "Vanilla Donut",
    paint: { "#fff0d2": "#66351f", "#d08a3c": "#d9a05c", "#b8732c": "#9a5a2a", "#8a4d26": "#4a2616" },
  },
};

/** What a flavor of this fighter is called. */
export function flavorName({ id, name }: FighterSpec, second: boolean): string {
  return second ? skins[id].name : (skins[id].usual ?? name);
}

/** Who wears a second flavor, given what each side asked for. The same fighter never meets itself in the same flavor: player two wears the other one. */
export function settleFlavors(a: FighterId, b: FighterId, [one, two]: [boolean, boolean]): [boolean, boolean] {
  return [one, a === b ? !one : two];
}

/** What this side wears over the usual look, or null for the usual flavor. */
export function skinFor(match: Match, side: Side): Skin | null {
  return match.seconds[side] ? skins[match.fighters[side].spec.id] : null;
}

/** The dish to name over a health bar. */
export function dishName(match: Match, side: Side): string {
  return flavorName(match.fighters[side].spec, match.seconds[side]);
}
