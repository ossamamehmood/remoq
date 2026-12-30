// Allow brief bursts after idle time, without increasing sustained image traffic.
// A negative balance delays the next capture, never input or session messages.
export class ImagePacing {
  private credit = 0;
  private quiet = 0;
  private activeUntil = 0;
  private last = 0;
  private checked = -Infinity;
  private bytesPerMs = 20;
  private get burst() {
    // Leave room for a final 42 KB image and session messages even at
    // the fastest advertised rate.
    return Math.min(42000, 62000 - this.bytesPerMs*1000);
  }
  setRate(now:number, rate:number) {
    if (!Number.isInteger(rate) || rate<1 || rate>40) return;
    this.refill(now);
    this.bytesPerMs=rate;
    this.credit=Math.min(this.credit,this.burst);
  }


  input(now: number) {
    this.activeUntil = now + 500;
  }

  private refill(now: number) {
    if (this.checked !== -Infinity) {
      this.credit = Math.min(
        this.burst,
        this.credit + (now - this.last) * this.bytesPerMs,
      );
    }
    this.last = now;
  }

  delay(now: number, patches = false) {
    this.refill(now);
    // During input, let the source and available byte credit set the cadence.
    const interval = now < this.activeUntil ? 0 : patches && this.quiet < 3 ? 0 : 200;
    return Math.max(
      0,
      this.checked + interval - now,
      -this.credit / this.bytesPerMs,
    );
  }

  record(now: number, bytes: number, patches = false) {
    // Let the initial reference image use the same one-frame burst as an
    // idle sender. Subsequent clicks cannot reset the budget.
    if (patches && this.checked === -Infinity) this.credit = this.burst;
    this.refill(now);
    this.quiet = bytes ? 0 : this.quiet + 1;
    this.checked = now;
    this.credit -= bytes;
  }
}
