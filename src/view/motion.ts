/** How much of the way to go in `dt` seconds, to close in on something as smoothly at any frame rate. */
export const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
