// Allow brief bursts after idle time, without increasing sustained image traffic.
// A negative balance delays the next capture, never input or session messages.
export class ImagePacing {
  private credit = 0;
  private quiet = 0;
  private activeUntil = 0;
  // Spend at most 3 KiB early while repaying an image. Never extend the
  // original one-frame overdraft, even if input arrives continuously.
  private early = 0;
  private priorityUntil = 0;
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


  get motionBitrate() {
    // Stable steps avoid restarting the encoder on every server hint.
    if (this.bytesPerMs >= 20) return 160000;
    if (this.bytesPerMs >= 12) return 96000;
    if (this.bytesPerMs >= 7) return 56000;
    return 32000;
  }

  input(now: number, priority = false) {
    if (priority) this.priorityUntil = now + 500;
    this.activeUntil = now + 500;
  }

  private refill(now: number) {
    if (this.checked !== -Infinity) {
      this.credit = Math.min(
        this.burst,
        this.credit + (now - this.last) * this.bytesPerMs,
      );
    }
    if (this.credit >= 0) this.early = 0;
    this.last = now;
  }

  // undefined checks capture eligibility. Recheck with the actual encrypted
  // size before sending so a large scene change cannot take the fast path.
  delay(now: number, patches = false, size?: number) {
    this.refill(now);
    // During input, let the source and available byte credit set the cadence.
    const interval = now < this.activeUntil ? 0 : patches && this.quiet < 3 ? 0 : 200;
    const bytes = size ?? 1;
    if (patches && now < this.priorityUntil && this.early + bytes <= 3072) {
      const wait = Math.max(0, (bytes - 42018 - this.credit) / this.bytesPerMs);
      if (now + wait < this.priorityUntil) return wait;
    }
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
    if (this.credit < 0) this.early += bytes;
    this.credit -= bytes;
  }
}
