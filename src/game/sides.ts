import type { Side } from "./types.ts";

export const sides = [0, 1] as const;
export const rivalOf = (side: Side): Side => (side === 0 ? 1 : 0);
