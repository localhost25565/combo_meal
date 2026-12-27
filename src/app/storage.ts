/** What this browser remembers between visits. Some browsers forbid it, and then the game simply forgets. */
export const storage = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string): void {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Private windows and full disks. Nothing here is worth stopping the game for.
    }
  },
};
