/** Finds the sharpest picture a device can draw smoothly. It is told how long every moving picture took, and lowers the sharpness step by step while that is too long.
 *  When three steps bring nothing, the picture was never the reason (a battery saver allows only 30 pictures a second, for example), so it turns sharp again and leaves it there. */
export class Sharp {
  dpr: number; private times: number[] = []; private slow = 0; private from = 0; private lost = 0; private good = 0; private again = 2; private done = false;
  constructor(readonly top: number) { this.dpr = top; }
  /** `dt` in seconds. True when `dpr` has changed. */
  took(dt: number) {
    this.times.push(dt); if (this.times.length < 50) return false; const a = this.times.sort((x, y) => x - y)[25], was = this.dpr; this.times = [];
    if (a <= 0.024) { // smooth: after a good while, see whether it can be sharper
      this.slow = 0; this.done = false; if (was < this.top && ++this.good >= 12 && this.again > 0) { this.again--; this.good = 0; this.dpr = Math.min(this.top, was / 0.82); } return this.dpr !== was;
    }
    this.good = 0; if (this.done) { if (a < this.slow * 1.4) return false; this.done = false; this.slow = 0; }
    if (!this.slow || a < this.slow * 0.9) { this.slow = a; this.from = was; this.lost = 0; } else this.lost++;
    if (this.lost >= 3 || was <= 0.8) { this.done = true; this.dpr = this.from; } else this.dpr = Math.max(0.75, was * 0.82); return this.dpr !== was;
  }
}
