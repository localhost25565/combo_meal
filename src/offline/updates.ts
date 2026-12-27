import { version } from "../app/version.ts";

/** Milliseconds to wait for a new version before loading the page anew without it. */
const PATIENCE = 8000;
/** Milliseconds between looks for a new version, for a game that is left open on a phone. */
const EVERY = 30 * 60 * 1000;

/**
 * Keeps the whole game in the browser, so that it opens at once and without a connection. A new version is fetched in the
 * background, and is used from the next time the page loads.
 */
export class Updates {
  /** Whether a newer version than this one is waiting. */
  ready = false;
  /** Called once when it is. */
  onReady: () => void = () => {};
  private registration: ServiceWorkerRegistration | null = null;
  private checkedAt = 0;

  constructor() {
    // While developing, pages have to be fresh.
    if (version === "dev" || !("serviceWorker" in navigator)) return;
    const { serviceWorker } = navigator;
    // The first one ever only takes over the page that is already up to date.
    let first = !serviceWorker.controller;
    serviceWorker.addEventListener("controllerchange", () => {
      if (first) first = false;
      else {
        this.ready = true;
        this.onReady();
      }
    });
    this.checkedAt = performance.now();
    serviceWorker.register("/sw.js").then((registration) => { this.registration = registration; }, () => {
      // Some browsers forbid this in private windows. The game then needs a connection to open, as any page does.
    });
  }

  /** Looks for a new version, if that was a while ago. */
  check(): void {
    if (performance.now() - this.checkedAt < EVERY) return;
    this.checkedAt = performance.now();
    this.registration?.update().catch(() => {});
  }

  /** Starts the new version. */
  apply(): void {
    location.reload();
  }

  /** The server has moved on, so gets its version and starts it. */
  async fetchNow(): Promise<void> {
    if (this.ready || !this.registration) return this.apply();
    this.onReady = () => this.apply();
    setTimeout(() => this.apply(), PATIENCE);
    await this.registration.update().catch(() => {});
  }
}
