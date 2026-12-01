/* Clears the page for the next visitor after a while without a touch. Shortly before, it warns
   ("Are you still there?") with a countdown; a touch anywhere keeps the visitor where they are. */

export interface IdleHooks {
  warn(secondsLeft: number): void; // called once a second during the countdown
  calm(): void; // a touch during the countdown: hide the warning
  clear(): void; // time is up
}

const ACTIVITY = ['pointerdown', 'keydown', 'input', 'wheel', 'touchstart'] as const;

export class Idle {
  private quiet?: ReturnType<typeof setTimeout>;
  private tick?: ReturnType<typeof setInterval>;
  private warning = false;
  private limit = 0;
  private warnFor = 0;
  private readonly onActivity = () => this.touched();

  constructor(private readonly target: EventTarget, private readonly hooks: IdleHooks) {
    for (const type of ACTIVITY) target.addEventListener(type, this.onActivity, { capture: true, passive: true });
  }

  /* Start (or restart) the clock: `limitMs` in all, the last `warnMs` of it with the warning. */
  arm(limitMs: number, warnMs: number): void {
    this.limit = limitMs;
    this.warnFor = Math.min(warnMs, limitMs);
    this.restart();
  }

  stop(): void {
    clearTimeout(this.quiet);
    clearInterval(this.tick);
    this.limit = 0;
    if (this.warning) { this.warning = false; this.hooks.calm(); }
  }

  /* Something the page knows is activity that it cannot see as a touch (e.g. news from Calendly's frame). */
  touched(): void {
    if (!this.limit) return;
    if (this.warning) { this.warning = false; this.hooks.calm(); }
    this.restart();
  }

  dispose(): void {
    this.stop();
    for (const type of ACTIVITY) this.target.removeEventListener(type, this.onActivity, { capture: true });
  }

  private restart(): void {
    clearTimeout(this.quiet);
    clearInterval(this.tick);
    this.quiet = setTimeout(() => this.beginWarning(), this.limit - this.warnFor);
  }

  private beginWarning(): void {
    let left = Math.round(this.warnFor / 1000);
    if (left <= 0) { this.finish(); return; }
    this.warning = true;
    this.hooks.warn(left);
    this.tick = setInterval(() => {
      left -= 1;
      if (left <= 0) this.finish();
      else this.hooks.warn(left);
    }, 1000);
  }

  private finish(): void {
    clearInterval(this.tick);
    this.warning = false;
    this.limit = 0;
    this.hooks.clear();
  }
}
