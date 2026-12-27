export const LOBBY_FPS = 30;
export const DEFAULT_BATTLE_FPS = 60;
// Zero lets the browser deliver every available animation frame.
export const BATTLE_FPS_OPTIONS = Object.freeze([30, 60, 90, 120, 0]);

export function battleFrameLimit(value) {
  const fps = typeof value === 'string' && value.trim() ? Number(value) : value;
  return BATTLE_FPS_OPTIONS.includes(fps) ? fps : DEFAULT_BATTLE_FPS;
}

// Keep deadlines on a fixed timeline. Starting each interval at the most
// recent draw would turn 90 FPS on a 120 Hz display into just 60 FPS.
export class FramePacer {
  constructor(limit) {
    this.limit = limit;
    this.interval = limit ? 1000 / limit : 0;
    this.reset();
  }
  reset() { this.next = null; }
  shouldRender(now) {
    if (!this.interval || !Number.isFinite(now)) return true;
    // Allow small variations in RAF timestamps at the refresh boundary.
    if (this.next !== null && now + 1.5 < this.next) return false;
    // Do not try to render missed frames after a stall or tab suspension.
    if (this.next === null || now - this.next >= this.interval) this.next = now;
    this.next += this.interval;
    return true;
  }
}
