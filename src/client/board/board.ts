// The 3D board: draws whatever game state it is given, shows legal spots, and plays effects.
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { COLORS, RN } from '../../engine/defs';
import { NB, eid, isWater, vid } from '../../engine/hex';
import type { Tile } from '../../engine/types';
import { paintIcon } from '../icons';
import { GEO, LOOK0, PIECE, Pot, SEE, SKIN, V3, back, canvas, cyl, dabBox, ease, glow, hash, inkBox, inkEdge, mix, onTop, out, plaque, rnd, rr, seed, toss } from './kit';
import { Hands } from './hands';
import { DRESS, H, beacon, crownModel, landmark, lights, rock, settlement, trailPot } from './dress';
import { INKS, LOOKS, tinted, type Look } from './looks';
import { LOOK, Print } from './print';
import { Sharp } from './sharp';
import { diceSkin } from './dice';
import { wayAlong, type XZ } from '../../engine/crack';
import { RCOL } from '../colors';
import { Wear, clock, warm } from './nature';
import { SIZE, attend, critter, stand, type Critter } from './moves';
import { haunted, shut as shutWhy } from '../../engine/game';

const R = 2, W = Math.sqrt(3) * R;
/** Where a creature and the witch stand on a tile (x, z, room they need). */
const SPOTS: [number, number, number][] = [[0.72, 0.62, 0.66], [-0.72, 0.6, 0.4]];
/** Puts a piece back on its tile after the tile was redrawn, wherever it had been taken meanwhile. */
const rehome = (m: T.Object3D, on: T.Object3D, x = 0, y = 0, z = 0, s = 1) => { m.position.set(x, y, z); m.rotation.set(0, 0, 0); m.scale.setScalar(s); on.add(m); };
/** A fingertip, in pixels around the touch. */
const TIP = [[0, 0], [0, -8], [0, 8], [-8, 0], [8, 0], [-6, -6], [6, -6], [-6, 6], [6, 6]];
export const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const UP = V3(0, 0.83, 0.56).normalize(), UPV = V3(0, 1, 0), PM = new T.Matrix4(), PQ = new T.Quaternion(), PS = V3(), PE = new T.Euler(), PD = V3();
const shades = new Map<string, T.Color>(), shade = (c: string) => { let x = shades.get(c); if (!x) shades.set(c, (x = new T.Color(c))); return x; };
const px = (q: number, r: number) => V3(W * (q + r / 2), 0, 1.5 * R * r), vpos = (id: string) => { const [a, b] = id.split(',').map(Number); return V3((W / 2) * a, 0, (R / 2) * b); };
const RIM = 'uniform float k,t;uniform vec3 col;varying vec2 l;void main(){vec2 p=abs(l);float d=max(p.x,dot(p,vec2(.5,.866)))/1.68,e=smoothstep(.62,1.,d);gl_FragColor=vec4(mix(col,vec3(1.),e*.45),min(1.,k*1.5)*(.3+.7*e*e));\n#include <colorspace_fragment>\n}';
/** A place to build: a bright dot. The chosen one is an open ring, so the piece inside it can be seen. */
const dot = (c: string, open: boolean) => canvas((open ? 'ring' : 'dot') + c, 128, 128, (x) => { const o = (r: number, w: number, s: string) => { x.beginPath(); x.arc(64, 64, r, 0, 7); x.lineWidth = w; x.strokeStyle = s; x.stroke(); }; if (open) { o(52, 17, 'rgba(4,28,32,.8)'); o(52, 9, c); return; } x.beginPath(); x.arc(64, 64, 58, 0, 7); x.fillStyle = 'rgba(4,28,32,.78)'; x.fill(); o(44, 11, c); x.beginPath(); x.arc(64, 64, 25, 0, 7); x.fillStyle = c; x.fill(); });
export type Mark = { k: 'v' | 'e' | 't'; id: string };
export interface TO { t: Tile; g: T.Group; sig: string; y: number; plate: number; tag?: T.Sprite; num: number; lit: T.Object3D | null; shape: T.ShapeGeometry; rim?: T.Vector3[]; body?: T.Mesh; wear?: Wear; cuts?: [number, number, number][]; bare?: number; side?: number }
interface GameLike { tiles: Tile[]; builds: any[]; roads: any[]; harbours: any[]; creatures: any[]; witch: number; realm: string; map: string; players: any[]; layoutV: number; round: number; warn: any; isNight: boolean; tide: string; sky: string }

