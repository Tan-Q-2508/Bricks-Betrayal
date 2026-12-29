// Weather and disasters: how land looks while it is broken, burnt, flooded or frozen, and how it gets that way.
import * as T from 'three';
import type { Board, TO } from './board';
import { NB, isWater } from '../../engine/hex';
import { critter } from './moves';
import { beast4, rock } from './dress';
import { GEO, LOOK0, Pot, SEE, SOLID, V3, canvas, ease, glow, mix, out, rnd, rr, seed, toss } from './kit';

const clamp = (x: number) => Math.max(0, Math.min(1, x)), step = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, R = Math.random;
/** Time for everything that shimmers by itself. */
export const clock = { value: 0 };

/* ------------------------------------------------------------------ what has happened to a tile */
interface Kind { tint: string; k: number; top?: string; tk?: number; hot?: string; hk?: number; spots?: boolean; brk?: 'crack' | 'fall'; water?: [string, string]; lift?: number; round?: boolean; pile?: boolean; dry?: number }
const wet = (a: string, lift = 0.24): Kind => ({ tint: '#5c8f98', k: 0.42, water: [a, '#ffffff'], lift });
const KINDS: Record<string, Kind> = {
  quake: { tint: '#8a7468', k: 0.5, brk: 'crack', dry: 0.45 }, sinkhole: { tint: '#5a463e', k: 0.6, brk: 'fall' }, ash: { tint: '#6a605c', k: 0.75, top: '#4b4443', tk: 0.8 }, fire: { tint: '#362a26', k: 0.92, hot: '#ff4a10', hk: 1.7, spots: true },
  drought: { tint: '#d9a463', k: 0.86, top: '#b97f4c', tk: 0.42, dry: 0.8 }, moors: { tint: '#9a9a8c', k: 0.75 }, blizzard: { tint: '#c6d9e6', k: 0.4, top: '#f7fcff', tk: 0.96 }, landslide: { tint: '#9a8878', k: 0.7, pile: true }, cavein: { tint: '#8f8288', k: 0.7, pile: true },
  dirt: { tint: '#6a4a94', k: 0.65, hot: '#9a5cff', hk: 0.14 }, wave: wet('#3fb2cf', 0.3), flood: wet('#4aa3c4', 0.26), river: wet('#4aa3c4'), tide: wet('#3fb2cf', 0.2), redtide: { tint: '#c0606a', k: 0.35, water: ['#c22f3c', '#ffb0a8'], lift: 0.14, round: true }, winter: { tint: '#c6d9e6', k: 0.5, top: '#f7fcff', tk: 0.96 }, poison: { tint: '#9a70a8', k: 0.35, water: ['#7a3a8a', '#e0b0ff'], lift: 0.14, round: true }, rich: { tint: '#ffe9a8', k: 0.14, hot: '#ffc93a', hk: 0.13 },
};
const PATCH = `#include <normal_fragment_maps>
{ float up=smoothstep(.2,.75,dot(normal,normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz))), lum=dot(diffuseColor.rgb,vec3(.3,.59,.11));
diffuseColor.rgb=mix(diffuseColor.rgb,tint*(.3+1.35*lum),tintK*uK); diffuseColor.rgb=mix(diffuseColor.rgb,top,up*topK*uK);
if(dry>0.){vec2 q=vP.xz*2.1+vec2(sin(vP.z*2.7),sin(vP.x*3.1))*.35, c=floor(q); float a=9.,b=9.; for(int i=-1;i<2;i++)for(int j=-1;j<2;j++){vec2 o=vec2(float(i),float(j)), h=c+o; vec2 r=o+.5+.42*sin(vec2(dot(h,vec2(127.1,311.7)),dot(h,vec2(269.5,183.3))))-(q-c); float d=dot(r,r); if(d<a){b=a;a=d;}else if(d<b)b=d;} diffuseColor.rgb*=1.-dry*uK*up*smoothstep(.13,.02,sqrt(b)-sqrt(a));}
float n=sin(vP.x*5.1+sin(vP.z*3.7))*sin(vP.z*4.3+sin(vP.x*6.1)+vP.y*3.), g=spots>.5?smoothstep(.5,.95,n)*(.55+.45*sin(uT*3.1+vP.x*4.+vP.z*3.)):.7+.3*sin(uT*2.2);
totalEmissiveRadiance+=hot*(hotK*uK*g); }`;
function coat(c: Kind) {
  const u = { uK: { value: 0 }, uT: clock, tint: { value: new T.Color(c.tint) }, tintK: { value: c.k }, top: { value: new T.Color(c.top ?? c.tint) }, topK: { value: c.tk ?? 0 }, hot: { value: new T.Color(c.hot ?? '#000') }, hotK: { value: c.hk ?? 0 }, spots: { value: c.spots ? 1 : 0 }, dry: { value: c.dry ?? 0 } };
  const m = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide }), brk = !!c.brk;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u, LOOK0); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uK;varying vec3 vP;${brk ? 'attribute vec3 brk;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvP=position;${brk ? 'transformed+=brk*uK;' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uK,uT,tintK,topK,hotK,spots,dry;uniform vec3 tint,top,hot;varying vec3 vP;').replace('#include <normal_fragment_maps>', PATCH);
  }; m.customProgramCacheKey = () => 'coat' + brk; return { m, u };
}
/** Splits a tile into loose pieces. The rim stays put, so settlements and trails keep their footing. */
function shatter(g: T.BufferGeometry, how: 'crack' | 'fall', id: number) {
  seed(id * 5 + 11); const p = g.userData.position ? new T.BufferAttribute(g.userData.position as Float32Array, 3) : (g.attributes.position as T.BufferAttribute), brk = new Float32Array(p.count * 3), fall = how === 'fall', n = fall ? 11 : 8, eu = new T.Euler(), v = V3(), c = V3();
  const S = Array.from({ length: n }, (_, i) => { const a = (i / (n - 1)) * 6.283 + rr(-0.3, 0.3), d = i === n - 1 ? 0 : rr(0.75, 1.15); return { x: Math.cos(a) * d, z: Math.sin(a) * d, y: fall ? -rr(1.6, 3) : rr(-0.3, 0.05), q: new T.Quaternion().setFromEuler(eu.set(rr(-1, 1) * (fall ? 0.7 : 0.2), rr(-0.12, 0.12), rr(-1, 1) * (fall ? 0.7 : 0.2))), o: fall ? -0.15 : 0.07 }; });
  for (let i = 0; i < p.count; i += 3) { c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(p, i + k)); c.multiplyScalar(1 / 3); let s = S[0], b = 9; for (const x of S) { const d = Math.hypot(x.x - c.x, x.z - c.z); if (d < b) { b = d; s = x; } }
    for (let k = 0; k < 3; k++) { v.fromBufferAttribute(p, i + k); const w = 1 - step(1.32, 1.66, Math.hypot(v.x, v.z)), y0 = 0.5, e = V3(v.x - s.x, v.y - y0, v.z - s.z).applyQuaternion(s.q); brk[(i + k) * 3] = (e.x + s.x * (1 + s.o) - v.x) * w; brk[(i + k) * 3 + 1] = (e.y + y0 + s.y - v.y) * w; brk[(i + k) * 3 + 2] = (e.z + s.z * (1 + s.o) - v.z) * w; } }
  g.setAttribute('brk', new T.BufferAttribute(brk, 3)); delete g.userData.brk;
}
const SHEET = `uniform float k,t,soft;uniform vec3 col,foam;varying vec2 w,l;
float n2(vec2 p){return sin(p.x*1.7+sin(p.y*1.3+t*.9))*sin(p.y*1.9+sin(p.x*1.1-t*.7));}
void main(){float a=n2(w*1.35+t*.12),b=n2(w.yx*2.3-t*.2),n=smoothstep(.11,.0,abs(a*.65+b*.35-.1));vec3 c=mix(col*.8,col*1.18,a*.5+.5);c=mix(c,foam,n*.55);float e=soft>.5?smoothstep(1.7,.9,length(l)):1.;gl_FragColor=vec4(c,k*e*(.62+n*.3));
#include <colorspace_fragment>
}`;
/** Moving water lying on a tile. */
function sheet(o: TO, [col, foam]: [string, string], round = false) {
  const m = new T.Mesh(o.shape.clone(), new T.ShaderMaterial({ ...SEE, depthWrite: false, uniforms: { k: { value: 0 }, t: clock, soft: { value: round ? 1 : 0 }, col: { value: new T.Color(col) }, foam: { value: new T.Color(foam) } }, vertexShader: 'varying vec2 w,l;void main(){l=position.xy;vec4 p=modelMatrix*vec4(position,1.);w=p.xz;gl_Position=projectionMatrix*viewMatrix*p;}', fragmentShader: SHEET }));
  m.rotation.x = -Math.PI / 2; m.scale.setScalar(1 / 0.97); m.renderOrder = 2; return m;
}
/** A hole in the ground: layers of earth that get darker towards the middle, with the side facing the sun a little lighter. */
function hole(o: TO) {
  const P = new Pot(), rim = o.rim!, N = rim.length, at = (i: number, k: number, y: number) => { const v = rim[i % N], j = k > 0.9 || k < 0.1 ? 0 : (((i % N) * 7 + Math.round(k * 10) * 3) % 5) * 0.022 - 0.044; return V3(v.x * (k + j), Math.max(0.2, v.y - 0.05) * (1 - y) + 0.2 * y, v.z * (k + j)); }, S: [number, number, string][] = [[0.985, 0, '#8a6450'], [0.84, 0.35, '#64463c'], [0.62, 0.7, '#432e2c'], [0.38, 0.9, '#2a1c20'], [0, 1, '#160e14']];
  for (let r = 0; r < S.length - 1; r++) for (let i = 0; i < N; i++) { const [a, ya, ca] = S[r], [b, yb, cb] = S[r + 1], m = V3().addVectors(rim[i], rim[(i + 1) % N]).normalize(), sun = 0.16 * (m.x * 0.83 - m.z * 0.56), f = (c: string) => mix(c, sun > 0 ? '#d8a884' : '#000000', Math.abs(sun) * (1.6 - r * 0.3)), A = at(i, a, ya), B = at(i + 1, a, ya), C = at(i + 1, b, yb), D = at(i, b, yb), c1 = f(ca), c2 = f(mix(ca, cb, 0.55)); P.tri(A, D, B, c1); if (b) P.tri(B, D, C, c2); }
  const m = P.mesh(); m.castShadow = false; return m;
}

