/** Finds the sharpest picture a device can draw smoothly. It is told how long every moving picture took, and lowers the sharpness step by step while that is too long.
 *  When three steps bring nothing, the picture was never the reason (a battery saver allows only 30 pictures a second, for example), so it turns sharp again and leaves it there.
 *  `heavy` says that softer did help but never enough: a lighter look would move better on this device. */
const LOW = 0.75;
export class Sharp {
  dpr: number; heavy = false;
  private times: number[] = []; private first = 0; private slow = 0; private from = 0; private lost = 0; private done = false; private good = 0; private back = 0; private tries = 2;
  constructor(readonly top: number) { this.dpr = top; }
  /** `dt` in seconds. True when `dpr` has changed. */
  took(dt: number) {
    const n = this.times.push(dt); if (n !== 24 && n < 50) return false;
    const a = this.times.sort((x, y) => x - y)[n >> 1], was = this.dpr; if (n === 24 && a < 0.05) return false; this.times = []; // very slow shows sooner
    if (a <= 0.024) { // smooth: after a good while, see whether it can be sharper
      this.slow = 0; this.done = false; if (was >= this.top || !this.tries || ++this.good < 12) return false;
      this.good = 0; this.back = was; this.dpr = Math.min(this.top, was / (this.tries > 1 ? 0.7 : 0.85)); return true;
    }
    this.good = 0; if (this.back) { this.dpr = this.back; this.back = 0; this.tries--; return true; } // it can't
    if (this.done) { if (a < this.slow * 1.4) return false; this.done = false; this.slow = 0; }
    if (!this.slow) this.first = a; if (!this.slow || a < this.slow * 0.9) { this.slow = a; this.from = was; this.lost = 0; } else this.lost++;
    if (was <= 0.8 ? a > 0.042 && a < this.first * 0.85 : !this.lost && a * (LOW / was) ** 2 > 0.05) this.heavy = true; // seen at the softest, or already clear from far off
    if (this.lost >= 3 || was <= 0.8) { this.done = true; this.dpr = this.from; } else this.dpr = Math.max(LOW, was * Math.min(0.82, Math.max(0.6, Math.sqrt(0.033 / a)))); /* the slower, the bigger the step */ return this.dpr !== was;
  }
}
