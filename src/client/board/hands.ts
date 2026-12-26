// Everything a hand can do with the map: drag it, pinch or scroll to zoom, twist to turn it, two fingers up or down to tilt it.
// A touch that doesn't move is a tap. The ground always stays under the finger that holds it.
import * as T from 'three';
import { V3 } from './kit';

export interface Does {
  /** The player really starts to move the map. A tap never does. */
  start(): void; end(): void; tap(x: number, y: number, finger: boolean, at: number): void; hover(x: number, y: number): void;
  /** Zoomed out as far as it goes: show the whole map again. */
  home(): void;
  /** On the first screens a drag turns the island instead of moving it. */
  spins(): boolean; calm(): boolean;
}
interface Finger { x: number; y: number; x0: number; y0: number; on: boolean }
const RAY = new T.Raycaster(), AT = new T.Vector2(), FLOOR = new T.Plane(V3(0, 1, 0), -0.5), UPW = V3(0, 1, 0), O = V3(), S = new T.Spherical(), clamp = T.MathUtils.clamp;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Hands {
  target = V3(); minDistance = 9; maxDistance = 120;
  /** The view of the whole island, where zooming out ends. */
  rest = { t: V3(), d: 60 };
  /** The view can't wander further than this from the middle of the island. */
  centre = V3(); reach = 12;
  private fingers = new Map<number, Finger>(); private grab: T.Vector3 | null = null; private turning = false;
  private v = V3(); private trail: { t: number; s: T.Vector3 }[] = [];
  private two: '' | '?' | 'pinch' | 'tilt' | 'x' = ''; private turned = 0; private spun = false; private out = false;
  private left = 0; private about = V3(); private last = 1; private twist = 0; private homing = 0;

  constructor(private cam: T.PerspectiveCamera, private el: HTMLElement, private does: Does) {
    el.addEventListener('pointerdown', this.down); el.addEventListener('pointermove', this.move); el.addEventListener('pointerup', this.up); el.addEventListener('pointercancel', this.up); el.addEventListener('lostpointercapture', this.up); addEventListener('blur', this.drop);
    el.addEventListener('pointerleave', () => { if (!this.fingers.size) this.does.hover(-1, -1); }); el.addEventListener('contextmenu', (e) => e.preventDefault()); el.addEventListener('wheel', this.wheel, { passive: false });
    // Pinching a trackpad must zoom the map, never the page, wherever the pointer is.
    addEventListener('wheel', (e) => { if (e.ctrlKey && e.target !== el) this.wheel(e); }, { passive: false, capture: true });
    const g = (k: string, f: (e: any) => void) => document.addEventListener(k, (e) => { e.preventDefault(); if (!this.fingers.size) f(e); }, { passive: false }); // Safari has its own events for it
    g('gesturestart', () => { this.last = 1; this.twist = 0; this.spun = false; }); g('gestureend', () => this.does.end());
    g('gesturechange', (e) => { const p = this.ground(e.clientX, e.clientY) ?? this.target, f = this.last / (e.scale || 1), a = (e.rotation * Math.PI) / 180; this.last = e.scale || 1; this.begin(); this.scale(f, p); if (!this.spun && Math.abs(a) > 0.2) { this.spun = true; this.twist = a; } if (this.spun) { this.turn(a - this.twist, p); this.twist = a; } this.does.end(); });
  }

  /** The place on the island under a point of the screen. */
  ground(x: number, y: number) { const r = this.el.getBoundingClientRect(); RAY.setFromCamera(AT.set(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), this.cam); const p = RAY.ray.intersectPlane(FLOOR, V3()); return p && p.distanceTo(this.cam.position) < this.dist() * 5 ? p : null; }
  dist() { return this.cam.position.distanceTo(this.target); }

  /* ---- fingers and mouse */
  private kind = '';
  /** Lets go of everything. For when a release never arrived, for example because another window came to the front. */
  private drop = () => { if (!this.fingers.size) return; this.fingers.clear(); this.grab = null; this.two = ''; this.trail = []; this.does.end(); };
  private down = (e: PointerEvent) => {
    if (e.isPrimary) this.drop(); else if (this.fingers.size && e.pointerType !== this.kind) return; this.kind = e.pointerType; /* a first finger or a click always starts fresh */ this.v.set(0, 0, 0); this.left = 0; this.trail = []; try { this.el.setPointerCapture(e.pointerId); } catch { /* already lifted */ }
    this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, on: false }); const n = this.fingers.size;
    if (n === 1) { this.turning = this.does.spins() || (e.pointerType === 'mouse' && (e.button !== 0 || e.ctrlKey || e.shiftKey || e.metaKey)); this.two = ''; }
    else { this.grab = null; this.two = n === 2 ? '?' : 'x'; this.turned = 0; this.spun = false; this.out = false; for (const f of this.fingers.values()) { f.on = true; f.x0 = f.x; f.y0 = f.y; } }
  };
  private move = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && !e.buttons && this.kind === 'mouse' && this.fingers.size) this.drop(); const f = this.fingers.get(e.pointerId); if (!f) { if (e.pointerType === 'mouse') this.does.hover(e.clientX, e.clientY); return; }
    const l = [...this.fingers.values()], was = l.map((k) => ({ x: k.x, y: k.y })), dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY;
    if (l.length === 1) {
      if (!f.on) { if (Math.hypot(f.x - f.x0, f.y - f.y0) < (e.pointerType === 'mouse' ? 5 : 11)) return; f.on = true; this.begin(); this.grab = this.turning ? null : this.ground(f.x, f.y); return; }
      if (this.turning) { this.turn(-dx * 0.006, this.target); this.tilt(-dy * 0.004); } else this.drag(f.x, f.y, e.timeStamp); return;
    }
    if (l.length > 2 || this.two === 'x') return; const [a, b] = l, [a0, b0] = was, gap = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.max(20, Math.hypot(p.x - q.x, p.y - q.y)), ang = (p: { x: number; y: number }, q: { x: number; y: number }) => Math.atan2(q.y - p.y, q.x - p.x);
    if (this.two === '?') { // what are the two fingers up to?
      const s = { x: a.x0, y: a.y0 }, t = { x: b.x0, y: b.y0 }, ay = a.y - a.y0, by = b.y - b.y0, ax = a.x - a.x0, bx = b.x - b.x0, grown = Math.abs(gap(a, b) - gap(s, t)), bent = Math.abs(wrap(ang(a, b) - ang(s, t)));
      if (Math.abs(ay) > 9 && Math.abs(by) > 9 && ay * by > 0 && Math.abs(ax) + Math.abs(bx) < 0.8 * (Math.abs(ay) + Math.abs(by)) && grown < 14 && Math.abs(Math.sin(ang(s, t))) < 0.7) this.two = 'tilt'; else if (grown > 14 || bent > 0.16 || Math.abs(ax + bx) > 26 || Math.abs(ay + by) > 44) this.two = 'pinch'; else return; this.begin(); return;
    }
    if (this.two === 'tilt') { this.tilt(-(dy / 2) * 0.007); return; }
    const spins = this.does.spins(), m0 = spins ? this.target.clone() : this.ground((a0.x + b0.x) / 2, (a0.y + b0.y) / 2); if (!m0) return; const z = gap(a0, b0) / gap(a, b), w = wrap(ang(a, b) - ang(a0, b0)); if (z > 1.0005) this.out = true; else if (z < 0.9995) this.out = false; this.scale(z, m0, this.maxDistance);
    this.turned += w; if (!this.spun && Math.abs(this.turned) > 0.22) this.spun = true; else if (this.spun) this.turn(w, m0); const m1 = spins ? null : this.ground((a.x + b.x) / 2, (a.y + b.y) / 2); if (m1) this.shift(m0.sub(m1));
  };
  private up = (e: PointerEvent) => {
    const f = this.fingers.get(e.pointerId); if (!f) return; this.fingers.delete(e.pointerId); const n = this.fingers.size;
    if (n) { if (n === 1 && this.two !== 'x') { const o = [...this.fingers.values()][0]; this.turning = this.does.spins(); this.grab = this.turning ? null : this.ground(o.x, o.y); this.trail = []; } return; }
    if (!f.on) { if (e.type === 'pointerup' && (e.pointerType !== 'mouse' || e.button === 0)) this.does.tap(e.clientX, e.clientY, e.pointerType !== 'mouse', e.timeStamp); return; }
    const pinched = this.two === 'pinch'; this.two = ''; const now = e.timeStamp, l = this.trail.filter((k) => now - k.t < 90); if (this.grab && l.length > 1 && now - l[l.length - 1].t < 45 && !this.does.calm()) { for (const k of l) this.v.add(k.s); this.v.multiplyScalar(1000 / Math.max(30, now - l[0].t)).clampLength(0, this.dist() * 2.2); } this.grab = null; this.does.end();
    if (pinched && this.out && !this.does.spins() && this.dist() > this.rest.d * 0.985) this.back();
  };
  private drag(x: number, y: number, t: number) { const p = this.ground(x, y); if (!p) return; if (!this.grab) { this.grab = p; return; } const s = this.grab.clone().sub(p).clampLength(0, this.dist() * 0.6), free = this.shift(s); this.trail.push({ t, s }); if (this.trail.length > 12) this.trail.shift(); if (!free) this.grab = this.ground(x, y); }

  /* ---- wheel, trackpad, buttons and keys */
  wheel = (e: WheelEvent) => { e.preventDefault(); const d = clamp(e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 600 : 1), -240, 240); if (d) this.zoom(Math.exp(d * (e.ctrlKey ? 0.01 : 0.0016)), this.ground(e.clientX, e.clientY)); };
  /** Glides closer (below 1) or further out (above 1), towards a place on the map. */
  zoom(f: number, at?: T.Vector3 | null) { if (f > 1 && (performance.now() < this.homing || (this.dist() > this.rest.d * 0.985 && this.target.distanceTo(this.rest.t) < 0.6 && !this.does.spins()))) return; this.begin(); this.v.set(0, 0, 0); if (Math.sign(Math.log(f)) !== Math.sign(this.left)) this.left = 0; this.left = clamp(this.left + Math.log(f), -2.2, 2.2); this.about.copy(at ?? this.target); O.copy(this.about).sub(this.centre).setY(0); if (O.length() > this.reach) this.about.copy(this.centre).add(O.setLength(this.reach)).setY(0.5); this.does.end(); }
  /** Pushes the view a little to one side (arrow keys). */
  push(x: number, y: number) { this.begin(); O.copy(this.cam.position).sub(this.target).setY(0).normalize(); const d = this.dist() * 0.95; this.v.set(O.z * x + O.x * y, 0, -O.x * x + O.z * y).multiplyScalar(d); this.does.end(); }
  get canIn() { return this.dist() > this.minDistance * 1.02; }
  get canOut() { return this.dist() < this.rest.d * 0.985; }

  /** All the way out: the whole map comes back into view. What is left of the scroll is ignored meanwhile. */
  private back() { this.left = 0; this.v.set(0, 0, 0); this.homing = performance.now() + 950; this.does.home(); }

  /* ---- moving the camera */
  private begin() { this.does.start(); }
  private set() { this.cam.lookAt(this.target); this.cam.updateMatrixWorld(); }
  /** False when the edge of the map stopped it. */
  private shift(s: T.Vector3) { this.target.add(s); this.cam.position.add(s); O.copy(this.target).sub(this.centre).setY(0); const m = this.reach, far = O.length(); if (far > m) { O.multiplyScalar(m / far - 1); this.target.add(O); this.cam.position.add(O); } this.set(); return far <= m; }
  /** Nearer or further while a place on the ground stays where it is on the screen. */
  private scale(f: number, at: T.Vector3, max = Math.max(this.rest.d, this.dist())) {
    const p = at.clone(), d = this.dist(), n = clamp(d * f, this.minDistance, max), s = n / d; if (Math.abs(s - 1) < 1e-5) return false; this.target.sub(p).multiplyScalar(s).add(p); this.cam.position.sub(p).multiplyScalar(s).add(p); const y = this.target.y; this.target.y = 0; this.cam.position.y -= y;
    if (s > 1 && max === this.rest.d && d < this.rest.d) this.shift(O.copy(this.rest.t).sub(this.target).setY(0).multiplyScalar((n - d) / (this.rest.d - d)).clone()); else this.shift(V3()); return true;
  }
  private turn(a: number, at: T.Vector3) { const p = at.clone(); for (const v of [this.target, this.cam.position]) v.sub(p).applyAxisAngle(UPW, a).add(p); this.shift(V3()); }
  private tilt(a: number) { O.copy(this.cam.position).sub(this.target); S.setFromVector3(O); S.phi = clamp(S.phi + a, 0.12, 1.18); this.cam.position.copy(this.target).add(O.setFromSpherical(S)); this.set(); }

  /** Once a frame: gliding, and keeping the view within its limits. True while it still moves by itself. */
  update(dt = 0) {
    if (this.left) { const k = Math.abs(this.left) < 0.004 || this.does.calm() ? 1 : 1 - Math.exp(-dt * 12), a = this.left * k, out = a > 0; this.left -= a; if (!this.scale(Math.exp(a), this.about)) this.left = 0; if (out && !this.does.spins() && this.dist() > this.rest.d * 0.985) this.back(); }
    if (this.v.lengthSq()) { if (!this.shift(O.copy(this.v).multiplyScalar(dt).clone())) this.v.set(0, 0, 0); this.v.multiplyScalar(Math.exp(-dt * 5)); if (this.v.length() < this.dist() * 0.015) this.v.set(0, 0, 0); }
    O.copy(this.cam.position).sub(this.target); S.setFromVector3(O); const r = clamp(S.radius, this.minDistance, this.maxDistance), h = clamp(S.phi, 0.12, 1.18); if (r !== S.radius || h !== S.phi) { S.radius = r; S.phi = h; this.cam.position.copy(this.target).add(O.setFromSpherical(S)); } this.cam.lookAt(this.target); return !!this.left || this.v.lengthSq() > 0 || this.fingers.size > 0;
  }
  /** Stops any gliding, for when the game moves the camera itself. */
  still() { this.left = 0; this.v.set(0, 0, 0); }
}
