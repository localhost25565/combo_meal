import type { FighterId, Match } from "../game/types.ts";
import { skinFor } from "./skins.ts";

/** What the winner says at the bottom of the receipt. The loser reads it too, so keep it friendly. */
export const winLines: Record<FighterId, string[]> = {
  stack: ["You just got served.", "I relish every moment of this.", "The odds were stacked against you."],
  crinkle: ["Why so salty?", "You wanted a side. You got the main event.", "I'm a small order with a large attitude."],
  frank: ["Let me be frank. That was fun.", "And that was me on my wurst day.", "You never sausage a fight."],
  pao: ["Soft bun, hard landing.", "You look a little steamed.", "Next time, peel the paper off first."],
  dina: ["Winner, winner. You know the rest.", "You winged it. I practised.", "Thanks for keeping the beat."],
  kwek: ["No double dipping. Once was enough.", "Small egg, big trouble.", "The vinegar is for you. It cures sour faces."],
  cone: ["Chill. It's only a loss.", "You got licked.", "Revenge is served cold. So am I."],
  pizza: ["You wanted a piece of me. You got one.", "Delivered hot, in thirty seconds or less.", "Sorry, that was a bit cheesy."],
  boba: ["Shaken, not sorry.", "A pearl of wisdom: block next time.", "That was not your cup of tea."],
  donut: ["Donut feel bad about it.", "There was a hole in your defense. I'd know.", "That's just how I roll."],
};

/** For second flavors that are a different food, and need their own jokes. */
export const secondLines: Partial<Record<FighterId, string[]>> = {
  kwek: ["That took guts. I have plenty.", "Hot off the grill, and you're the one smoking.", "I had you on a stick."],
};

export const drawLines = ["Split the bill.", "Table for two, and nobody's paying.", "Same again?"];

/** Picked from how the match went, so both players read the same line. */
export function winLine(match: Match): string {
  const { winner, fighters } = match;
  const id = winner === null ? null : fighters[winner].spec.id;
  const lines = id === null || winner === null ? drawLines : (skinFor(match, winner) && secondLines[id]) || winLines[id];
  return lines[(fighters[0].stats.hits + fighters[1].stats.hits) % lines.length]!;
}
