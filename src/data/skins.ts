import type { FighterId, Match, Side } from "../game/types.ts";

export type Paint = Record<string, string>;

export type Skin = {
  /** Shown over player two's health bar. */
  name: string;
  /** What player one is called next to them, when the usual name would not tell the two apart. */
  usual?: string;
  /** Colors from the usual look, and what each becomes. */
  paint: Paint;
};

/** A second flavor of every fighter, worn by player two when both players pick the same one. */
export const skins: Record<FighterId, Skin> = {
  stack: {
    // Its bacon is modelled with the burger and only shows in this flavor.
    name: "Bacon Burger",
    usual: "Cheese Burger",
    paint: { "#e0a04c": "#c8743a", "#1f8a74": "#d2382f", "#17695a": "#8f1f2b" },
  },
  crinkle: {
    // Every fry is modelled in both cuts, and this flavor swaps one for the other.
    name: "Crinkle Cut Fries",
    usual: "Straight Cut Fries",
    paint: { "#ffd15c": "#ffbe3d", "#f7b733": "#ee9a2b", "#e0394a": "#128f80", "#b3202f": "#0b665c", "#d3202f": "#fff3da" },
  },
  frank: {
    // The batter is modelled with the sausage and only shows in this flavor.
    name: "Corn Dog",
    usual: "Hot Dog",
    paint: { "#d0503a": "#cf8630", "#8f2a1e": "#a8641f", "#3b4fa8": "#c9302c" },
  },
  hala: {
    name: "Mango Halo-Halo",
    paint: { "#8d5be0": "#ff9a2e", "#ff7aa2": "#ffd75a", "#3fb768": "#fff3da", "#eefaff": "#ffe08a", "#7a4ed1": "#e8702a", "#5a34a8": "#8a3d12" },
  },
  lakan: {
    name: "Fresh Lumpia",
    paint: { "#e3ab4f": "#f6ecd2", "#b87a2b": "#cdb483", "#d99a3c": "#f0deb0", "#a4651f": "#b98a4a", "#2c7a4b": "#a83a2a" },
  },
  pao: {
    name: "Ube Siopao",
    paint: { "#fff4e2": "#b79be8", "#f0567c": "#5b35a8", "#e6cfa9": "#8e6fcb", "#ffb3c4": "#e58fd0" },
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
    paint: { "#ff9dbd": "#a3c65c", "#6d3a24": "#3f6b35", "#35b8cf": "#4f7f34" },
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
  lechon: {
    name: "Lechon de Leche",
    paint: { "#c4532a": "#e3a24a", "#8a2f16": "#a8602a", "#e8843f": "#f3c277", "#f5a362": "#ffe2a6", "#d3203f": "#8ecf3f" },
  },
};

const sameFighter = (match: Match) => match.fighters[0].spec.id === match.fighters[1].spec.id;

/** Player two's second flavor when both picked the same fighter. Both players' screens agree on who wears it. */
export function skinFor(match: Match, side: Side): Skin | null {
  return side === 1 && sameFighter(match) ? skins[match.fighters[1].spec.id] : null;
}

/** The dish to name over a health bar. */
export function dishName(match: Match, side: Side): string {
  const { spec } = match.fighters[side];
  if (!sameFighter(match)) return spec.name;
  return side === 1 ? skins[spec.id].name : (skins[spec.id].usual ?? spec.name);
}
