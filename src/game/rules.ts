import type { Input } from "./types.ts";

export const FPS = 60;
export const ROUND_SECONDS = 30;
export const WINS_NEEDED = 2;
export const MAX_ROUNDS = 4;
export const ARENA_RADIUS = 5.6;
export const MAX_HP = 100;
export const MAX_METER = 100;
export const MAX_GUARD = 100;
/** How much room a body takes up, from its middle. */
export const BODY_RADIUS = 0.42;

export const noInput: Input = { x: 0, y: 0, block: false, punch: false, kick: false };