/** One condition on one tile. `set(0…1)` moves it between untouched and fully struck. */
export class Wear {
  k = 0; key: string; private b: Board; private o: TO; private kind: Kind; private c: ReturnType<typeof coat>; private water?: T.Mesh; private pit?: T.Mesh; private rocks: T.Object3D[] = [];
  constructor(b: Board, o: TO, key: string) {
    this.b = b; this.o = o; this.key = key; const c = (this.kind = KINDS[key] ?? KINDS.quake); this.c = coat(c); if (o.body) { if (c.brk) { shatter(o.body.geometry, c.brk, o.t.id); if (o.bare) { o.bare = 0; b.tidy(); } } o.body.material = this.c.m; }
    if (c.water) { this.water = sheet(o, c.water, c.round); o.g.add(this.water); }
    if (c.brk && o.rim) o.g.add((this.pit = hole(o)));
    if (c.pile) { seed(o.t.id + 3); for (let i = 0; i < 6; i++) { const P = new Pot(); for (let j = 0; j < 3; j++) { const a = rnd() * 6.28, d = rr(0.1, 1.15); rock(P, Math.cos(a) * d, o.y + rr(0, 0.25), Math.sin(a) * d, rr(0.22, 0.5), j % 2 ? '#8a7a6e' : '#6e6058'); } const m = P.mesh(); this.rocks.push(m); o.g.add(m); } }
    this.set(0);
  }
  set(k: number) {
    this.k = k; this.c.u.uK.value = k; if (this.water) { (this.water.material as T.ShaderMaterial).uniforms.k.value = Math.min(1, k * 1.5); this.water.position.y = this.o.y - 0.06 + (0.06 + this.kind.lift!) * k; this.water.visible = k > 0.01; } if (this.pit) this.pit.visible = k > 0.02;
    this.rocks.forEach((m, i) => { const x = clamp(k * 1.7 - i * 0.14); m.visible = x > 0; m.position.y = 7 * (1 - x * x); });
  }
  off() { if (this.o.body && this.o.body.material === this.c.m) this.o.body.material = SOLID; this.c.m.dispose(); for (const m of [this.water, this.pit, ...this.rocks]) if (m) toss(m); }
  async fade(ms = 900) { const k = this.k; await this.b.tw(ms, (t) => this.set(k * (1 - ease(t)))); this.off(); }
}
const tilesOf = (b: Board, ids: number[]) => ids.map((i) => b.tiles.get(i)!).filter(Boolean), any = <X>(a: X[]) => a[Math.floor(R() * a.length)];
/** Starts a condition on several tiles, still at nothing, ready to be moved along by an animation. */
export function wear(b: Board, ids: number[], key: string): Wear[] { return tilesOf(b, ids).map((o) => { if (o.wear?.key === key) return o.wear; const old = o.wear; o.wear = new Wear(b, o, key); old?.off(); return o.wear; }); }