/** The sea is one sheet of uneven triangles, small around the island and larger far out. Each corner keeps its own beat in `y`. */
function facets(n = 120, near = 96, far = 210) {
  seed(11); const at = (i: number) => { const u = (i / n) * 2 - 1; return near * u + (far - near) * u ** 5; }, p = new Float32Array((n + 1) ** 2 * 3), ix: number[] = [];
  for (let j = 0, k = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const e = i % n && j % n ? 0.34 : 0, x = at(i), z = at(j); p[k++] = x + rr(-e, e) * (at(i + 1) - x); p[k++] = rnd() * 6.283; p[k++] = z + rr(-e, e) * (at(j + 1) - z); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; if (rnd() < 0.5) ix.push(a, c, b, b, c, d); else ix.push(a, c, d, a, d, b); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setIndex(ix); g.boundingSphere = new T.Sphere(V3(), far * 1.5); return g;
}
export class Board {
  ren: T.WebGLRenderer; sc = new T.Scene(); cam = new T.PerspectiveCamera(34, 1, 0.5, 320); ctl: Hands; look!: Look; realm = ''; mapId = '';
  sun = new T.DirectionalLight('#fff', 3); hemi = new T.HemisphereLight('#fff', '#333', 1.5); world = new T.Group(); sea!: T.Mesh; seaU: any; dt!: T.DataTexture; span = 40;
  /** The look this player picked: 0 model, 1 comic, 2 painted. */
  skin = 0; print = new Print(); private lag = 0; private beat = 0; private stale = false; private state: GameLike | null = null;
  /** Changes the look. The picture turns at once; colours, numbers and signs follow in `redress`, which waits until nothing is moving. */
  setLook(n: number) { if (n === this.skin) return; this.skin = n; LOOK.uLook.value = n; this.stale = true; if (!n) this.print.free(); this.inks(); this.busyUntil = performance.now() + 900; this.dots(); }
  /** Builds the island again in the new look. The view, the marked places and the chosen one stay as they are. */
  redress() { if (!this.stale) return; this.stale = false; this.dressDice(); const g = this.state; if (!g || !this.mapId) return; const ms = this.marks.map((x) => x.m), cb = this.markCb, col = this.markCol, sel = this.sel, gh = this.ghostOf, was = this.instant; this.instant = true; this.clear(); this.sync(g, true); this.instant = was; if (ms.length) { this.setMarks(ms, cb, col); this.sel = sel; } if (gh) this.ghost(...gh); }
  /** Water, shade and ink of the realm in the comic and painted looks. */
  private inks() { if (!this.skin) return; const p = (INKS[this.realm] ?? INKS.known)[this.skin - 1]; (['c1', 'c2', 'c3', 'hi', 'hi2'] as const).forEach((k, i) => this.seaU[k].value.set(p.sea[i])); const { sea, ...r } = p; void sea; this.print.paint(r); }
  /** The comic look's blow: one stark frame, then lines rushing away from the place. */
  hit(p: T.Vector3) { if (this.skin !== 1 || calm()) return; const u = this.print.u, q = p.clone().project(this.cam); u.hp.value.set(q.x / 2 + 0.5, q.y / 2 + 0.5); void this.tw(620, (k) => { u.hit.value = k < 0.2 ? 1 : k < 1 ? 0.85 * (1 - (k - 0.2) / 0.8) : 0; }); }
  draw() { if (!this.skin || !this.look) { this.cam.layers.enable(1); this.ren.clear(); this.ren.render(this.sc, this.cam); return; } this.print.u.tX.value = this.dt; this.print.u.span.value = this.seaU.span.value; this.print.draw(this.ren, this.sc, this.cam, this.skin, this.dpr, this.time, this.nightK, this.sun.intensity / Math.max(0.01, this.look.sunI * (1 - 0.72 * this.nightK)), this.sun); }
  tiles = new Map<number, TO>(); at = new Map<string, Tile>(); corners = new Map<string, { v: T.Vector3; land: boolean }>(); builds = new Map<string, { m: T.Mesh; key: string; ring?: T.Mesh; spin?: T.Object3D }>(); roads = new Map<string, { m: T.Mesh; key: string }>(); harb = new T.Group(); harbKey = '';
  beasts = new Map<string, Critter>(); witch: T.Group | null = null; witchAt = -1; marks: { m: Mark; o: T.Object3D; p: T.Vector3 }[] = []; markCb: ((m: Mark, at: number) => void) | null = null; markMeshes = new T.Group(); sel = ''; onTile: ((id: number) => void) | null = null; onMove: (() => void) | null = null;
  tweens = new Set<{ t: number; ms: number; f: (t: number) => void; r: () => void }>(); time = 0; last = 0; busyUntil = 0; shake = 0; radius = 12; centre = V3(); home0 = V3(); speed = 1;
  /** `fine` holds specks too small for an ink line: snow, rain and far sparks in the comic look. */
  parts: T.InstancedMesh; fine: T.InstancedMesh; pd: { p: T.Vector3; v: T.Vector3; g: number; life: number; max: number; s: number; spin: number; st: number; w: number; c: T.Color }[] = []; emitters = new Set<{ until: number; every: number; acc: number; f: () => void }>(); diceScene = new T.Scene(); diceCam = new T.PerspectiveCamera(30, 1, 0.1, 50); dice: T.Mesh[] = []; diceOn = 0; sharp: Sharp[] = []; dpr: number; warnMesh: T.Group | null = null; dead = false; tick0 = 0; quality: 'auto' | 'high' | 'low' = 'auto';

  constructor(public host: HTMLElement) {
    const ren = (this.ren = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })); this.dpr = Math.min(devicePixelRatio || 1, 2); ren.setPixelRatio(this.dpr); ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFShadowMap; ren.shadowMap.autoUpdate = false; ren.toneMapping = T.ACESFilmicToneMapping; ren.autoClear = false; host.insertBefore(ren.domElement, host.firstChild);
    this.ctl = new Hands(this.cam, ren.domElement, {
      start: () => { const now = performance.now(); this.busyUntil = now + 2500; this.held = now + 60_000; this.flight++; this.kept = null; this.onMove?.(); if (!this.turning) this.moved = true; }, end: () => { this.held = performance.now(); this.busyUntil = performance.now() + 1500; },
      tap: (x, y, finger, at) => this.tap(x, y, finger ? 46 : 30, at), hover: (x, y) => { this.at0 = { x, y }; }, home: () => void this.home(), spins: () => this.turning, calm,
    });
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.05; this.sc.add(this.hemi, this.sun, this.sun.target, this.world, this.harb, this.markMeshes); this.makeSea();
    this.parts = new T.InstancedMesh(new T.IcosahedronGeometry(1, 0), new T.MeshBasicMaterial({ toneMapped: false }), 1400); this.parts.count = 0; this.parts.frustumCulled = false; this.parts.setColorAt(0, new T.Color('#fff')); this.fine = new T.InstancedMesh(this.parts.geometry, new T.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: 0.91, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.ZeroFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.ZeroFactor }), 1400); this.fine.count = 0; this.fine.frustumCulled = false; this.fine.renderOrder = 5; this.fine.setColorAt(0, new T.Color('#fff')); this.sc.add(this.parts, this.fine); this.makeDice(); this.resize(); addEventListener('resize', this.resize); addEventListener('resize', this.dots); new ResizeObserver(this.resize).observe(host); document.addEventListener('visibilitychange', () => { this.last = 0; }); ren.domElement.addEventListener('webglcontextrestored', () => this.print.free()); requestAnimationFrame(this.frame);
  }
  /** Screen edges taken by panels. The island is framed in what is left. */
  pad = { l: 0, t: 0, r: 0, b: 0 };
  private padKey = '';
  setPad(p: { l: number; t: number; r: number; b: number }, move = true) { const k = JSON.stringify([p, this.chips, this.host.clientWidth, this.host.clientHeight]); if (k === this.padKey) return; this.padKey = k; this.pad = { ...p }; this.resize(); if (this.turning && this.mapId) this.orbit(); else if (move && this.mapId && !this.kept && !this.moved) void this.home(); else if (this.mapId) { const { d, t } = this.fit(); this.ctl.rest = { t, d }; } }
  /** True once a player has moved the camera away from the usual view. */
  moved = false; private view = ''; onView: ((v: { free: boolean; closer: boolean; further: boolean }) => void) | null = null;
  watch(f: Board['onView']) { this.onView = f; this.view = ''; this.tellView(); }
  /** Tells the zoom buttons what still makes sense. */
  private tellView() { const v = { free: this.moved, closer: this.ctl.canIn, further: this.ctl.canOut }, k = JSON.stringify(v); if (k !== this.view) { this.view = k; this.onView?.(v); } }
  resize = () => { const w = this.host.clientWidth || innerWidth, h = this.host.clientHeight || innerHeight, size = `${w}x${h}x${this.ren.getPixelRatio()}`, same = size === this.size; if (!same) { this.size = size; this.ren.setSize(w, h, false); } this.cam.aspect = this.diceCam.aspect = w / h; const p = this.pad; this.cam.setViewOffset(w, h, (p.r - p.l) / 2, (p.b - p.t) / 2, w, h); this.diceCam.setViewOffset(w, h, (p.r - p.l) / 2, (p.b - p.t) / 2, w, h); const u = Math.max(56, Math.min(92, Math.min(w, h) * 0.1)), D = h / (2 * u * Math.tan((this.diceCam.fov * Math.PI) / 360)); this.diceCam.far = D + 40; this.diceCam.position.copy(UP).multiplyScalar(D); this.diceCam.lookAt(0, 0, 0); this.diceZ = (0.2 * (h - p.t - p.b)) / u / UP.y; this.cam.updateProjectionMatrix(); this.diceCam.updateProjectionMatrix(); this.busyUntil = performance.now() + 500; if (!same && this.mapId) this.draw(); }; // a new size wipes the picture, so it is drawn again at once
  private size = '';

  /* ---------------------------------------------------------------- clock */
  /** When on, animations jump straight to their end (hidden tab, catching up). */
  instant = false;
  tw(ms: number, f: (t: number) => void) { if (this.instant) { f(1); return Promise.resolve(); } return new Promise<void>((r) => this.tweens.add({ t: 0, ms: Math.max(1, calm() ? Math.min(ms, 260) : ms), f, r })); }
  wait(ms: number) { if (this.instant) return Promise.resolve(); return new Promise<void>((r) => this.tweens.add({ t: 0, ms, f: () => {}, r })); }
  /** Jumps every running animation to its end, for people who tap to skip. */
  flush() { for (const w of [...this.tweens]) { this.tweens.delete(w); w.f(1); w.r(); } this.emitters.clear(); this.shake = 0; }
  frame = (now: number) => {
    if (this.dead) return; requestAnimationFrame(this.frame); if (document.hidden) return; const dt = Math.min(0.4, this.last ? (now - this.last) / 1000 : 0.016); const active = this.turning || this.tweens.size > 0 || this.pd.length > 0 || now < this.busyUntil || this.diceOn > 0; if (!active) { if (this.skin) { const b = Math.floor(now * 0.012); if (b === this.beat) return; this.beat = b; } else if (++this.tick0 % 2) return; } this.last = now; /* at rest: the new looks draw 12 pictures a second, like their creatures move */ this.time += dt; const t = this.time;
    for (const w of [...this.tweens]) { w.t += dt * 1000 * this.speed; const k = Math.min(1, w.t / w.ms); w.f(k); if (k >= 1) { this.tweens.delete(w); w.r(); } }
    if (active && this.quality === 'auto') { const s = this.sharp[this.skin]; if (s?.took(dt)) this.dots(); if (s?.heavy && this.skin) { s.heavy = false; this.onHeavy?.(); } }
    this.seaU.t.value = clock.value = t; { const v = this.cam.position.clone().sub(this.ctl.target), az = Math.atan2(v.x, v.z), steep = v.y / v.length(); const t2 = this.skin ? Math.floor(t * 12) / 12 : t; for (const b of this.beasts.values()) { b.idle(t2); attend(b, az, steep, dt); } } for (const { tag, side = 0 } of this.tiles.values()) if (tag && tag.position.x !== side) { const d = side - tag.position.x; tag.position.x = Math.abs(d) < 0.004 ? side : tag.position.x + d * (1 - Math.exp(-dt * 8)); } if (this.witch) this.witch.children[0].position.y = Math.abs(Math.sin(t * 1.5)) * 0.04; if (this.crown) { this.crown.rotation.y = t * 0.9; this.crown.position.y = this.crown.userData.y + Math.sin(t * 2) * 0.05; } for (const b of this.builds.values()) if (b.spin) b.spin.rotation.y = t * 0.7;
    for (const o of this.tiles.values()) if (o.lit) { if (o.lit.name === 'orb') o.lit.position.y = o.y + 0.85 + Math.sin(t * 1.6) * 0.12; else if (o.lit.name === 'lava') o.lit.scale.x = o.lit.scale.z = 1 + Math.sin(t * 2.3) * 0.05; }
    if (this.marks.length) { const s = 1 + Math.sin(t * 4) * 0.1; for (const m of this.marks) { const on = m.m.id === this.sel; if ((m.o as any).isSprite) { const z = m.o as T.Sprite, map = dot(z.userData.col, on); if (z.material.map !== map) { z.material.map = map; z.renderOrder = on ? 8 : 4.6; } z.scale.setScalar(Math.max(m.m.k === 'e' ? 0.62 : 0.85, Math.min(m.m.k === 'e' ? 1.4 : 1.6, (m.m.k === 'e' ? 25 : 30) / this.px1)) * (on ? 1.7 : m.m.id === this.hot ? 1.35 : s)); } else ((m.o as T.Mesh).material as any).opacity = on ? 0.75 : 0.3 + 0.12 * Math.sin(t * 4); } }
    if (this.warnMesh) this.warnMesh.children.forEach((c: any) => (c.material.opacity = c.userData.op * (0.8 + 0.2 * Math.sin(t * 3.2))));
    if (this.turning) { const d = this.cam.position.clone().sub(this.ctl.target).applyAxisAngle(V3(0, 1, 0), dt * 0.05); this.cam.position.copy(this.ctl.target).add(d); } if (!this.skin) this.emit(dt * this.speed); else { this.lag += dt; const n = Math.floor(this.lag * 12) / 12; if (n > 0) { this.lag -= n; this.emit(n * this.speed); } } if (this.ctl.update(dt)) { this.busyUntil = Math.max(this.busyUntil, now + 300); this.held = Math.max(this.held, now); } this.tellView(); this.point(); this.tags(); const cp = this.cam.position, sx = this.shake && !calm() ? (Math.random() - 0.5) * this.shake : 0, sy = sx ? (Math.random() - 0.5) * this.shake * 0.6 : 0; cp.x += sx; cp.y += sy;
    if (active) this.ren.shadowMap.needsUpdate = true; this.draw(); cp.x -= sx; cp.y -= sy; if (this.diceOn > 0) { this.ren.clearDepth(); this.ren.render(this.diceScene, this.diceCam); }
  };
  /** Auto lowers the resolution on slow devices; high never does; low saves battery. */
  setQuality(q: 'auto' | 'high' | 'low') { this.quality = q; this.sharp = []; this.dots(); }
  /** Called when this look is too much for the device. */
  onHeavy: (() => void) | null = null;
  /** Every look finds its own sharpness, and keeps it for when it is picked again. */
  private dots = () => {
    const top = Math.min(devicePixelRatio || 1, 2); let d = this.quality === 'low' ? Math.min(1, top) : top; if (this.quality === 'auto') { let s = this.sharp[this.skin]; if (s?.top !== top) s = this.sharp[this.skin] = new Sharp(top); d = s.dpr; }
    if (d === this.dpr) return; this.dpr = d; this.ren.setPixelRatio(d); this.size = ''; this.resize();
  };
  dispose() { this.dead = true; removeEventListener('resize', this.resize); removeEventListener('resize', this.dots); this.ren.dispose(); this.ren.domElement.remove(); }

  /* ---------------------------------------------------------------- sea */
  makeSea() {
    this.dt = new T.DataTexture(new Uint16Array(160 * 160), 160, 160, T.RedFormat, T.HalfFloatType); this.dt.minFilter = this.dt.magFilter = T.LinearFilter; const c = (x: string) => ({ value: new T.Color(x) });
    this.seaU = { t: { value: 0 }, d: { value: this.dt }, span: { value: 40 }, deep: c('#05333f'), mid: c('#086670'), shal: c('#47c2ad'), foam: c('#eefff5'), far: c('#0f5661'), boil: { value: new T.Vector3(0, 0, 0) }, tide: { value: 0 }, wav: { value: 1 }, lum: { value: 1 }, uLook: LOOK.uLook, c1: c('#1b0f6b'), c2: c('#2b55ff'), c3: c('#22dcff'), hi: c('#ff3f9e'), hi2: c('#ffd23f') };
    this.sea = new T.Mesh(facets(), new T.ShaderMaterial({ uniforms: this.seaU, vertexShader: 'uniform float t,wav,tide;varying vec3 w;flat out float id;void main(){vec3 p=position;float r=p.y;id=fract(r*7.13);p.y=(sin(dot(p.xz,vec2(.5,.28))-t*.9)*.5+sin(t*1.15+r)*.5)*.1*smoothstep(110.,40.,length(p.xz))*wav-.03+tide;w=p;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}',
      fragmentShader: `uniform float t,span,wav,lum;uniform sampler2D d;uniform vec3 deep,mid,shal,foam,far,boil,c1,c2,c3,hi,hi2;uniform float uLook;varying vec3 w;flat in float id;
float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float spot(vec2 p,float k){p=mat2(.8,-.6,.6,.8)*p;vec2 c=fract(p)-.5;float r=length(c),R=sqrt(clamp(k,0.,1.))*.72,a=fwidth(p.x)*.9;return smoothstep(R+a,R-a,r)*step(.01,k);}
float n2(vec2 p){return sin(p.x*1.7+sin(p.y*1.3+t*.4))*sin(p.y*1.9+sin(p.x*1.1-t*.3));}
void main(){vec2 u=w.xz/(2.*span)+.5;float L=length(w.xz);float x=(u.x<0.||u.x>1.||u.y<0.||u.y>1.)?20.:texture2D(d,u).r;
float tilt;{vec3 n=cross(dFdy(w),dFdx(w));tilt=dot(n.xz/n.y,vec2(7.5,5.5));}
if(uLook>.5&&uLook<1.5){ // printed: flat shards, dots that thin out from the shore, a white line of foam with an ink edge
 float T=floor(t*8.)/8.,sh=floor(clamp(tilt*.9+(id-.5)*1.1,-1.49,1.49)+.5),out1=smoothstep(4.,16.,x);vec3 D=c1*(1.+.24*sh),M=c2*(1.+.1*sh);
 float ac=step(.86,id)*smoothstep(9.,17.,x);D=mix(D,mix(c1,hi,.62),ac*spot(w.xz/.62,.34+.3*sin(id*40.)));
 vec3 c=mix(D,M,spot(w.xz/.5,1.-smoothstep(1.9,7.5,x)));c=mix(c,c3,spot(w.xz/.36,1.-smoothstep(.35,2.3,x)));
 vec2 g=vec2(w.x/4.6+T*.02,w.z/2.5),ci=floor(g);float rn=h1(ci);vec2 f=(fract(g)-.5-vec2(rn-.5,h1(ci+7.)-.5)*.42)*vec2(4.6,2.5);float ar=1e3;for(int i=0;i<2;i++){vec2 q=f-vec2(float(i)*.92-.46,0.);ar=min(ar,q.y>.06?1e3:abs(length(q*vec2(1.,1.25))-.46));}float aw=fwidth(w.x);
 float keep=step(.5,rn)*smoothstep(2.6,4.2,x)*(1.-smoothstep(26.,40.,L));c=mix(c,mix(c3,vec3(1.),.35),smoothstep(.05+aw,.05-aw,ar)*keep*.85);
 float n=n2(w.xz*1.4),fo=x+n*.13+sin(T*1.6)*.04;aw=max(fwidth(x),.01)*1.2;
 float ring=abs(x-1.05-n*.22-sin(T*1.1)*.08);c=mix(c,vec3(1.),smoothstep(.055+aw,.055-aw,ring)*step(.05,n2(w.xz*.9+3.)+.35));
 float kb=distance(w.xz,boil.xy);c=mix(c,vec3(.05,.02,.12),boil.z*smoothstep(3.4,.4,kb)*.85);
 c=mix(c,mix(c1,hi,.5)*.6,smoothstep(50.,120.,L));gl_FragColor=vec4(c,1.);
#include <colorspace_fragment>
 return;}
if(uLook>1.5){ // night water: the lights on it are painted later, stroke by stroke
 vec3 c=mix(c2,c1,smoothstep(3.,20.,x+tilt*1.2));c*=1.+.12*tilt;c=mix(c,c3,(1.-smoothstep(.1,3.2,x+n2(w.xz*.7)*.6))*.78);float T=floor(t*8.)/8.,fo=x+n2(w.xz*1.6)*.16;c=mix(c,vec3(1.,.86,.88),smoothstep(.2,.14,fo)*.75);c=mix(c,vec3(1.,.82,.92),smoothstep(.13,.03,abs(fo-1.2-sin(T)*.1))*.5*step(-.35,n2(w.xz*.8)));
 float kb=distance(w.xz,boil.xy);c=mix(c,c1*.3,boil.z*smoothstep(3.4,.4,kb)*.85);c=mix(c,c1*.7,smoothstep(40.,110.,L));gl_FragColor=vec4(c,1.);
#include <colorspace_fragment>
 return;}
vec3 c=mix(shal,mid,smoothstep(0.,2.3,x));c=mix(c,deep,smoothstep(2.,14.,x));
float fade=smoothstep(.9,3.4,x)*(1.-smoothstep(28.,85.,L)),a=0.;{vec3 n=cross(dFdy(w),dFdx(w));a=dot(n.xz/n.y,vec2(7.5,5.5));}c*=1.+(max(a,-1.6)<0.?max(a,-1.6)*.2:0.)*fade;c+=(clamp(a,0.,1.4)*.05+smoothstep(.7,1.2,a)*.06+n2(w.xz*.13)*.015)*fade*(.35+shal);
float f=sin(x*7.-t*1.5*wav+n2(w.xz*1.4)*1.2);c=mix(c,foam,smoothstep(.72,.95,f)*smoothstep(1.25,.05,x)*.72);
c=mix(c,foam,smoothstep(.3,.1,x+n2(w.xz*3.)*.08)*.7);
float k=distance(w.xz,boil.xy);c=mix(c,deep*.3,boil.z*smoothstep(3.4,.4,k)*.85);
c*=mix(vec3(.55,.75,1.25),vec3(1.),lum)*lum;c=mix(c,far,smoothstep(45.,130.,L));gl_FragColor=vec4(c,1.);
#include <colorspace_fragment>
}` })); this.sc.add(this.sea);
  }
  bakeSea() {
    const n = 160, S = this.span, pts: number[] = []; for (const o of this.tiles.values()) if (!isWater(o.t.t)) pts.push(o.g.position.x, o.g.position.z); const a = this.dt.image.data as unknown as Uint16Array;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n - 0.5) * 2 * S, z = ((j + 0.5) / n - 0.5) * 2 * S; let b = 1e9; for (let k = 0; k < pts.length; k += 2) { const dx = pts[k] - x, dz = pts[k + 1] - z, q = dx * dx + dz * dz; if (q < b) b = q; } a[j * n + i] = T.DataUtils.toHalfFloat(Math.min(20, Math.sqrt(b) - 1.72)); } this.dt.needsUpdate = true;
  }

  /* ---------------------------------------------------------------- state -> meshes */
  setRealm(g: GameLike) {
    SKIN.n = this.skin; const L = (this.look = tinted(LOOKS[g.realm] ?? LOOKS.known, this.skin)); this.realm = g.realm; if (this.skin) { const s = (INKS[g.realm] ?? INKS.known)[this.skin - 1].sea; L.sky = this.skin === 1 ? mix(mix(s[0], s[3], 0.5), '#000000', 0.4) : mix(s[0], '#000000', 0.3); L.sea = [s[0], s[1], s[2]]; L.foam = '#ffffff'; } this.inks(); const u = this.seaU; u.deep.value.set(L.sea[0]); u.mid.value.set(L.sea[1]); u.shal.value.set(L.sea[2]); u.foam.value.set(L.foam); u.far.value.set(L.sky); u.wav.value = L.wave; this.sc.background = new T.Color(L.sky); this.sc.fog = new T.Fog(L.sky, L.fog[0], L.fog[1]); this.mist(); this.sun.color.set(L.sun); this.hemi.color.set(L.hemi[0]); this.hemi.groundColor.set(L.hemi[1]); this.ren.toneMappingExposure = L.exp; this.setNight(false, true);
  }
  nightK = 0; private nightTo = 0; setNight(on: boolean, now = false) { const L = this.look, a = this.nightK, b = on ? 1 : 0; if (!now && this.nightTo === b) return; this.nightTo = b; const f = (t: number) => { const k = (this.nightK = a + (b - a) * t); this.sun.intensity = L.sunI * (1 - 0.72 * k); this.sun.color.set(mix(L.sun, '#8fb0ff', k * 0.8)); this.hemi.intensity = L.hemi[2] * (1 - 0.45 * k); (this.sc.background as T.Color).set(mix(L.sky, '#050b18', k * 0.75)); this.seaU.far.value.copy(this.sc.background as T.Color); (this.sc.fog as T.Fog).color.copy(this.sc.background as T.Color); this.seaU.lum.value = 1 - 0.55 * k; }; if (now) f(1); else if (a !== b) void this.tw(1400, f); }
  /** Makes the scene match a game state. Cheap when little has changed. */
  sync(g: GameLike, again = false) {
    this.state = g; const fresh = g.map !== this.mapId; if (fresh) { this.clear(); this.mapId = g.map; this.setRealm(g); }
    this.at.clear(); this.corners.clear(); for (const t of g.tiles) this.at.set(t.q + ',' + t.r, t); let moved = fresh; const seen = new Set<number>();
    for (const t of g.tiles) { seen.add(t.id); const kind = t.fog ? '?' : t.t; let cs = ''; const plain = kind === 'O'; if (!plain && kind !== 'F') for (let i = 0; i < 6; i++) { const c = this.corner(vid(t.q, t.r, i)); cs += c.v.y.toFixed(2) + (c.land ? 'l' : 's'); } const sig = `${t.q},${t.r},${kind},${t.mark ? 1 : 0},${cs}`; let o = this.tiles.get(t.id); if (!o || o.sig !== sig) { if (o) { toss(o.g); } o = this.makeTile(t, kind, sig); this.tiles.set(t.id, o); moved = true; } o.t = t; o.plate = t.plate; this.setTag(o, t.fog ? 0 : t.n); this.setOver(o, g, fresh); }
    for (const [id, o] of this.tiles) if (!seen.has(id)) { toss(o.g); this.tiles.delete(id); moved = true; }
    if (moved) { this.measure(fresh); this.bakeSea(); }
    this.syncPieces(g); this.syncCrown(g as any); this.syncHarbours(g); this.syncBeasts(g); this.syncWarn(g); this.seaU.tide.value = g.tide === 'high' ? 0.14 : g.tide === 'low' ? -0.06 : 0; this.setNight(!!g.isNight, fresh); this.busyUntil = performance.now() + 700; if (fresh) { if (!again) this.home(true); if (!this.warmed) { this.warmed = true; warm(this); } }
  }
  private warmed = false;
  clear() { for (const o of this.tiles.values()) toss(o.g); this.tiles.clear(); for (const b of this.builds.values()) toss(b.m); this.builds.clear(); for (const b of this.roads.values()) toss(b.m); this.roads.clear(); for (const b of this.beasts.values()) toss(b.wrap); this.beasts.clear(); if (this.witch) toss(this.witch); this.witch = null; this.harbs.forEach(toss); this.harbs = []; this.harbKey = ''; this.mapId = ''; this.setMarks([], null); this.ghost(''); this.crown = null; this.parts.count = this.fine.count = 0; this.pd = []; }
  corner(id: string) {
    let c = this.corners.get(id); if (c) return c; const [X, Y] = id.split(',').map(Number), p = vpos(id), h = hash(id); let n = 0, s = 0, seaN = 0;
    for (const [q, r] of tilesAround(X, Y)) { const t = this.at.get(q + ',' + r); if (!t || isWater(t.t)) seaN++; else { n++; s += H[t.fog ? '?' : t.t] ?? 0.5; } }
    const land = n === 3 && !seaN; c = { land, v: V3(p.x + (((h & 255) / 255) - 0.5) * 0.32, land ? (s / 3) * 0.8 : 0.2, p.z + ((((h >> 8) & 255) / 255) - 0.5) * 0.32) }; this.corners.set(id, c); return c;
  }
  makeTile(t: Tile, kind: string, sig: string): TO {
    const c = px(t.q, t.r), g = new T.Group(); g.position.copy(c); this.world.add(g); const cs = [0, 1, 2, 3, 4, 5].map((i) => { const k = this.corner(vid(t.q, t.r, i)); return { v: k.v.clone().sub(c), land: k.land }; }); const hx = new T.Shape(); cs.forEach((k, i) => (i ? hx.lineTo(k.v.x * 0.97, -k.v.z * 0.97) : hx.moveTo(k.v.x * 0.97, -k.v.z * 0.97))); const o: TO = { t, g, sig, y: H[kind] ?? 0.5, plate: t.plate, num: 0, lit: null, shape: new T.ShapeGeometry(hx) };
    seed(t.id * 17 + kind.charCodeAt(0) + t.q * 5 + t.r * 3); if (kind === 'O') return o; const L = this.look, P = new Pot();
    if (kind === 'F') { for (let i = 0; i < 5; i++) { const a = i * 1.26 + rnd(), d = rr(0.7, 1.15); P.add(GEO.ball, '#ff6a4d', Math.cos(a) * d, 0.06, Math.sin(a) * d, [0.1, 0.1, 0.1]); P.add(GEO.rod, '#fff8e8', Math.cos(a) * d, 0.17, Math.sin(a) * d, [0.02, 0.16, 0.02]); } for (let i = 0; i < 3; i++) { const a = rnd() * 6; P.add(GEO.ico, '#bfeaf4', Math.cos(a) * 0.75, 0.1, Math.sin(a) * 0.75, [0.2, 0.09, 0.05], a, 0, 0.5); P.add(GEO.c4, '#8fd0e0', Math.cos(a) * 0.75 - Math.cos(a) * 0.18, 0.06, Math.sin(a) * 0.75 + Math.sin(a) * 0.18, [0.07, 0.12, 0.02], a, 0, 0.9); } P.add(GEO.half, '#7a5236', 0.75, 0.2, -0.7, [0.34, 0.2, 0.16], 0.5, Math.PI); P.add(GEO.rod, '#5a3f2c', 0.75, 0.46, -0.7, [0.015, 0.55, 0.015]); P.add(GEO.box, '#fff2d8', 0.84, 0.52, -0.7, [0.22, 0.32, 0.015], 0.4); g.add((o.body = P.mesh())); o.y = 0.06; return o; }
    const ring: { v: T.Vector3; s: boolean }[] = [], y = o.y, deep = L.float ? -4.5 : -1.4;
    for (let i = 0; i < 6; i++) { const a = cs[i], b = cs[(i + 1) % 6], nt = this.at.get(t.q + NB[i][0] + ',' + (t.r + NB[i][1])), n = nt && !isWater(nt.t) ? nt : null, e = a.v.clone().lerp(b.v, 0.5); e.y = n ? (((H[n.fog ? '?' : n.t] ?? 0.5) + y) / 2) * 0.86 : 0.17; ring.push({ v: a.v, s: !a.land }, { v: e, s: !n }); const ic = kind === 'I', col = n ? '#6b4d40' : L.float ? mix(L.rock, '#7a6a5a', 0.4) : ic ? '#cfeaf4' : L.sand, lo = n ? '#3a2a28' : L.float ? '#6a6070' : mix(L.sand, L.sea[2], 0.65); for (const [u, w] of [[a.v, e], [e, b.v]]) { const f = (z: T.Vector3) => { const d = V3(z.x, 0, z.z).normalize().multiplyScalar(n ? 0.02 : L.float ? -0.55 : 0.6); return V3(z.x + d.x, n || L.float ? deep : -0.34, z.z + d.z); }; const U = f(u), V = f(w); P.tri(u, w, V, col, col, lo); P.tri(u, V, U, col, lo, lo); } }
    o.rim = ring.map((r) => r.v); const N = 12, base = L.top[kind] ?? '#888888', pt = (i: number, k: number) => { const z = ring[i % N].v; return V3(z.x * k, 0, z.z * k); }, mid: T.Vector3[] = [], inn: T.Vector3[] = [], top = V3(0, y, 0); for (let i = 0; i < N; i++) { const m = pt(i, 0.76), n = pt(i, 0.4); m.y = y + rr(-0.03, 0.04); n.y = y + rr(-0.02, 0.02); mid.push(m); inn.push(n); }
    for (let i = 0; i < N; i++) { const j = (i + 1) % N, sh = () => mix(base, rnd() < 0.5 ? '#ffffff' : '#12302f', rnd() * 0.1), ec = (k: number) => (ring[k].s ? (kind === 'I' ? '#f4fcff' : L.sand) : mix(base, '#c9b184', this.realm === 'hollow' ? 0.2 : 0.45)), s1 = sh(), s2 = sh(); P.tri(top, inn[j], inn[i], s1); P.tri(inn[i], inn[j], mid[j], s2); P.tri(inn[i], mid[j], mid[i], s1); P.tri(mid[i], mid[j], ring[j].v, s2, s2, ec(j)); P.tri(mid[i], ring[j].v, ring[i].v, s2, ec(j), ec(i)); }
    P.spots = SPOTS; if (t.mark && !t.fog) landmark(P, y, L, this.realm); else DRESS[kind]?.(P, y, L, this.realm); g.add((o.body = P.mesh())); if (P.cuts.length) o.cuts = P.cuts; if (!t.fog) { o.lit = lights({ t: kind, mark: t.mark }, y, L); if (o.lit) g.add(o.lit); } return o;
  }
  /** Numbers and signs keep a readable size when the camera is far away. */
  tagK = 1;
  sizeTag(s: T.Object3D, k = 1) { const [x, y] = s.userData.base ?? [0.86, 1]; s.scale.set(x * k * this.tagK, y * k * this.tagK, 1); }
  /** How many screen pixels one step on the map is, in the middle of the view. */
  px1 = 20; private tags() { const h = this.host.clientHeight || innerHeight, px1 = this.px1 = h / (2 * Math.tan((this.cam.fov * Math.PI) / 360) * Math.max(1, this.cam.position.distanceTo(this.ctl.target))), k = Math.max(1, Math.min(1.62, 27 / (0.86 * px1))); if (Math.abs(k - this.tagK) < 0.02) return; this.tagK = k; for (const o of this.tiles.values()) if (o.tag) this.sizeTag(o.tag); for (const x of this.harbs) if (x.userData.sign) this.sizeTag(x.userData.sign); }
  setTag(o: TO, n: number) { if (o.num === n) return; o.num = n; if (o.tag) { o.tag.removeFromParent(); o.tag.material.dispose(); o.tag = undefined; } if (!n) return; const s = new T.Sprite(new T.SpriteMaterial({ map: plaque(n), depthTest: false, fog: false, toneMapped: false })); s.center.set(0.5, 0); s.userData.base = [0.86, 1]; this.sizeTag(s); s.position.set(o.side ?? 0, o.y + 0.12, 0.14); s.renderOrder = 5; o.tag = onTop(s); o.g.add(s); }
  setOver(o: TO, g: any, fresh = false) {
    const t = o.t, shut = t.fog ? '' : shutWhy(g, t), dead = !!shut || (!t.fog && haunted(g, t)), rich = !shut && t.rich && t.rich.from <= g.round && t.rich.to >= g.round ? 'rich' : '', key = shut || rich; if (o.tag) o.tag.material.color.set(dead ? (this.skin ? '#aba4c2' : '#7d8a8c') : '#ffffff'); const was = o.wear; if (key === (was?.key ?? '')) { if (was && was.k < 1) was.set(1); return; } o.wear = undefined; const now = fresh || this.instant; if (was) { if (now) was.off(); else void was.fade(); } if (!key) return;
    const w = (o.wear = new Wear(this, o, key)); if (now) w.set(1); else void this.tw(700, (x) => { if (o.wear === w) w.set(Math.max(w.k, ease(x))); });
  }
  /** Lights up a tile: a soft wash with a bright rim. Change `material.opacity` to fade it. */
  lay(o: TO, col: string, op: number) { const mat = new T.ShaderMaterial({ ...SEE, depthWrite: false, depthTest: false, uniforms: { k: { value: op }, col: { value: new T.Color(col) }, t: clock }, vertexShader: 'varying vec2 l;void main(){l=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: RIM }), m = new T.Mesh(o.shape.clone(), mat); mat.opacity = op; m.onBeforeRender = () => { mat.uniforms.k.value = mat.opacity; }; m.rotation.x = -Math.PI / 2; m.position.y = o.y + 0.1; m.renderOrder = 3; o.g.add(m); return m; }
  measure(fresh: boolean) { const b = new T.Box3(); for (const o of this.tiles.values()) if (!isWater(o.t.t)) b.expandByPoint(o.g.position); b.getCenter(this.centre); this.centre.y = 0; this.radius = 0; for (const o of this.tiles.values()) if (!isWater(o.t.t)) this.radius = Math.max(this.radius, o.g.position.distanceTo(this.centre)); this.radius += 2.4; this.ctl.centre.copy(this.centre); this.ctl.reach = this.radius * 0.95; this.span = Math.max(24, Math.hypot(this.centre.x, this.centre.z) + this.radius + 14); this.seaU.span.value = this.span; const s = this.sun.shadow.camera, r = this.radius + 2; Object.assign(s, { left: -r, right: r, top: r, bottom: -r, near: 1, far: r * 5 }); s.updateProjectionMatrix(); this.sun.position.copy(this.centre).add(V3(-0.62, 1, 0.42).normalize().multiplyScalar(r * 2.4)); this.sun.target.position.copy(this.centre); void fresh; }
  pieceY(v: string) { return Math.max(this.corner(v).v.y, 0.2); }
  anchor(tile: number) { const o = this.tiles.get(tile); return o ? o.g : this.world; }
  syncPieces(g: GameLike) {
    const seen = new Set<string>(); for (const b of g.builds) { const t = g.tiles.find((x) => x.id === b.tile); if (!t) continue; const v = vid(t.q, t.r, b.c), id = `${b.p}:${b.tile}:${b.c}`; seen.add(id); const key = `${b.lv}|${v}|${this.pieceY(v).toFixed(2)}|${b.beacon ?? 0}`; let o = this.builds.get(id); if (!o || o.key !== key) { if (o) toss(o.m); seed(b.tile); const m = settlement(b.lv, COLORS[g.players[b.p].color], b.p).mesh(PIECE); o = { m, key }; if (b.beacon) { const l = beacon(b.beacon, COLORS[g.players[b.p].color]); m.add(l.g); o.spin = l.spin; } this.builds.set(id, o); } if (o.m.parent !== this.anchor(b.tile)) { const p = this.corner(v).v.clone().sub(px(t.q, t.r)); rehome(o.m, this.anchor(b.tile), p.x, this.pieceY(v), p.z, 1.4); } const br = b.lv < 3 && (b.brace ?? 0) >= g.round; if (br && !o.ring) { const r = new T.Mesh(new T.TorusGeometry(0.62, 0.05, 6, 22), glow('#ffe9b0', 0.9)); r.rotation.x = Math.PI / 2; r.position.y = 0.14; o.m.add(r); o.ring = r; } else if (!br && o.ring) { toss(o.ring); o.ring = undefined; } }
    for (const [id, o] of this.builds) if (!seen.has(id)) { toss(o.m); this.builds.delete(id); }
    const rs = new Set<string>(); for (const r of g.roads) { const t = g.tiles.find((x) => x.id === r.tile); if (!t) continue; const id = `${r.p}:${r.tile}:${r.e}`; rs.add(id); const a = this.corner(vid(t.q, t.r, r.e)), b = this.corner(vid(t.q, t.r, (r.e + 1) % 6)), n = this.at.get(t.q + NB[r.e][0] + ',' + (t.r + NB[r.e][1])), hy = (x?: Tile) => (x && !isWater(x.t) ? H[x.fog ? '?' : x.t] : 0), my = isWater(t.t) || !n || isWater(n.t) ? 0.2 : ((hy(t) + hy(n)) / 2) * 0.86, key = [a.v.y, b.v.y, my, t.q, t.r].map((x) => x.toFixed(2)).join(); let o = this.roads.get(id); if (o && o.key === key) { if (o.m.parent !== this.anchor(r.tile)) rehome(o.m, this.anchor(r.tile)); continue; } if (o) toss(o.m); const c = px(t.q, t.r), A = a.v.clone().sub(c), B = b.v.clone().sub(c), m = trailPot(A, A.clone().lerp(B, 0.5).setY(my), B, COLORS[g.players[r.p].color], r.boat).mesh(PIECE); this.anchor(r.tile).add(m); this.roads.set(id, { m, key }); }
    for (const [id, o] of this.roads) if (!rs.has(id)) { toss(o.m); this.roads.delete(id); }
  }
  crown: T.Group | null = null;
  /** The Heavy Crown floats over the leader's proudest settlement. */
  syncCrown(g: any) { const b = g.crown >= 0 ? [...g.builds].filter((x: any) => x.p === g.crown).sort((x: any, y: any) => y.lv - x.lv)[0] : null, o = b && this.builds.get(`${b.p}:${b.tile}:${b.c}`); if (!o) { if (this.crown) toss(this.crown); this.crown = null; return; } this.crown ??= crownModel(); if (this.crown.parent !== o.m) o.m.add(this.crown); this.crown.userData.y = [0, 1.05, 1.75, 2.35][b.lv]; }
  harbs: T.Group[] = [];
  /** Harbours travel with the land they are built on. */
  ride(ids: number[]) { const set = new Set(ids); for (const h of this.harbs) { const o = this.tiles.get(h.userData.tile); if (o && set.has(h.userData.tile)) o.g.attach(h); } this.harbKey = ''; }
  /** Where a harbour's sign stands: at the end of its dock, or beside it when a number is in the way (a dock that points at a shoal, or into a narrow channel). */
  private signAt(m: T.Vector3, d: T.Vector3, y: number) {
    const k = 1.5, up = (y: number, z: number) => y * 0.559 - z * 0.829, near = [...this.tiles.values()].filter((o) => o.num).map((o) => ({ o, c: px(o.t.q, o.t.r) })).filter(({ c }) => Math.hypot(c.x - m.x, c.z - m.z) < 4.5).map(({ o, c }) => ({ x: c.x, y: up(o.y + 0.12, c.z + 0.14) })); let best = V3(), low = 1e9;
    for (const s of [1.05, 0.75, 0.45, 1.35]) for (const u of [0, 0.4, -0.4, 0.75, -0.75, 1.1, -1.1]) {
      const x = m.x + d.x * s - d.z * u, z = m.z + d.z * s + d.x * u, b = up(y, z); let hit = 0; for (const n of near) { const w = Math.min(x + 0.625 * k, n.x + 0.43 * k) - Math.max(x - 0.625 * k, n.x - 0.43 * k), h = Math.min(b + 0.65 * k, n.y + k) - Math.max(b, n.y); if (w > 0 && h > 0) hit += (w * h) / (0.8125 * k * k); }
      const cost = (hit < 0.04 ? 0 : hit * 6) + Math.abs(s - 1.05) * 0.5 + Math.abs(u) * 0.5; if (cost < low - 1e-6) { low = cost; best = V3(x, y, z); }
    }
    return best;
  }
  syncHarbours(g: GameLike) {
    const key = g.layoutV + g.harbours.map((h) => h.tile + '.' + h.e + '.' + h.res).join() + [...this.tiles.values()].map((o) => (o.num ? `${o.t.q}.${o.t.r}` : '')).join(''); if (key === this.harbKey) return; this.harbKey = key; const old = new Map(this.harbs.map((x) => [x.userData.id as string, x.userData.sign?.position.clone().sub(x.userData.mid) as T.Vector3])); this.harbs.forEach(toss); this.harbs = [];
    for (const h of g.harbours) { const t = g.tiles.find((x) => x.id === h.tile); if (!t) continue; const a = this.corner(vid(t.q, t.r, h.e)).v, b = this.corner(vid(t.q, t.r, (h.e + 1) % 6)).v, m = a.clone().lerp(b, 0.5), c = px(t.q, t.r), d = V3(m.x - c.x, 0, m.z - c.z).normalize(), n = this.at.get(t.q + NB[h.e][0] + ',' + (t.r + NB[h.e][1])), inland = n && !isWater(n.t), ang = -Math.atan2(d.z, d.x), P = new Pot(), hg = new T.Group(); hg.userData.tile = h.tile; hg.userData.id = `${h.tile}.${h.e}.${h.res}`; hg.userData.mid = m; this.harb.add(hg); this.harbs.push(hg); seed(h.tile + h.e);
      if (inland) { P.add(GEO.c5, '#e8c07a', m.x, m.y + 0.28, m.z, [0.34, 0.6, 0.34]); P.add(GEO.box, '#8a5a3a', m.x + 0.3, m.y + 0.1, m.z + 0.12, [0.2, 0.18, 0.2]); } else { for (const v of [a, b]) { const s = V3(v.x, 0.2, v.z), e = m.clone().add(d.clone().multiplyScalar(0.95)), q = e.clone().sub(s); P.add(GEO.box, '#a07a52', (s.x + e.x) / 2, 0.2, (s.z + e.z) / 2, [q.length(), 0.05, 0.13], -Math.atan2(q.z, q.x)); } P.add(GEO.box, '#8a6342', m.x + d.x * 1.02, 0.2, m.z + d.z * 1.02, [0.5, 0.08, 0.6], ang); for (const s of [-1, 1]) P.add(GEO.rod, '#5a3f2c', m.x + d.x * 1.02 - d.z * 0.26 * s, 0.16, m.z + d.z * 1.02 + d.x * 0.26 * s, [0.04, 0.5, 0.04]); } hg.add(P.mesh());
      const s = new T.Sprite(new T.SpriteMaterial({ map: canvas('h' + h.res + '/' + SKIN.n, 200, 104, (x) => { const col = h.res < 0 ? '#f3f6ec' : RCOL[h.res]; if (SKIN.n) { x.textAlign = 'center'; if (SKIN.n === 1) { inkBox(x, 10, 9, 172, 80, h.res < 0 ? '#ffe23f' : col, 8, 4); inkEdge(x, 10, 9, 172, 80, 4, 8); x.font = '72px SevenC, Bangers'; } else { dabBox(x, 8, 6, 184, 92, h.res < 0 ? ['#fff1de', '#ffe3cd'] : [col, col, '#ffe3cd55'], 90 + h.res); x.font = '56px SevenP, Knewave'; } x.fillStyle = SKIN.n === 1 ? '#0d0620' : '#2a1160'; if (h.res < 0) x.fillText('3 : 1', 96, 74); else { x.fillText('2:1', 62, 74); paintIcon(x, 'r' + h.res, 142, 50, 66, x.fillStyle as string); } return; } x.fillStyle = '#0c2b2f'; x.beginPath(); x.roundRect(2, 2, 196, 100, 26); x.fill(); x.fillStyle = col; x.beginPath(); x.roundRect(9, 9, 182, 86, 20); x.fill(); x.fillStyle = '#0c2b2f'; x.textAlign = 'center'; x.font = '800 74px Grenze,Georgia,serif'; if (h.res < 0) x.fillText('3 : 1', 100, 76); else { x.fillText('2:1', 66, 76); paintIcon(x, 'r' + h.res, 147, 52, 72, '#0c2b2f'); } }), depthTest: false, fog: false, toneMapped: false })); s.center.set(0.5, 0); s.userData.base = [1.25, 0.65]; s.position.copy(inland ? m.clone().setY(m.y + 0.62) : this.signAt(m, d, 0.55)); const z = s.position.clone(), was = old.get(hg.userData.id)?.add(m); if (was && !this.instant && was.distanceTo(z) > 0.05) { s.position.copy(was); void this.tw(420, (t) => s.position.lerpVectors(was, z, ease(t))); } hg.userData.sign = s; this.sizeTag(s); s.renderOrder = 4; hg.add(onTop(s)); }
  }
  syncBeasts(g: GameLike) {
    const seen = new Set<string>(); g.creatures.forEach((c, i) => { const id = i + c.k; seen.add(id); const heads = c.k === 'hydra' ? 3 + Math.min(3, c.paid?.length ?? 0) : 0; let b = this.beasts.get(id); if (b && b.heads !== heads) { toss(b.wrap); b = undefined; } if (!b) this.beasts.set(id, (b = critter(c.k, heads))); const w = b.wrap; if (b.tile !== c.tile || w.parent !== this.anchor(c.tile)) { b.tile = c.tile; const o = this.tiles.get(c.tile); if (!o) return; o.g.add(w); this.seat(w, o); } const asleep = !c.helper && c.sleep >= g.round; w.visible = !asleep; });
    for (const [id, b] of this.beasts) if (!seen.has(id)) { toss(b.wrap); this.beasts.delete(id); }
    if (g.witch !== this.witchAt || !this.witch || this.witch.parent !== this.anchor(g.witch)) { const o = this.tiles.get(g.witch), from = this.witch && g.witch !== this.witchAt && !this.instant ? this.witch.getWorldPosition(V3()) : null; if (o) { if (!this.witch) { const P = new Pot(); seed(5); P.add(GEO.c7, '#4a2f7a', 0, 0.36, 0, [0.24, 0.72, 0.24]); P.add(GEO.ico, '#e8cdb0', 0, 0.76, 0.03, 0.13); P.add(cyl(1, 1, 9), '#2f1f52', 0, 0.86, 0, [0.26, 0.03, 0.26]); P.add(GEO.c7, '#2f1f52', 0.02, 1.08, 0, [0.14, 0.44, 0.14], 0, 0, -0.2); P.add(GEO.rod, '#7a5a40', 0.3, 0.5, 0.06, [0.02, 1, 0.02]); const l = new T.Mesh(GEO.ball, glow('#9affc0', 2.4)); l.userData.keep = true; l.scale.setScalar(0.09); l.position.set(0.3, 1.02, 0.06); const inn = new T.Group(); inn.add(P.mesh(), l); this.witch = new T.Group(); this.witch.add(inn); } o.g.add(this.witch); this.witch.position.set(-0.72, o.y, 0.6); this.witchAt = g.witch; if (from) this.witchFlies(o, from); } } this.tidy();
  }
  /** The witch rides her broom to the next tile. She never holds up the game. */
  private witchFlies(o: TO, from: T.Vector3) { const w = this.witch!, a = from.sub(o.g.position).applyAxisAngle(V3(0, 1, 0), -o.g.rotation.y), z = w.position.clone(), far = Math.hypot(a.x - z.x, a.z - z.z), at = this.witchAt; w.position.copy(a); void this.tw(Math.min(1900, 900 + far * 70), (t) => { if (this.witch !== w || this.witchAt !== at) return; const s = ease(t); w.position.lerpVectors(a, z, s); w.position.y += Math.sin(s * Math.PI) * (1.3 + far * 0.12); w.rotation.z = -Math.sin(s * Math.PI) * 0.35 * Math.sign(z.x - a.x || 1); if (t < 1 && Math.random() < 0.35) this.puff(w.getWorldPosition(V3()), { n: 1, col: ['#9affc0', '#c6a2ff'], spread: 0.2, up: 0.2, out: 0.2, g: 0.6, life: 0.9, s: 0.07 }); }); }
  /** Trees, wheat and huts make room where a creature or the witch stands, the number steps aside, and all of it is back when they leave. */
  tidy() {
    const at = new Map<number, number>(); for (const b of this.beasts.values()) if (b.tile >= 0 && b.wrap.visible) at.set(b.tile, 1); if (this.witch) at.set(this.witchAt, (at.get(this.witchAt) ?? 0) | 2);
    for (const [id, o] of this.tiles) { const want = at.get(id) ?? 0; o.side = want & 1 ? (want & 2 ? -0.2 : -0.42) : 0; if (o.tag && this.instant) o.tag.position.x = o.side; if (!o.cuts || !o.body || (o.bare ?? 0) === want) continue; o.bare = want; const geo = o.body.geometry; for (const n of ['position', 'brk']) { const p = geo.attributes[n] as T.BufferAttribute | undefined, a = p?.array as Float32Array; if (!p) continue; a.set((geo.userData[n] ??= a.slice())); for (const [k, i, j] of o.cuts) if (want & (1 << k)) a.fill(0, i, j); p.needsUpdate = true; } this.ren.shadowMap.needsUpdate = true; }
  }
  seat(w: T.Group, o: TO) { w.position.copy(stand(o)); w.scale.setScalar(SIZE); }
  /** Glowing cracks where the land will move next round. Whole islands glow along the shore, and rising sea floor glows from below. */
  syncWarn(g: GameLike) {
    if (this.warnMesh) { toss(this.warnMesh); this.warnMesh = null; } if (!g.warn) return; const w = new T.Group(), set = new Set<number>(g.warn.tiles), segs: [string, string, boolean][] = [];
    for (const t of g.tiles) if (set.has(t.id)) for (let e = 0; e < 6; e++) { const n = this.at.get(t.q + NB[e][0] + ',' + (t.r + NB[e][1])); if (n && set.has(n.id)) continue; segs.push([vid(t.q, t.r, e), vid(t.q, t.r, (e + 1) % 6), !!n && !isWater(n.t) && !isWater(t.t)]); }
    const inner = segs.some((s) => s[2]); for (const [x, y, land] of segs) { if (inner && !land) continue; const a = this.corner(x).v, b = this.corner(y).v, pts = [0, 0.25, 0.5, 0.75, 1].map((k) => a.clone().lerp(b, k).add(k && k < 1 ? V3((Math.random() - 0.5) * 0.24, 0, (Math.random() - 0.5) * 0.24) : V3())); for (const [wd, col, op] of [[0.34, '#ff5a1f', 0.45], [0.11, '#fff0b0', 1]] as const) for (let i = 0; i < 4; i++) { const p = pts[i], q = pts[i + 1], m = new T.Mesh(new T.BoxGeometry(p.distanceTo(q) + wd * 0.4, 0.04, wd), new T.MeshBasicMaterial({ ...SEE, color: col, opacity: op, depthTest: false, fog: false, toneMapped: false })); m.position.copy(p).lerp(q, 0.5); m.position.y = Math.max(m.position.y, 0.15) + 0.1; m.rotation.y = -Math.atan2(q.z - p.z, q.x - p.x); m.renderOrder = 4; m.userData.op = op; w.add(m); } } this.sc.add(w); this.warnMesh = w;
  }

  /* ---------------------------------------------------------------- choosing spots */
  private markCol = '#ffffff';
  setMarks(ms: Mark[], cb: ((m: Mark, at: number) => void) | null, color = '#ffffff') {
    for (const m of this.marks) if ((m.o as any).isMesh) toss(m.o); while (this.markMeshes.children.length) toss(this.markMeshes.children[0]); this.marks = []; this.markCb = cb; this.markCol = color; this.sel = ''; this.busyUntil = performance.now() + 400;
    for (const m of ms) { if (m.k === 't') { const o = this.tiles.get(+m.id); if (!o) continue; const l = this.lay(o, color, 0.35); this.marks.push({ m, o: l, p: o.g.position.clone().setY(o.y) }); continue; } const p = m.k === 'v' ? this.corner(m.id).v.clone() : m.id.split('|').map((v) => this.corner(v).v).reduce((a, b) => a.clone().lerp(b, 0.5)).clone(); p.y = Math.max(p.y, 0.2) + 0.2; const s = new T.Sprite(new T.SpriteMaterial({ map: dot(color, false), depthTest: false, fog: false, toneMapped: false })); s.userData.col = color; s.position.copy(p); s.renderOrder = 4.6; /* the numbers stay readable on top */ this.markMeshes.add(onTop(s)); this.marks.push({ m, o: s, p }); }
  }
  ghosted: T.Mesh | null = null; private ghostOf: ['camp' | 'town' | 'hold' | 'trail' | 'lane', string, string, number] | null = null;
  /** A see-through preview of the piece at the chosen spot. */
  ghost(what: '' | 'camp' | 'town' | 'hold' | 'trail' | 'lane', id = '', color = '#ffffff', p = 0) {
    if (this.ghosted) { this.ghosted.removeFromParent(); this.ghosted.geometry.dispose(); (this.ghosted.material as T.Material).dispose(); this.ghosted = null; } this.ghostOf = what && id ? [what, id, color, p] : null; if (!what || !id) return; seed(3); let m: T.Mesh;
    if (id.includes('|')) { const [a, b] = id.split('|').map((v) => this.corner(v).v), h = (this.under2(a, b)) || 0.2; m = trailPot(a.clone(), a.clone().lerp(b, 0.5).setY(h), b.clone(), color, what === 'lane').mesh(); } else { m = settlement(what === 'hold' ? 3 : what === 'town' ? 2 : 1, color, p).mesh(); m.position.copy(this.corner(id).v).setY(this.pieceY(id)); m.scale.setScalar(1.4); }
    m.material = new T.MeshLambertMaterial({ ...SEE, vertexColors: true, flatShading: true, opacity: 0.72, side: T.DoubleSide }); m.material.onBeforeCompile = (x) => { Object.assign(x.uniforms, LOOK0); }; m.castShadow = false; m.renderOrder = 6; this.sc.add(m); this.ghosted = m; void this.tw(260, (t) => m.scale.setScalar((id.includes('|') ? 1 : 1.4) * back(t)));
  }
  /** Ground height halfway along a path. */
  under2(a: T.Vector3, b: T.Vector3) { const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, ts = [...this.tiles.values()].map((o) => ({ o, d: Math.hypot(o.g.position.x - x, o.g.position.z - z) })).filter((k) => k.d < 2).map((k) => (isWater(k.o.t.t) ? 0 : k.o.y)); return ts.length < 2 || ts.includes(0) ? 0.2 : ((ts[0] + ts[1]) / 2) * 0.86; }
  select(id: string) { this.sel = id; this.busyUntil = performance.now() + 400; }
  screen(p: T.Vector3) { const v = p.clone().project(this.cam), r = this.ren.domElement.getBoundingClientRect(); return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height }; }
  tileScreen(id: number) { const o = this.tiles.get(id); return this.screen(o ? o.g.position.clone().setY(o.y + 0.8) : this.centre); }
  spotScreen(id: string) { const vs = id.split('|').map((v) => this.corner(v).v); return this.screen(vs.length > 1 ? vs[0].clone().lerp(vs[1], 0.5) : vs[0]); }
  /** The spot nearest to a finger or pointer, if one is close enough. */
  private nearest(x: number, y: number, reach: number) { let best: (typeof this.marks)[0] | null = null, bd = reach, next = Infinity; const tile = this.under(x, y); for (const m of this.marks) { if (m.m.k === 't') { if (tile === +m.m.id) return { best: m, bd: 0, next, tile }; continue; } const s = this.screen(m.p), d = Math.hypot(s.x - x, s.y - y); if (d < bd) { next = best ? bd : next; bd = d; best = m; } else if (d < next) next = d; } return { best, bd, next, tile }; }
  /** Said when a tap finds none of the marked spots. */
  onMiss: (() => void) | null = null;
  tap(x: number, y: number, reach: number, at = performance.now()) {
    const { best, bd, next, tile } = this.nearest(x, y, reach);
    if (!this.marks.length || !this.markCb) { this.onTile?.(tile); return; } if (!best) { this.onMiss?.(); return; }
    if (best.m.id !== this.sel && best.m.k !== 't' && reach > 40 && next - bd < 9 && this.gap(best) < 22 && this.ctl.canIn) { const g = this.gap(best); this.ctl.zoom(Math.max(0.3, g / 46), best.p); this.onNear?.(); return; } // too close together for a finger: go nearer first
    this.select(best.m.id); this.markCb(best.m, at);
  }
  onNear: (() => void) | null = null;
  /** The + and - buttons: towards the chosen spot, or else the middle of the view. */
  nearer(f: number) { const m = this.sel ? this.marks.find((x) => x.m.id === this.sel) : null; this.ctl.zoom(f, m?.p); }
  /** How far the next spot is on the screen. */
  private gap(a: (typeof this.marks)[0]) { const s = this.screen(a.p); let d = Infinity; for (const m of this.marks) if (m !== a) { const q = this.screen(m.p); d = Math.min(d, Math.hypot(q.x - s.x, q.y - s.y)); } return d; }
  /* A mouse shows beforehand what a click would do. */
  private at0: { x: number; y: number } | null = null; private hot = '';
  private point() { const a = this.at0; if (!a) return; this.at0 = null; if (a.x < 0) { this.hot = ''; return; } const pick = this.marks.length > 0 && !!this.markCb, k = this.nearest(a.x, a.y, 30); this.hot = pick && k.best ? k.best.m.id : ''; if (this.hot) this.busyUntil = Math.max(this.busyUntil, performance.now() + 300); this.ren.domElement.style.cursor = pick ? (k.best ? 'pointer' : '') : k.tile >= 0 && !this.turning ? 'pointer' : 'grab'; }
  /** The tile a finger is on. What it touches counts: a number, a creature's head or a mountain top, not the ground far behind it. A fingertip is wide, so right beside a creature counts as the creature. */
  under(x: number, y: number) {
    const r = this.ren.domElement.getBoundingClientRect(), ray = new T.Raycaster(), aim = (dx: number, dy: number) => ray.setFromCamera(new T.Vector2(((x + dx - r.left) / r.width) * 2 - 1, 1 - ((y + dy - r.top) / r.height) * 2), this.cam); ray.layers.enableAll(); aim(0, 0); const shown = (o: T.Object3D | null): boolean => !o || (o.visible && shown(o.parent)), hits = (o: T.Object3D) => ray.intersectObject(o, true).find((h) => shown(h.object));
    for (const [id, o] of this.tiles) if (o.tag && ray.intersectObject(o.tag, false).length) return id; for (const h of this.harbs) if (h.userData.sign && ray.intersectObject(h.userData.sign, false).length) return h.userData.tile as number;
    let b = -1, bd = Infinity; for (const [id, o] of this.tiles) { const h = hits(o.g); if (h && h.distance < bd) { bd = h.distance; b = id; } }
    for (const [dx, dy] of TIP) { let c = -1, cd = bd + 0.01; aim(dx, dy); for (const q of this.beasts.values()) { const h = q.tile >= 0 && hits(q.g); if (h && h.distance < cd) { cd = h.distance; c = q.tile; } } if (c >= 0) return c; } aim(0, 0); if (b >= 0) return b;
    const p = ray.ray.intersectPlane(new T.Plane(V3(0, 1, 0), -0.5), V3()); if (!p) return -1; bd = 1.8; for (const [id, o] of this.tiles) { const d = Math.hypot(o.g.position.x - p.x, o.g.position.z - p.z); if (d < bd) { bd = d; b = id; } } return b;
  }

  /* ---------------------------------------------------------------- camera */
  /** How close the camera can come with everything in view, and where it has to look so that sits in the middle of the free space. */
  private solve(near: number, p = this.pad) {
    const c = this.cam.clone(), w = this.host.clientWidth || innerWidth, h = this.host.clientHeight || innerHeight, m = Math.min(w, h) * 0.022, v = V3(), ps: T.Vector3[] = [];
    const swim = new Set([...this.beasts.values()].map((x) => x.tile)); for (const o of this.tiles.values()) { const wet = isWater(o.t.t), here = wet && swim.has(o.t.id); if (wet && !o.num && !here) continue; const q = o.g.position, r = here ? 1.5 : wet ? 0.7 : 1.9; for (const [x, z] of [[-r, 0], [r, 0], [0, -r], [0, r]]) ps.push(V3(q.x + x, 0.4, q.z + z)); } for (const x of this.harbs) if (x.userData.sign) { const q = x.userData.sign.position as T.Vector3; for (const k of [-0.8, 0.8]) ps.push(V3(q.x + k, 0.9, q.z)); }
    const x0 = (2 * (p.l + m)) / w - 1, x1 = 1 - (2 * (p.r + m)) / w, y0 = (2 * (p.b + m)) / h - 1, y1 = 1 - (2 * (p.t + m)) / h, H = Math.tan((c.fov * Math.PI) / 360), t = this.centre.clone(); let best = { d: 90, t: t.clone() }, lo = near, hi = 200;
    for (let i = 0; i < 13; i++) {
      const d = (lo + hi) / 2; let ok = false; for (let j = 0; j < 4; j++) { c.position.copy(t).addScaledVector(UP, d); c.lookAt(t); c.updateMatrixWorld(); let ax = 9, bx = -9, ay = 9, by = -9; for (const q of ps) { v.copy(q).project(c); ax = Math.min(ax, v.x); bx = Math.max(bx, v.x); ay = Math.min(ay, v.y); by = Math.max(by, v.y); } const ex = (ax + bx - x0 - x1) / 2, ey = (ay + by - y0 - y1) / 2; ok = bx - ax <= x1 - x0 && by - ay <= y1 - y0; if (Math.abs(ex) < 0.004 && Math.abs(ey) < 0.004) break; t.x += ex * H * c.aspect * d; t.z -= (ey * H * d) / UP.y; }
      if (ok) { hi = d; best = { d, t: t.clone() }; } else lo = d;
    } return best;
  }
  /** The two places the status chips can have (screen pixels), and whether they are at the bottom one. */
  chips: Record<'t' | 'b', number[]> | null = null; low = false; onLow: ((low: boolean) => void) | null = null; private chose = '';
  /** How many numbers and harbour signs would lie in this box, seen from this camera. */
  private hits([x0, y0, x1, y1]: number[], s: { d: number; t: T.Vector3 }) {
    const c = this.cam.clone(), w = this.host.clientWidth || innerWidth, h = this.host.clientHeight || innerHeight, v = V3(); c.position.copy(s.t).addScaledVector(UP, s.d); c.lookAt(s.t); c.updateMatrixWorld(); let n = 0;
    const see = (q: T.Vector3, a: number) => { v.copy(q).project(c); const x = ((v.x + 1) * w) / 2, y = ((1 - v.y) * h) / 2; if (x + a > x0 && x - a < x1 && y > y0 && y - 30 < y1) n++; };
    for (const o of this.tiles.values()) if (o.tag) see(o.tag.position.clone().add(o.g.position), 15); for (const x of this.harbs) if (x.userData.sign) see(x.userData.sign.position, 22); return n;
  }
  /** The closest view of the whole island that leaves room for the panels and hides no number under the status chips. They get the free corner, and keep it for the whole game. */
  fit(near = 14) {
    const p = this.pad, all = this.solve(near), c = this.chips, key = `${this.mapId}|${this.size}`; if (!c) return all;
    const clear = (k: 't' | 'b') => { for (let x = 0; x < 230; x += 22) { const s = x ? this.solve(near, { ...p, r: p.r + x }) : all; if (!this.hits(c[k], s)) return { x, s }; } return { x: 999, s: all }; };
    if (this.chose !== key) { const t = clear('t'); this.low = !!t.x && clear('b').x < t.x; this.chose = key; this.onLow?.(this.low); } return clear(this.low ? 'b' : 't').s;
  }
  /** The mist starts behind the island however far the camera has to stand, so big maps on small screens stay clear. */
  far = 0; mist(d = this.far) { this.far = d; this.ctl.maxDistance = Math.max(70, d * 1.3); const f = this.sc.fog as T.Fog | null, x = Math.max(0, d - 42); if (f && this.look) { f.near = this.look.fog[0] + x; f.far = this.look.fog[1] + x; } }
  home(now = false) { const { d, t } = this.fit(), c = t.clone().add(UP.clone().multiplyScalar(d)); this.mist(d); this.home0.copy(c); this.kept = null; this.ctl.rest = { t: t.clone(), d }; this.moved = false; if (now) { this.flight++; this.ctl.target.copy(t); this.cam.position.copy(c); this.ctl.update(); return Promise.resolve(); } return this.fly(t, c, 900); }
  /** The opening: from far out at sea, round the island, down to the table view. */
  intro() { const { d, t } = this.fit(), n = ++this.flight, p = V3(); this.mist(d); this.ctl.maxDistance = d * 1.8; this.kept = null; return this.tw(2700, (k) => { if (n !== this.flight) return; const s = ease(k), a = -1.5 * (1 - s), l = d * (1.75 - 0.75 * s), h = 0.5 + (UP.y - 0.5) * s, f = Math.sqrt(1 - h * h); p.set(Math.sin(a) * f, h, Math.cos(a) * f); this.ctl.target.copy(t); this.cam.position.copy(t).addScaledVector(p, l); }).then(() => this.mist(d)); }
  /** A view from which the whole island stays in sight while it turns. */
  orbit() {
    const w = this.host.clientWidth || innerWidth, h = this.host.clientHeight || innerHeight, p = this.pad, k = Math.tan((this.cam.fov * Math.PI) / 360), fh = Math.max(0.25, (h - p.t - p.b) / h), fw = Math.max(0.2, (w - p.l - p.r) / w), R = this.radius + 2.4, d = Math.max((R * 0.92) / (k * fh), (R * 1.04) / (k * this.cam.aspect * fw));
    this.flight++; this.kept = null; this.mist(Math.min(190, d)); this.ctl.still(); this.ctl.rest = { t: this.centre.clone(), d: Math.min(190, d) }; this.ctl.target.copy(this.centre); this.cam.position.copy(this.centre).addScaledVector(UP, Math.min(190, d)); this.ctl.update();
  }
  /** Slowly circles the island (home screen). Call it every frame through `turning`. */
  turning = false;
  flight = 0; held = 0;
  /** Is the player holding the camera right now, or only just let go? */
  busyHands() { return performance.now() - this.held < 1600; }
  fly(t: T.Vector3, c: T.Vector3, ms: number) { this.ctl.still(); const n = ++this.flight, a = this.ctl.target.clone(), b = this.cam.position.clone(); return this.tw(ms, (k) => { if (n !== this.flight) return; const s = ease(k); this.ctl.target.lerpVectors(a, t, s); this.cam.position.lerpVectors(b, c, s); }); }
  kept: { t: T.Vector3; c: T.Vector3 } | null = null;
  /** Moves in on some places; `unlook` goes back to where the player had the camera. */
  /** Height of the banner over the top of the map, so the thing it talks about is framed below it. */
  cover = 0;
  lookPts(ps: T.Vector3[], tight = 1, ms = 800) { if (!ps.length || this.busyHands()) return Promise.resolve(); this.kept ??= { t: this.ctl.target.clone(), c: this.cam.position.clone() }; const b = new T.Box3().setFromPoints(ps), t = b.getCenter(V3()).setY(0), k = Math.max(4.5, b.getSize(V3()).length() / 2 + 3) * tight, h = this.host.clientHeight || innerHeight, w = this.host.clientWidth || innerWidth, up = Math.min(this.cover, h * 0.2), free = Math.min((h - this.pad.t - this.pad.b - up) / h, ((w - this.pad.l - this.pad.r) / h)), d = Math.min(this.cam.position.distanceTo(this.ctl.target) * (1.02 + (1.3 * up) / h), Math.max(17, k / (Math.tan((this.cam.fov * Math.PI) / 360) * Math.max(0.4, Math.min(1, free))))), dir = this.cam.position.clone().sub(this.ctl.target).normalize(); t.add(V3(-dir.x, 0, -dir.z).normalize().multiplyScalar(((up / h) * d * Math.tan((this.cam.fov * Math.PI) / 360)) / Math.max(0.3, dir.y))); return this.fly(t, t.clone().add(dir.multiplyScalar(d)), ms); }
  lookAt(ids: number[], tight = 1, ms = 800) { return this.lookPts(ids.map((i) => this.tiles.get(i)?.g.position).filter(Boolean) as T.Vector3[], tight, ms); }
  /** Slides over to a corner or path without zooming. */
  lookSpot(id: string) { if (this.busyHands()) return Promise.resolve(); this.kept ??= { t: this.ctl.target.clone(), c: this.cam.position.clone() }; const t = this.spot(id).setY(0), o = this.cam.position.clone().sub(this.ctl.target); return this.fly(t, t.clone().add(o), 600); }
  async unlook() { const k = this.kept; if (!k) return; if (!this.moved) return this.home(); const n = this.flight + 1; await this.fly(k.t, k.c, 700); if (this.flight === n) this.kept = null; }
  /** Where a corner or path is. */
  spot(id: string) { const v = id.split('|').map((x) => this.corner(x).v); return v.length > 1 ? v[0].clone().lerp(v[1], 0.5) : v[0].clone(); }
  /** Is a spot comfortably on screen, clear of the panels? */
  seen(id: string) { const p = this.spotScreen(id), r = this.ren.domElement.getBoundingClientRect(), m = 46, q = this.pad; return p.x > r.left + q.l + m && p.x < r.right - q.r - m && p.y > r.top + q.t + m && p.y < r.bottom - q.b - m; }
  /** The corner a settlement stands on. */
  vertexOf(b: { tile: number; c: number }) { const t = this.tiles.get(b.tile)?.t; return t ? vid(t.q, t.r, b.c) : ''; }

  /* ---------------------------------------------------------------- particles */
  /** Little bits flying about. `st` stretches them along their way (rain, sparks), `drift` is wind. */
  puff(at: T.Vector3, o: { n?: number; col: string[]; spread?: number; up?: number; out?: number; g?: number; life?: number; s?: number; st?: number; drift?: number }) { for (let i = 0; i < (o.n ?? 12); i++) { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * (o.spread ?? 0.3), l = (o.life ?? 0.9) * (0.6 + Math.random() * 0.7), k = Math.random() * (o.out ?? 1); this.spark(V3(at.x + Math.cos(a) * d, at.y, at.z + Math.sin(a) * d), V3(Math.cos(a) * k, (o.up ?? 2) * (0.6 + Math.random() * 0.7), Math.sin(a) * k), o.col[Math.floor(Math.random() * o.col.length)], (o.s ?? 0.09) * (0.6 + Math.random() * 0.8), l, o.g ?? 5, o.st, o.drift); } }
  spark(p: T.Vector3, v: T.Vector3, col: string, s: number, life: number, g = 3, st = 0, w = 0) { if (this.pd.length < 1400) this.pd.push({ p: p.clone(), v: v.clone().setX(v.x + w), g, life, max: life, s, spin: Math.random() * 9, st, w, c: shade(col) }); }
  stream(ms: number, every: number, f: () => void) { if (calm() || this.instant) return; this.emitters.add({ until: this.time + ms / 1000, every, acc: 0, f }); }
  emit(dt: number) { for (const e of [...this.emitters]) { if (this.time > e.until) { this.emitters.delete(e); continue; } e.acc += dt; let n = 0; while (e.acc > e.every && n++ < 6) { e.acc -= e.every; e.f(); } } const m = PM, q = PQ, s = PS, eu = PE, dir = PD, tiny = this.skin === 1 ? (6.6 * Math.tan((this.cam.fov * Math.PI) / 360)) / (this.host.clientHeight || innerHeight) : 0; let n = 0, f = 0; this.pd = this.pd.filter((p) => (p.life -= dt) > 0); for (const p of this.pd) { p.v.y -= p.g * dt; p.p.addScaledVector(p.v, dt); const k = p.life / p.max; const z = p.s * Math.min(1, k * 2.2); if (p.st) { s.set(z, z * p.st, z); q.setFromUnitVectors(UPV, dir.copy(p.v).normalize()); } else { s.setScalar(z); q.setFromEuler(eu.set(p.spin * k, p.spin, 0)); } m.compose(p.p, q, s); const small = tiny > 0 && z < tiny * p.p.distanceTo(this.cam.position), to = small ? this.fine : this.parts, i = small ? f++ : n++; to.setMatrixAt(i, m); to.setColorAt(i, p.c); } this.parts.count = n; this.fine.count = f; for (const x of [this.parts, this.fine]) { x.instanceMatrix.needsUpdate = true; if (x.instanceColor) x.instanceColor.needsUpdate = true; } }
  pos(id: number, up = 0.3) { const o = this.tiles.get(id); return o ? o.g.position.clone().setY(o.y + up) : this.centre.clone(); }

  /* ---------------------------------------------------------------- dice */
  diceZ = 1; blobs: T.Mesh[] = [];
  makeDice() {
    const box = new RoundedBoxGeometry(1, 1, 1, 5, 0.16); for (let i = 0; i < 2; i++) { const m = new T.Mesh(box), k = new T.Mesh(new T.PlaneGeometry(2, 2)); k.rotation.x = -Math.PI / 2; k.position.y = -0.52; this.diceScene.add(k, m); this.dice.push(m); this.blobs.push(k); }
    this.diceScene.add(new T.HemisphereLight('#ffffff', '#8a7a6a', 2.1)); const l = new T.DirectionalLight('#fff2dc', 2.6); l.position.set(-4, 8, 3); this.diceScene.add(l); this.dressDice();
  }
  private dressDice() { const d = diceSkin(this.skin, this.print.u); for (const m of this.dice) { m.material = d.faces; m.clear(); if (d.edge) { const e = new T.Mesh(m.geometry, d.edge); e.scale.setScalar(d.wide); m.add(e); } } for (const k of this.blobs) k.material = d.shadow(); }
  async rollDice(a: number, b: number, hold = 900) {
    const UP: Record<number, [number, number, number]> = { 3: [0, 0, 0], 4: [Math.PI, 0, 0], 1: [0, 0, Math.PI / 2], 6: [0, 0, -Math.PI / 2], 2: [-Math.PI / 2, 0, 0], 5: [Math.PI / 2, 0, 0] }, low = this.diceZ; this.diceOn++; const put = (sc: number) => this.dice.forEach((d, i) => { const k = this.blobs[i], h = Math.max(0, d.position.y); d.scale.setScalar(sc); k.position.set(d.position.x + h * 0.25, -0.52, d.position.z + 0.12); k.scale.setScalar(sc * (1 + h * 0.22)); (k.material as T.MeshBasicMaterial).opacity = sc / (1 + h * 0.9); });
    await this.tw(1050, (t) => { this.dice.forEach((d, i) => { const e = UP[i ? b : a], k = 1 - out(t), s = Math.abs(Math.cos(t * 9.42)) * (1 - t); d.position.set((i ? 0.72 : -0.72) + k * (i ? 7 : 5.6), s * 3, low + k * (i ? 2.4 : 3.4)); d.rotation.set(e[0] + k * 13, e[1] + k * 9 * (i ? 1 : -1), e[2] + k * 11); }); put(1); }); await this.wait(hold); await this.tw(220, (t) => put(1 - t * 0.98)); this.diceOn--;
  }

  /* ---------------------------------------------------------------- effects */
  async glowTiles(ids: number[], col = '#fff3b0', ms = 2200, lift = true) { const os = ids.map((i) => this.tiles.get(i)!).filter(Boolean), ls = os.map((o) => this.lay(o, col, 0)), y0 = os.map((o) => o.g.position.y); const set = (t: number) => ls.forEach((l, i) => { (l.material as any).opacity = 0.6 * t; if (lift && !isWater(os[i].t.t)) os[i].g.position.y = y0[i] + 0.26 * t; }); await this.tw(320, set); await this.wait(ms); await this.tw(320, (t) => set(1 - t)); ls.forEach(toss); }
  pop(kind: 'v' | 'e', id: string) { const p = kind === 'v' ? this.corner(id).v : this.corner(id.split('|')[0]).v.clone().lerp(this.corner(id.split('|')[1]).v, 0.5); this.puff(p.clone().setY(p.y + 0.15), { n: 16, col: ['#e8d8b8', '#c9b48a', '#ffffff'], out: 1.8, up: 1.6, s: 0.1 }); let m: T.Mesh | null = null; const near = p; for (const o of [...this.builds.values(), ...this.roads.values()]) { const w = o.m.getWorldPosition(V3()); if (kind === 'v' && Math.hypot(w.x - near.x, w.z - near.z) < 0.4) m = o.m; } if (!m) return Promise.resolve(); const x = m, s = 1.4; return this.tw(480, (t) => x.scale.setScalar(Math.max(0.01, s * back(t)))); }
  async sink(id: number) { const o = this.tiles.get(id); if (!o) return; if (o.tag) o.tag.visible = false; this.shake = 0.1; this.stream(1800, 0.03, () => this.puff(o.g.position.clone().setY(0.2), { n: 3, col: ['#ffffff', this.look.sea[2]], spread: 1.7, up: 2, s: 0.12 })); await this.tw(1900, (t) => { o.g.position.y = -3 * ease(t); o.g.rotation.z = 0.12 * t; }); this.shake = 0; await this.wait(700); }
  async rise(id: number) { const o = this.tiles.get(id); if (!o) return; this.shake = 0.1; this.stream(1800, 0.03, () => this.puff(o.g.position.clone().setY(0.2), { n: 3, col: ['#ffffff', this.look.sea[2], this.look.sand], spread: 1.7, up: 2.2, s: 0.12 })); await this.tw(1900, (t) => { o.g.position.y = -3 * (1 - out(t)); }); o.g.position.y = 0; this.shake = 0; await this.wait(700); }
  /** The glowing crack fades once the land has broken along it. */
  fadeWarn(ms = 500) { const w = this.warnMesh; if (!w) return; this.warnMesh = null; void this.tw(ms, (t) => w.children.forEach((c: any) => (c.material.opacity = c.userData.op * (1 - t)))).then(() => toss(w)); }
  /** Numbers of fishing spots hide while land sails over them. */
  shy(moving: TO[]) { for (const o of this.tiles.values()) if (o.tag && isWater(o.t.t)) o.tag.visible = !moving.some((m) => m !== o && Math.hypot(m.g.position.x - o.g.position.x, m.g.position.z - o.g.position.z) < 3); }
  /** Middle points of all land that is not part of a moving piece. */
  others(ids: Set<number>): XZ[] { return [...this.tiles.values()].filter((o) => !ids.has(o.t.id) && !isWater(o.t.t)).map((o) => [o.g.position.x, o.g.position.z]); }
  /** Slides land along open water. If other land is close by, it steps aside first, so nothing ever passes over anything. */
  async drift(ids: number[], dir: number, ms = 3000, rough = true, steps = 1) {
    const os = ids.map((i) => this.tiles.get(i)!).filter(Boolean), d = px(NB[dir][0], NB[dir][1]).multiplyScalar(steps), set = new Set(ids), p0 = os.map((o) => o.g.position.clone()), way: XZ[] = [[0, 0], ...wayAlong(p0.map((p): XZ => [p.x, p.z]), this.others(set), [d.x, d.z])], len = way.slice(1).map((w, i) => Math.hypot(w[0] - way[i][0], w[1] - way[i][1])), all = len.reduce((a, b) => a + b, 0) || 1; this.ride(ids); this.fadeWarn(); let n = 0; if (rough) this.shake = 0.14; const at = V3();
    this.stream(ms, 0.03, () => { const o = os[Math.floor(Math.random() * os.length)]; if (o) this.puff(o.g.position.clone().setY(0.2), { n: 2, col: ['#ffffff', this.look.sea[2], rough ? '#b8a08a' : '#ffffff'], spread: 1.8, up: 1.6, s: 0.12 }); });
    await this.tw(ms, (t) => { let l = ease(t) * all, i = 0; while (i < len.length - 1 && l > len[i]) l -= len[i++]; const k = len[i] ? Math.min(1, l / len[i]) : 1; at.set(way[i][0] + (way[i + 1][0] - way[i][0]) * k, 0, way[i][1] + (way[i + 1][1] - way[i][1]) * k); if (t >= 1) at.set(d.x, 0, d.z); os.forEach((o, j) => { o.g.position.copy(p0[j]).add(at); o.g.position.y = rough ? Math.sin(t * 40 + j) * 0.03 * (1 - t) : Math.sin(t * 6.3) * 0.1; }); if (++n % 4 === 0) { this.bakeSea(); this.shy(os); } }); this.shake = 0; this.shy([]); os.forEach((o) => (o.sig = ''));
  }
  /** Shows whose piece just appeared: two rings in their colour and their name above it. */
  async ring(id: string, color: string, name = '') {
    const p = this.spot(id), g = new T.Group(); g.position.copy(p).setY(Math.max(p.y, 0.2) + 0.12); const rs = [0, 1].map(() => { const m = new T.Mesh(new T.RingGeometry(0.8, 1, 40).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ ...SEE, color, depthTest: false, fog: false, toneMapped: false })); m.renderOrder = 7; g.add(m); return m; });
    if (name) { const w = 40 + name.length * 27, s = new T.Sprite(new T.SpriteMaterial({ map: canvas(`nm${name}${color}${SKIN.n}`, w, 72, (x) => { x.textAlign = 'center'; if (SKIN.n === 1) { inkBox(x, 8, 6, w - 18, 56, color, 5, 4); inkEdge(x, 8, 6, w - 18, 56, 4, 6); x.fillStyle = '#0d0620'; x.font = '42px SevenC, Bangers'; } else if (SKIN.n === 2) { dabBox(x, 8, 2, w - 16, 68, [color, color, mix(color, '#ffffff', 0.25)], 5 + name.length); x.fillStyle = '#1a0836'; x.font = '34px SevenP, Knewave'; } else { x.beginPath(); x.roundRect(2, 2, w - 4, 68, 30); x.fillStyle = '#062a2f'; x.fill(); x.lineWidth = 6; x.strokeStyle = color; x.stroke(); x.fillStyle = '#ffffff'; x.font = '800 42px "Alegreya Sans",sans-serif'; } x.fillText(name, w / 2, 50); }), depthTest: false, fog: false, toneMapped: false, transparent: true })); s.center.set(0.5, 0); s.position.y = 1.7; s.renderOrder = 9; s.scale.set((w / 72) * 0.74, 0.74, 1); g.add(onTop(s)); }
    this.sc.add(g); await this.tw(1900, (t) => { rs.forEach((m, i) => { const k = (t * 1.6 + i * 0.5) % 1; m.scale.setScalar(0.35 + k * 1.5); (m.material as any).opacity = (1 - k) * Math.min(1, (1 - t) * 5); }); for (const c of g.children) if ((c as any).isSprite) (c as any).material.opacity = Math.min(1, t * 8, (1 - t) * 6); }); toss(g);
  }
  /** All settlements and trails spring up, one after the other. */
  popAll() { const ms = [...[...this.roads.values()].map((o) => ({ m: o.m, s: 1 })), ...[...this.builds.values()].map((o) => ({ m: o.m, s: 1.4 }))]; if (!ms.length) return Promise.resolve(); return this.tw(1500, (t) => ms.forEach((x, i) => { const k = Math.max(0, Math.min(1, (t - (i / ms.length) * 0.65) / 0.35)); x.m.scale.setScalar(k ? Math.max(0.01, x.s * back(k)) : 0.01); })); }
}
/** The up-to-three tile positions that meet at a corner id. */
export function tilesAround(X: number, Y: number): [number, number][] {
  const o: [number, number][] = []; const CX = [0, 1, 1, 0, -1, -1], CY = [-2, -1, 1, 2, 1, -1]; for (let c = 0; c < 6; c++) { const r = (Y - CY[c]) / 3; if (!Number.isInteger(r)) continue; const q = (X - CX[c] - r) / 2; if (Number.isInteger(q)) o.push([q, r]); } return o;
}
void eid;
