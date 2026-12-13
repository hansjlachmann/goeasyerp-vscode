/** How long a publish has taken, so that a long build does not look stuck. */

/** A duration as minutes and seconds: "2:05". */
export function elapsed(milliseconds: number): string {
  const seconds = Math.floor(milliseconds / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Shows the current step with the time since the first one, renewed every second. */
export class TimedReport {
  private step = '';
  private started: number | undefined;
  private timer: NodeJS.Timeout | undefined;

  constructor(private readonly show: (message: string) => void) {}

  report(step: string): void {
    this.step = step;
    this.started ??= Date.now();
    this.timer ??= setInterval(() => this.render(), 1000);
    this.render();
  }

  /** The time taken so far. */
  get time(): string {
    return elapsed(this.started === undefined ? 0 : Date.now() - this.started);
  }

  stop(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  private render(): void {
    this.show(`${this.step} · ${this.time}`);
  }
}