/* ------------------------------------------------------------------ disasters */
const over = (b: Board, o: TO, up: number) => o.g.position.clone().setY(o.y + up);
export async function quake(b: Board, ids: number[]) {
  const os = tilesOf(b, ids), ws = wear(b, ids, 'quake'); if (!os.length) return; b.shake = 0.3; b.stream(1900, 0.02, () => b.puff(over(b, any(os), 0), { n: 3, col: ['#b8a68c', '#8a7a68', '#d8c6a4'], spread: 1.4, up: 2, out: 0.8, s: 0.13 }));
  await b.tw(1900, (t) => os.forEach((o, i) => { const k = clamp(t * 1.7 - (0.7 * i) / os.length); o.g.position.y = k > 0 ? Math.abs(Math.sin(t * 40 + i * 2)) * 0.12 * (1 - k) : 0; ws[i].set(out(k)); if (k > 0.05 && !o.g.userData.hit) { o.g.userData.hit = 1; b.puff(over(b, o, 0.1), { n: 16, col: ['#b8a68c', '#6b5648', '#8a7a68'], spread: 1.2, up: 3.8, out: 1.8, s: 0.16 }); } }));
  os.forEach((o) => { o.g.position.y = 0; delete o.g.userData.hit; }); b.shake = 0; await b.wait(1100);
}
/** The middle of a tile drops away. Its rim holds, and so does everything built on it. */
export async function sinkhole(b: Board, id: number) {
  const [o] = tilesOf(b, [id]), [w] = wear(b, [id], 'sinkhole'); if (!o) return; b.shake = 0.12; b.stream(1500, 0.02, () => b.puff(over(b, o, 0), { n: 2, col: ['#b8a68c', '#8a7a68'], spread: 1.3, up: 1.4, s: 0.12 })); await b.tw(900, (t) => { o.g.position.y = Math.sin(t * 60) * 0.02; w.set(0.06 * t); });
  o.g.position.y = 0; b.shake = 0.34; await b.tw(900, (t) => w.set(0.06 + 0.94 * t * t)); b.puff(over(b, o, -0.2), { n: 60, col: ['#b8a68c', '#8a7a68', '#5a463e'], spread: 1.2, up: 4.2, out: 1.6, s: 0.2, life: 1.3 }); await b.tw(500, (t) => { b.shake = 0.34 * (1 - t); }); b.shake = 0; await b.wait(1100);
}
/** New ground fills the hole again. */
export async function refill(b: Board, id: number) { const [o] = tilesOf(b, [id]); if (!o) return; const w = new Wear(b, o, 'sinkhole'); o.wear?.off(); o.wear = undefined; w.set(1); b.shake = 0.08; b.stream(1500, 0.03, () => b.puff(over(b, o, 0), { n: 2, col: ['#b8a68c', b.look.sand], spread: 1.3, up: 1.6, s: 0.12 })); await b.tw(1700, (t) => w.set(1 - ease(t))); b.shake = 0; w.off(); await b.wait(500); }
/** Boulders come down on a tile. */
export async function slide(b: Board, ids: number[], key = 'landslide') {
  const os = tilesOf(b, ids), ws = wear(b, ids, key); if (!os.length) return; b.shake = 0.1; let hits = 0; b.stream(1700, 0.03, () => b.puff(over(b, any(os), 0.1), { n: 2, col: ['#a89888', '#7a6a60'], spread: 1.3, up: 1.5, s: 0.13 }));
  await b.tw(1700, (t) => { ws.forEach((w) => w.set(t)); const h = Math.floor(clamp((t - 0.55) / 0.42) * 6); if (h > hits) { hits = h; b.shake = 0.3; os.forEach((o) => b.puff(over(b, o, 0.1), { n: 14, col: ['#a89888', '#7a6a60', '#5e524a'], spread: 1.1, up: 2.6, out: 2, s: 0.16 })); } else b.shake *= 0.9; }); b.shake = 0; await b.wait(1000);
}
export async function flood(b: Board, ids: number[], key = 'flood') {
  const os = tilesOf(b, ids), ws = wear(b, ids, key), red = key === 'redtide' || key === 'poison'; if (!os.length) return; if (!red) b.stream(2300, 0.006, () => { const o = any(os); b.puff(over(b, o, 6 + R() * 2), { n: 2, col: ['#cfe8f6', '#9cc8e0'], spread: 1.9, up: -11, out: 0.2, g: 6, life: 0.55, s: 0.05, st: 9 }); });
  b.stream(2600, 0.03, () => { const o = any(os); b.puff(over(b, o, 0.24), { n: 2, col: red ? ['#ff9a90', '#c22f3c', '#ffd0c8'] : ['#ffffff', '#bfe6f4'], spread: red ? 1 : 1.5, up: red ? 0.9 : 1.5, out: 0.6, s: red ? 0.1 : 0.06 }); }); await b.tw(2200, (t) => ws.forEach((w, i) => w.set(ease(clamp(t * 1.5 - (0.5 * i) / ws.length))))); await b.wait(1000);
}
/** Flames and smoke over some tiles, without leaving a mark. */
export function flames(b: Board, os: TO[], ms: number) {
  b.stream(ms, 0.008, () => { const o = any(os), h = R(); b.puff(over(b, o, 0.1 + h * 0.8), { n: 2, col: ['#ff7a1f', '#ffc23a', '#ff4a1a', '#ffe27a'], spread: 1.3 * (1 - h * 0.35), up: 2, out: 0.2, g: -1.2, life: 0.62, s: 0.19, st: 1.9 }); if (R() < 0.3) b.puff(over(b, o, 1.7), { n: 1, col: ['#3a3234', '#5a5050', '#2a2426'], spread: 0.9, up: 1.7, out: 0.5, g: -0.7, life: 2, s: 0.3 }); if (R() < 0.25) b.puff(over(b, o, 0.8), { n: 1, col: ['#ffd77a', '#ff9a3a'], spread: 1, up: 3.6, out: 1.4, g: -0.3, life: 1.6, s: 0.05 }); });
}
export async function fire(b: Board, ids: number[], ms = 3600) { const os = tilesOf(b, ids), ws = wear(b, ids, 'fire'); if (!os.length) return; flames(b, os, ms * 0.86); await b.tw(ms, (t) => ws.forEach((w) => w.set(ease(clamp((t - 0.12) / 0.72))))); await b.wait(700); }
export async function erupt(b: Board, from: number, ids: number[]) {
  const a = b.pos(from, 1.9), os = tilesOf(b, ids), ws = wear(b, ids, 'ash'); b.shake = 0.12; b.stream(700, 0.03, () => b.puff(a, { n: 2, col: ['#4a4044', '#6a5a5c', '#ff8a3a'], spread: 0.3, up: 2, out: 0.5, g: 0, life: 1, s: 0.24 })); await b.wait(600); b.shake = 0.26;
  b.puff(a, { n: 70, col: ['#ff6a1f', '#ffc23a', '#ff3a1a'], spread: 0.3, up: 8, out: 4, g: 9, life: 1.5, s: 0.2 }); b.stream(2700, 0.01, () => b.puff(a, { n: 3, col: ['#ff6a1f', '#ffc23a', '#ff3a1a', '#ffe27a'], spread: 0.25, up: 7.4, out: 2.2, g: 9, life: 1.3, s: 0.14, st: 1.8 })); b.stream(3600, 0.035, () => b.puff(a.clone().setY(a.y + 1.4), { n: 1, col: ['#4a4044', '#6a5a5c', '#362e30'], spread: 0.4, up: 3, out: 0.9, g: -0.5, life: 2.4, s: 0.62 }));
  const bs = os.map(() => { const m = new T.Mesh(GEO.dod, glow('#ff6a2a', 2)); m.userData.keep = true; m.scale.setScalar(0.3); m.visible = false; b.sc.add(m); return m; }), hit = new Set<number>();
  await b.tw(2300, (t) => bs.forEach((m, i) => { const k = clamp((t - (0.42 * i) / bs.length) / 0.55), o = os[i]; m.visible = k > 0 && k < 1; m.position.lerpVectors(a, over(b, o, 0), k); m.position.y = a.y + (o.y - a.y) * k + Math.sin(k * Math.PI) * 4.6; m.rotation.x = k * 9; if (m.visible) b.puff(m.position, { n: 1, col: ['#5a4a4a', '#ff8a3a'], spread: 0.1, up: 0.3, out: 0.3, g: 0, life: 0.8, s: 0.15 }); if (k >= 1 && !hit.has(i)) { hit.add(i); b.puff(over(b, o, 0.1), { n: 34, col: ['#4a4044', '#ff7a2a', '#7a6a6a', '#ffc23a'], spread: 0.6, up: 3.4, out: 2.6, s: 0.18 }); void b.tw(900, (x) => ws[i].set(ease(x))); } })); bs.forEach(toss);
  b.stream(1800, 0.02, () => { if (os.length) b.puff(over(b, any(os), 4 + R() * 2), { n: 2, col: ['#8a8080', '#5a5050'], spread: 1.9, up: -1.6, out: 0.7, g: 0.4, life: 2.2, s: 0.07 }); }); await b.tw(1200, (t) => { b.shake = 0.26 * (1 - t); }); b.shake = 0; await b.wait(700);
}

