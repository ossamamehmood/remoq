// Allow brief bursts after idle time, without increasing sustained image traffic.
// A negative balance delays the next capture, never input or session messages.
export class ImagePacing {
  private credit = 0;
  private activeUntil = 0;
  private last = 0;
  private checked = -Infinity;
  private static readonly bytesPerMs = 20;
  private static readonly burst = 42000;

  input(now: number) {
    this.activeUntil = now + 500;
  }

  private refill(now: number) {
    if (this.checked !== -Infinity) {
      this.credit = Math.min(
        ImagePacing.burst,
        this.credit + (now - this.last) * ImagePacing.bytesPerMs,
      );
    }
    this.last = now;
  }

  delay(now: number) {
    this.refill(now);
    // During input, let the source and available byte credit set the cadence.
    const interval = now < this.activeUntil ? 0 : 200;
    return Math.max(
      0,
      this.checked + interval - now,
      -this.credit / ImagePacing.bytesPerMs,
    );
  }

  record(now: number, bytes: number) {
    this.refill(now);
    this.checked = now;
    this.credit -= bytes;
  }
}