/* ------------------------------------------------------------------ the great wave */
const RIB = [-5.4, -4.2, -3.2, -2.4, -1.75, -1.2, -0.75, -0.4, -0.12, 0.1, 0.27, 0.42, 0.58, 0.78, 1.05, 1.5];
export async function wave(b: Board, dir: number, ids: number[]) {
  const os = tilesOf(b, ids); if (!os.length) return; const f = V3(-Math.sqrt(3) * (NB[dir][0] + NB[dir][1] / 2), 0, -1.5 * NB[dir][1]).normalize(), sd = V3(-f.z, 0, f.x), al = os.map((o) => o.g.position.dot(f)), ac = os.map((o) => o.g.position.dot(sd));
  const land = Math.min(...al) - 1.7, start = land - 8.5, end = Math.max(...al) + 1.5, s0 = Math.min(...ac) - 3.4, W = Math.max(...ac) + 3.4 - s0, nv = Math.max(14, Math.min(56, Math.round(W / 0.6))), nu = RIB.length, ws = wear(b, ids, 'wave');
  const n = (nu - 1) * nv * 6, pos = new Float32Array(n * 3), col = new Float32Array(n * 4), g = new T.BufferGeometry(), pa = new T.BufferAttribute(pos, 3), ca = new T.BufferAttribute(col, 4); pa.setUsage(T.DynamicDrawUsage); ca.setUsage(T.DynamicDrawUsage); g.setAttribute('position', pa); g.setAttribute('color', ca); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(n * 3), 3));
  const m = new T.Mesh(g, WATERY); m.frustumCulled = false; m.renderOrder = 4; b.sc.add(m); const c0 = new T.Color(b.look.sea[0]).lerp(new T.Color(b.look.sea[1]), 0.55), c1 = new T.Color(b.look.sea[1]).lerp(new T.Color(b.look.sea[2]), 0.62), c2 = new T.Color(b.look.foam), jig = Array.from({ length: (nv + 1) * nu }, () => R() - 0.5), c = new T.Color(), gx = new Float32Array((nv + 1) * nu * 3), gk = new Float32Array((nv + 1) * nu), ga = new Float32Array((nv + 1) * nu); let P = start, H = 0;
  const crest = (q: number) => P - (2 * q - 1) ** 2 * 1.9 + Math.sin(q * W * 1.1 + b.time * 1.9) * 0.16 + Math.sin(q * W * 0.45 - b.time) * 0.28;
  const shape = () => {
    for (let i = 0; i <= nv; i++) { const q = i / nv, v0 = s0 + q * W, tp = step(0, 0.24, q) * step(1, 0.76, q), at = crest(q), hh = H * tp * (0.88 + 0.12 * Math.sin(v0 * 1.6 + b.time * 3)); for (let j = 0; j < nu; j++) { const jg = jig[i * nu + j], v = v0 + jg * 0.5, u = RIB[j] + (j && j < 9 ? jg * 0.5 * (RIB[j + 1] - RIB[j]) : 0), k = u > 0 ? Math.exp(-((u / 0.62) ** 2)) : Math.exp(-((u / 1.9) ** 2)), h = hh * k, x = at + u + Math.pow(Math.max(0, h), 1.25) * 0.4 * step(0.25, 1, k), e = i * nu + j; gx[e * 3] = sd.x * v + f.x * x; gx[e * 3 + 1] = h - 0.04; gx[e * 3 + 2] = sd.z * v + f.z * x; gk[e] = k; ga[e] = step(0.02, 0.16, k) * Math.min(1, tp * 2.4) * Math.min(1, H * 2); } }
    let w = 0; for (let i = 0; i < nv; i++) for (let j = 0; j < nu - 1; j++) { const a = i * nu + j, d = a + nu, u = (RIB[j] + RIB[j + 1]) / 2, r = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453, z = r - Math.floor(r), col1 = Math.sin(i * 41.7) * 9831.3, rib = col1 - Math.floor(col1); for (const [A, B, C] of [[a, d, d + 1], [a, d + 1, a + 1]]) { const k = (gk[A] + gk[B] + gk[C]) / 3; if (k > 0.94) c.copy(c2); else if (u > 0.95) c.copy(c1).lerp(c2, 0.3 + z * 0.5); else if (u > 0) c.copy(c0).multiplyScalar(0.8 + 0.3 * k).lerp(c1, 0.8 * k * k).lerp(c2, rib > 0.7 && k > 0.3 ? 0.5 * k : 0); else { const y = (z * 7.31 + (A === a && B === d ? 0 : 0.5)) % 1; c.copy(c0).lerp(c1, 0.05 + 0.8 * k * k).lerp(c2, y < k * k * k * 0.75 ? 0.8 : rib > 0.86 && k > 0.12 ? 0.3 * y : 0); } c.multiplyScalar(0.94 + z * 0.12); for (const e of [A, B, C]) { pos[w * 3] = gx[e * 3]; pos[w * 3 + 1] = gx[e * 3 + 1]; pos[w * 3 + 2] = gx[e * 3 + 2]; col[w * 4] = c.r; col[w * 4 + 1] = c.g; col[w * 4 + 2] = c.b; col[w * 4 + 3] = ga[e]; w++; } } } pa.needsUpdate = ca.needsUpdate = true;
  };
  const tide = b.seaU.tide, t0 = tide.value, spray = (n: number, up: number) => { for (let i = 0; i < n; i++) { const q = 0.12 + R() * 0.76, v = s0 + q * W, x = crest(q) + H * 0.55; b.spark(V3(sd.x * v + f.x * x, H * 0.97, sd.z * v + f.z * x), V3(f.x * speed * (0.7 + R() * 0.45), up * (0.4 + R()), f.z * speed * (0.7 + R() * 0.45)), any([b.look.foam, '#ffffff', b.look.sea[2]]), 0.05 + R() * 0.12, 0.5 + R() * 0.5, 7); } }; let speed = 0, at0 = b.time;
  b.shake = 0.03; await b.tw(700, (t) => { tide.value = t0 - 0.2 * ease(t); P = start + 1.6 * t; H = 1.2 * t; shape(); }); b.shake = 0.07; b.stream(2300, 0.012, () => spray(3, 2.4)); const P0 = P;
  await b.tw(2700, (t) => { const p1 = P0 + (end - P0) * (0.45 * t + 0.55 * t * t * (3 - 2 * t)); if (b.time > at0) speed = Math.min(9, (p1 - P) / (b.time - at0)); at0 = b.time; P = p1; const past = clamp((P - land) / Math.max(1, end - land)); H = P < land ? 1.2 + 2.8 * step(P0, land, P) : 4 - 1.9 * past; H *= 1 - step(0.86, 1, t); tide.value = t0 - 0.2 + 0.2 * step(0.35, 0.8, t); if (P > land && P < land + 1) b.shake = 0.22; else b.shake = Math.max(0.07, b.shake * 0.96); shape(); ws.forEach((w, i) => w.set(Math.max(w.k, step(-0.9, 1.6, P - al[i])))); });
  H = 0.7; spray(60, 2.4); b.shake = 0; tide.value = t0; toss(m); await b.wait(1000);
}
const WATERY = new T.MeshLambertMaterial({ ...SEE, vertexColors: true, flatShading: true, side: T.DoubleSide, emissive: '#1a5a78', emissiveIntensity: 0.16 }); WATERY.onBeforeCompile = (s) => { Object.assign(s.uniforms, LOOK0); };

/* ------------------------------------------------------------------ weather */
const soft = () => canvas('soft', 128, 128, (x) => { const g = x.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });
/** Banks of mist that roll over the island. */
export async function mist(b: Board, col: string, ms = 3400, thick = 0.5, wind = 1) {
  const r = b.radius, c = b.centre, ss = Array.from({ length: 16 }, () => { const s = new T.Sprite(new T.SpriteMaterial({ ...SEE, map: soft(), color: col, opacity: 0, depthTest: false, depthWrite: false, fog: false })); s.renderOrder = 4; const w = r * (0.5 + R() * 0.5); s.scale.set(w * 1.5, w * 0.62, 1); s.position.set(c.x + (R() - 0.5) * 2.1 * r, 1.4, c.z + (R() - 0.5) * 1.7 * r); s.userData.v = (0.3 + R() * 0.7) * r * 0.24 * wind; b.sc.add(s); return s; }), x0 = ss.map((s) => s.position.x), v = ss.map((s) => s.userData.v as number); await b.tw(ms, (t) => ss.forEach((s, i) => { s.position.x = x0[i] + v[i] * (t - 0.5) * 2; s.material.opacity = thick * step(0, 0.25, t) * step(1, 0.7, t); })); ss.forEach(toss);
}
/** Clouds over the sun: land and sea both darken, then clear. */
function dim(b: Board, ms: number, k: number) { const s = b.sun.intensity, h = b.hemi.intensity, u = b.seaU.lum, l = u.value; return b.tw(ms, (t) => { const x = step(0, 0.18, t) * step(1, 0.8, t); b.sun.intensity = s * (1 - k * x); b.hemi.intensity = h * (1 - k * 0.55 * x); u.value = l * (1 - k * 0.8 * x); }).then(() => { b.sun.intensity = s; b.hemi.intensity = h; u.value = l; }); }
/** A flash of lightning that strikes the ground. */
async function bolt(b: Board, at: T.Vector3) {
  const P = new Pot(); let x = at.x + (R() - 0.5) * 3, z = at.z - 1, y = 15; const rod = (x1: number, y1: number, z1: number, w: number) => { const a = V3(x, y, z), d = V3(x1, y1, z1), q = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.clone().sub(a).normalize())), mid = a.clone().add(d).multiplyScalar(0.5), g = GEO.rod.clone().applyQuaternion(new T.Quaternion().setFromEuler(q)); void g; const m = new T.Mesh(GEO.rod, FLASH); m.userData.keep = true; m.position.copy(mid); m.rotation.copy(q); m.scale.set(w, a.distanceTo(d), w); grp.add(m); }, grp = new T.Group(); void P;
  for (let i = 0; i < 9; i++) { const k = (i + 1) / 9, x1 = T.MathUtils.lerp(x, at.x, k * k) + (i < 8 ? (R() - 0.5) * 1.5 : 0), z1 = T.MathUtils.lerp(z, at.z, k * k) + (i < 8 ? (R() - 0.5) * 0.8 : 0), y1 = i < 8 ? 15 - (15 - at.y) * k : at.y; rod(x1, y1, z1, 0.075 * (1 - k * 0.4)); if (i === 3 || i === 5) { const sx = x1, sy = y1, sz = z1, px = x, py = y, pz = z; x = x1; y = y1; z = z1; rod(sx + (R() - 0.5) * 4, sy - 2.4, sz + (R() - 0.5) * 2, 0.035); x = px; y = py; z = pz; } x = x1; y = y1; z = z1; }
  b.sc.add(grp); const s = b.sun.intensity; b.puff(at, { n: 24, col: ['#ffffff', '#cfe4ff', '#ffe9a0'], spread: 0.2, up: 3.4, out: 2.6, s: 0.1 }); b.shake = 0.12; await b.tw(420, (t) => { const on = t < 0.22 || (t > 0.36 && t < 0.62); grp.visible = on; b.sun.intensity = s * (on ? 2.6 : 1); }); b.sun.intensity = s; b.shake = 0; toss(grp);
}
const FLASH = new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false, fog: false });
export type Sky = 'snow' | 'rain' | 'swarm' | 'gold' | 'heat' | 'dark' | 'stars' | 'glitter' | 'works' | 'sick' | 'blood';
/** Weather over the whole island. `ids` are the tiles it settles on, `key` what it leaves there. */
export async function weather(b: Board, kind: Sky, ids: number[] = [], ms = 3400, key = '') {
  const r = b.radius * 0.95, c = b.centre, spot = (up = 7) => V3(c.x + (R() - 0.5) * 2 * r, up + R() * 3, c.z + (R() - 0.5) * 2 * r), ws = key ? wear(b, ids, key) : [], os = tilesOf(b, ids), all: Promise<unknown>[] = [b.tw(ms, (t) => ws.forEach((w) => w.set(Math.max(w.k, ease(clamp(t * 1.25))))))], lands = [...b.tiles.values()].filter((o) => !isWater(o.t.t)), big = Math.max(1, r / 11);
  switch (kind) {
    case 'snow': b.stream(ms - 500, 0.006 / big, () => b.puff(spot(5), { n: 3, col: ['#ffffff', '#eaf6ff', '#cfe6f4'], up: -2.6, out: 0.5, g: 0.2, life: 2.6, s: 0.085, drift: 2.6 })); all.push(mist(b, '#eaf5ff', ms, 0.42, 2.2), dim(b, ms, 0.25)); break;
    case 'rain': { b.stream(ms - 300, 0.004 / big, () => b.puff(spot(8), { n: 5, col: ['#b8d8ee', '#dff0fa', '#8fb8d4'], up: -15, out: 0.1, g: 5, life: 0.6, s: 0.045, st: 13, drift: 1.6 })); b.stream(ms - 300, 0.02, () => b.puff(any(lands).g.position.clone().setY(0.9).add(V3((R() - 0.5) * 3, 0, (R() - 0.5) * 3)), { n: 2, col: ['#dff0fa'], spread: 0.1, up: 0.9, out: 0.7, life: 0.35, s: 0.05 })); const w = b.seaU.wav, w0 = w.value; all.push(dim(b, ms, 0.5), mist(b, '#24344a', ms, 0.5, 1.6), b.tw(ms, (t) => { w.value = w0 + 1.6 * step(0, 0.2, t) * step(1, 0.75, t); }).then(() => { w.value = w0; }), (async () => { for (const d of [650, 700, 620]) { await b.wait(d); const o = any(lands); await bolt(b, over(b, o, 0.1)); } })()); break; }
    case 'swarm': { const a = R() * 6.28, d = V3(Math.cos(a), 0, Math.sin(a) * 0.5).normalize(); let k = 0; all.push(b.tw(ms, (t) => { k = t; }), dim(b, ms, 0.3)); b.stream(ms - 400, 0.004, () => { const x = (k * 2.5 - 1.25) * r, q = (R() - 0.5) * 1.5 * r, h = 1.1 + R() * 1.8 + Math.sin(q * 1.2 + k * 14) * 0.4; b.puff(V3(c.x + d.x * x - d.z * q + (R() - 0.5) * r * 0.5, h, c.z + d.z * x + d.x * q), { n: 5, col: ['#5a5220', '#2f2b10', '#8a7a2a'], spread: 0.9, up: 0.2, out: 1.4, g: -0.1, life: 0.9, s: 0.075, st: 1.7, drift: d.x * 5 }); }); break; }
    case 'gold': b.stream(ms, 0.012, () => b.puff(spot(5), { n: 2, col: ['#ffe27a', '#fff4c8', '#ffb03a', '#a8e08a'], up: -0.9, out: 1.2, g: 0.9, life: 2.4, s: 0.085, drift: 0.8 })); if (os.length) all.push(b.glowTiles(ids, '#ffd95a', ms - 900)); break;
    case 'heat': { all.push(mist(b, '#ffb45a', ms, 0.36, 0.7)); const w = Array.from({ length: Math.min(4, Math.max(2, os.length)) }, (_, i) => ({ o: os.length ? os[i % os.length] : any(lands), a: R() * 6.28 })); let k = 0; all.push(b.tw(ms, (t) => { k = t; })); b.stream(ms - 300, 0.008, () => { const x = any(w), h = R() * 2.6, a = R() * 6.28, q = 0.12 + h * 0.22, m = V3(x.o.g.position.x + Math.cos(x.a + k * 5) * 0.8, x.o.y + h, x.o.g.position.z + Math.sin(x.a + k * 5) * 0.8); b.puff(m.add(V3(Math.cos(a) * q, 0, Math.sin(a) * q)), { n: 1, col: ['#e8c488', '#c99a5a', '#f6deb0'], spread: 0.05, up: 1.3, out: 0.7, g: -0.4, life: 0.7, s: 0.085 }); }); break; }
    case 'dark': all.push(mist(b, '#1c1430', ms, 0.66, 0.9), dim(b, ms, 0.6)); break;
    case 'blood': all.push(mist(b, '#7a1020', ms, 0.6, 0.9), dim(b, ms, 0.45)); break;
    case 'sick': all.push(mist(b, '#6f9a2a', ms, 0.5, 0.8), dim(b, ms, 0.35)); break;
    case 'stars': all.push(dim(b, ms, 0.8), (async () => { for (let i = 0; i < 9; i++) { const o = any(lands), e = over(b, o, 0.15), v = V3(-(5 + R() * 3), 9 + R() * 2, -2 - R() * 3), a = e.clone().add(v), m = new T.Mesh(GEO.oct, glow('#e6d4ff', 3)); m.userData.keep = true; m.scale.setScalar(0.17); b.sc.add(m); void b.tw(760, (t) => { m.position.lerpVectors(a, e, t * t * 0.4 + t * 0.6); m.rotation.y = t * 9; b.puff(m.position, { n: 2, col: ['#ffffff', '#d9c2ff', '#b58cff'], spread: 0.07, up: 0.1, out: 0.2, g: 0.4, life: 0.55, s: 0.1 }); }).then(() => { toss(m); b.puff(e, { n: 22, col: ['#ffffff', '#d9c2ff', '#ffe9a0'], spread: 0.1, up: 3, out: 2.4, s: 0.1 }); }); await b.wait((ms - 1200) / 9); } })()); break;
    case 'glitter': { const w = b.seaU.wav, w0 = w.value; b.stream(ms, 0.006, () => { const a = R() * 6.28, d = r * (0.95 + R() * 0.6); b.puff(V3(c.x + Math.cos(a) * d, 0.12, c.z + Math.sin(a) * d), { n: 1, col: ['#ffffff', '#fff4c8', '#dffcff'], spread: 0.6, up: 0.3, out: 0.1, g: 0, life: 0.8, s: 0.075, st: 3.4 }); }); all.push(b.tw(ms, (t) => { w.value = w0 * (1 - 0.85 * step(0, 0.3, t) * step(1, 0.7, t)); }).then(() => { w.value = w0; })); break; }
    case 'works': all.push(dim(b, ms, 0.72), (async () => { for (let i = 0; i < 7; i++) { const p = any(lands).g.position.clone().setY(4.6 + R() * 2.2), hue = any([['#ff6a4d', '#ffd23f'], ['#7fd4ff', '#ffffff'], ['#c79bff', '#ff9ad0'], ['#8fe07a', '#fff4a0']]); void (async () => { const a = p.clone().setY(0.8); await b.tw(520, (t) => { b.puff(V3(p.x, a.y + (p.y - a.y) * out(t), p.z), { n: 1, col: ['#ffe9a0'], spread: 0.03, up: -0.5, out: 0.2, g: 1, life: 0.4, s: 0.07 }); }); for (let j = 0; j < 90; j++) { const th = R() * 6.28, u = R() * 2 - 1, s = 4 + R() * 1.6, q = Math.sqrt(1 - u * u); b.spark(p, V3(Math.cos(th) * q * s, u * s + 0.6, Math.sin(th) * q * s), any(hue), 0.1, 1.35, 2.6, 1.7); } })(); await b.wait((ms - 1100) / 7); } })()); break;
  }
  await Promise.all(all);
}
/** A small herd runs off a tile, or arrives on it. */
export async function herd(b: Board, ids: number[], away: boolean, ms = 3000) {
  const os = tilesOf(b, ids).slice(0, 8); if (!os.length) return; const P = new Pot(); seed(5); beast4(P, 0, 0, 0, 0, 2.1, { body: '#a8713f', long: 0.34, tail: 0.1, ears: 0.12, neck: 0.22, snout: 0.16 }); const g0 = P.geo(), ds = os.flatMap((o, i) => [0, 1, 2].map((j) => { const m = new T.Mesh(g0, SOLID); m.userData.keep = true; m.castShadow = true; m.visible = false; b.sc.add(m); return { m, o, a: i * 2.1 + 0.6, j }; }));
  b.stream(ms, 0.03, () => { const d = any(ds); if (d.m.visible) b.puff(d.m.position.clone(), { n: 1, col: ['#d8c49a', '#b8a078'], spread: 0.15, up: 0.7, out: 0.4, s: 0.08 }); });
  await b.tw(ms, (t) => ds.forEach((d) => { const k = clamp((t - d.j * 0.09) / 0.8), q = away ? k : 1 - k, x = -0.9 + 2.5 * q, z = (d.j - 1) * 0.42; d.m.visible = k > 0 && (away ? k < 1 : true); d.m.scale.setScalar(Math.max(0.01, step(0, 0.12, k) * (away ? step(1, 0.86, k) : 1))); d.m.position.set(d.o.g.position.x + Math.cos(d.a) * x - Math.sin(d.a) * z, d.o.y + 0.04 + Math.abs(Math.sin(k * 26 + d.j)) * 0.2 * (away || k < 0.95 ? 1 : 0), d.o.g.position.z + Math.sin(d.a) * x + Math.cos(d.a) * z); d.m.rotation.y = -d.a + (away ? 0 : Math.PI); }));
  if (!away) await b.tw(500, (t) => ds.forEach((d) => d.m.scale.setScalar(Math.max(0.01, 1 - t)))); ds.forEach((d) => d.m.removeFromParent()); g0.dispose();
}
/** Draws one of everything once, unseen, so nothing stutters the first time it is needed. */
export function warm(b: Board) {
  const g = new T.Group(), box = new T.BufferGeometry(); box.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 0, 1], 3)); box.setAttribute('normal', new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); box.setAttribute('color', new T.Float32BufferAttribute(new Array(12).fill(1), 4)); const thin = box.clone(); thin.setAttribute('color', new T.Float32BufferAttribute(new Array(9).fill(1), 3)); thin.setAttribute('brk', new T.Float32BufferAttribute(new Array(9).fill(0), 3));
  const o = [...b.tiles.values()][0]; if (!o) return; for (const k of ['quake', 'fire']) { const m = new T.Mesh(thin, coat(KINDS[k]).m); m.receiveShadow = m.castShadow = true; g.add(m); } const some = ['kraken', 'banshee', 'phoenix'].map((k) => critter(k, 0)); for (const c of some) g.add(c.wrap); g.add(new T.Mesh(box, WATERY), sheet(o, ['#fff', '#fff']), new T.Mesh(thin, FLASH), new T.Sprite(new T.SpriteMaterial({ ...SEE, map: soft(), depthTest: false, depthWrite: false, fog: false })), new T.Mesh(thin, glow('#ff6a2a', 2))); g.position.y = -50; b.sc.add(g); void b.ren.compileAsync(g, b.cam, b.sc).catch(() => 0).then(() => { for (const c of some) toss(c.wrap); g.removeFromParent(); });
}
