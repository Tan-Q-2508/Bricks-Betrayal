// Small modelling kit: every shape in the game is built here in code, merged into one mesh per object.
import * as T from 'three';
export const V3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
let sd = 7; export const seed = (n: number) => { sd = ((n * 7919 + 13) % 2147483646) + 1; }; export const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }; export const rr = (a: number, b: number) => a + rnd() * (b - a);
export const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), P0 = V3(), S0 = V3(), v = V3(), _c = new T.Color(), _d = new T.Color();
export const mix = (a: string, b: string, t: number) => '#' + _c.set(a).lerp(_d.set(b), t).getHexString();
export const GEO = { box: new T.BoxGeometry(1, 1, 1), ico: new T.IcosahedronGeometry(1, 1), ico0: new T.IcosahedronGeometry(1, 0), dod: new T.DodecahedronGeometry(1, 0), c4: new T.ConeGeometry(1, 1, 4), c5: new T.ConeGeometry(1, 1, 5), c7: new T.ConeGeometry(1, 1, 7), trunk: new T.CylinderGeometry(0.7, 1, 1, 5), rod: new T.CylinderGeometry(1, 1, 1, 6), prism: new T.CylinderGeometry(0.24, 0.24, 0.36, 3), oct: new T.OctahedronGeometry(1), ball: new T.SphereGeometry(1, 10, 7), half: new T.SphereGeometry(1, 10, 5, 0, 6.2832, 0, 1.6), torus: new T.TorusGeometry(1, 0.22, 5, 12), gable: null as unknown as T.BufferGeometry };
{ const g = new T.BufferGeometry(), a = [-0.5, 0, 0.5], b = [0.5, 0, 0.5], c = [0, 1, 0.5], d = [-0.5, 0, -0.5], e = [0.5, 0, -0.5], f = [0, 1, -0.5]; g.setAttribute('position', new T.Float32BufferAttribute([a, b, c, e, d, f, d, a, c, d, c, f, b, e, f, b, f, c].flat(), 3)); (GEO as any).gable = g; }
export const cyl = (a: number, b: number, n = 8) => new T.CylinderGeometry(a, b, 1, n);
const flat = new Map<T.BufferGeometry, T.BufferGeometry>();
const non = (g: T.BufferGeometry) => { if (!g.index) return g; let f = flat.get(g); if (!f) flat.set(g, (f = g.toNonIndexed())); return f; };
type S3 = number | [number, number, number];
/** The two new looks use stronger colours; dull olive greens become fresh ones. */
const HS = { h: 0, s: 0, l: 0 };
const vivid = (c: T.Color) => { if (!SKIN.n) return c; c.getHSL(HS, T.SRGBColorSpace); if (HS.s < 0.07) return c; const green = HS.h > 0.13 && HS.h < 0.36 && HS.s < 0.5; if (green) { HS.h += ((SKIN.n === 1 ? 0.25 : 0.33) - HS.h) * 0.6; HS.s = SKIN.n === 1 ? 0.66 : 0.5; HS.l *= SKIN.n === 1 ? 0.92 : 0.8; } else HS.s = Math.min(1, HS.s * 1.35 + 0.04); return c.setHSL(HS.h, HS.s, HS.l, T.SRGBColorSpace); };
export class Pot {
  p: number[] = []; c: number[] = [];
  /** Places where somebody may come to stand [x, z, radius], and what lies there [place, from, to] in the list of points, so it can be cleared away. */
  spots: [number, number, number][] = []; cuts: [number, number, number][] = []; private whole = false;
  private note(x: number, z: number, n: number) { this.spots.forEach(([a, b, r], k) => { if (Math.hypot(x - a, z - b) < r) this.cuts.push([k, n, this.p.length]); }); }
  /** What `f` draws belongs together, like a tree or a hut: it goes or stays as a whole. */
  thing(x: number, z: number, f: () => void) { if (this.whole) return f(); const n = this.p.length; this.whole = true; f(); this.whole = false; this.note(x, z, n); }
  tri(a: T.Vector3, b: T.Vector3, c: T.Vector3, ca: string, cb = ca, cc = ca) { this.p.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); for (const k of [ca, cb, cc]) { _c.set(k); this.c.push(_c.r, _c.g, _c.b); } }
  add(g0: T.BufferGeometry, col: string, x = 0, y = 0, z = 0, s: S3 = 1, ry = 0, rx = 0, rz = 0, j = 0.1) {
    const n = this.p.length, g = non(g0); if (typeof s === 'number') S0.set(s, s, s); else S0.set(...s); M.compose(P0.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S0); const a = g.attributes.position;
    for (let i = 0; i < a.count; i += 3) { vivid(_c.set(col)).multiplyScalar(1 + (rnd() - 0.5) * j); for (let k = 0; k < 3; k++) { v.fromBufferAttribute(a as T.BufferAttribute, i + k).applyMatrix4(M); this.p.push(v.x, v.y, v.z); this.c.push(_c.r, _c.g, _c.b); } } if (!this.whole) this.note(x, z, n); return this;
  }
  geo() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); g.computeVertexNormals(); g.computeBoundingSphere(); return g; }
  mesh(m: T.Material = SOLID) { const x = new T.Mesh(this.geo(), m); x.castShadow = x.receiveShadow = true; return x; }
}
export const SOLID = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide }); SOLID.onBeforeCompile = (s) => { Object.assign(s.uniforms, LOOK0); }; export const LOOK0: Record<string, { value: number }> = {};
/** Towns and trails: in the printed and painted looks they get extra light, so every player's colour stays clear. */
export const PIECE = SOLID.clone(); PIECE.onBeforeCompile = (s) => { Object.assign(s.uniforms, LOOK0); s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*.34*step(.5,uLook);'); }; PIECE.customProgramCacheKey = () => 'piece';
/** See-through things tint what is behind them and leave its light alone: the comic and painted looks keep the light in the fourth channel. `SHINE` adds light instead. */
export const SEE = { transparent: true, blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneMinusSrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor } as const, SHINE = { ...SEE, blendDst: T.OneFactor } as const;
/** Numbers, signs and markers: drawn last and crisp in every look. */
export const onTop = <O extends T.Object3D>(o: O): O => { o.layers.set(1); return o; };
const glows = new Map<string, T.Material>();
export const glow = (c: string, i = 2) => { const k = c + i; let m = glows.get(k); if (!m) glows.set(k, (m = new T.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: i }))), m.onBeforeCompile = (s: any) => { Object.assign(s.uniforms, LOOK0); }; return m; };
/** Frees a group's geometry. Shared materials and shared base shapes stay. */
export const toss = (o: T.Object3D) => { o.removeFromParent(); o.traverse((x: any) => { if (x.geometry && !x.userData.keep) x.geometry.dispose(); if (x.isSprite && !x.userData.keep) x.material.dispose(); }); };
export const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const out = (t: number) => 1 - Math.pow(1 - t, 3);
export const back = (t: number) => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2);
const tex = new Map<string, T.CanvasTexture>();
export function canvas(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) { let t = tex.get(key); if (t) return t; const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!); t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; tex.set(key, t); return t; }
/** The look things are being made in: 0 model, 1 comic, 2 painted. */
export const SKIN = { n: 0 };
const tally = (g: CanvasRenderingContext2D, n: number, y: number, w: number, h: number) => { const k = 6 - Math.abs(7 - n); for (let i = 0; i < k; i++) g.fillRect(64 + (i - (k - 1) / 2) * 14 - w / 2, y, w, h); };
/** A caption box with ink edges and a misprinted shadow. */
export function inkBox(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, col: string, sh = 7, sk = 3) { const path = (dx: number, dy: number) => { g.beginPath(); g.moveTo(x + sk + dx, y + dy); g.lineTo(x + w + dx, y + sk * 0.6 + dy); g.lineTo(x + w - sk + dx, y + h + dy); g.lineTo(x + dx, y + h - sk * 0.6 + dy); g.closePath(); }; g.lineJoin = 'miter'; path(-sh * 0.62, -sh * 0.62); g.fillStyle = '#1fe0ff'; g.fill(); path(sh, sh); g.fillStyle = '#ff2f8e'; g.fill(); path(0, 0); g.fillStyle = col; g.fill(); }
export function inkEdge(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, sk = 3, lw = 7) { g.beginPath(); g.moveTo(x + sk, y); g.lineTo(x + w, y + sk * 0.6); g.lineTo(x + w - sk, y + h); g.lineTo(x, y + h - sk * 0.6); g.closePath(); g.lineWidth = lw; g.strokeStyle = '#0d0620'; g.stroke(); }
/** A dab of paint: a few broad strokes over each other, each with soft, uneven ends. */
export function dabBox(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, cols: string[], sd: number) {
  seed(sd); const n = Math.max(3, Math.round(h / 24)), H = (h / n) * 1.5, knots = () => Array.from({ length: 9 }, () => rnd()), at = (k: number[], t: number) => { const i = Math.min(7, Math.floor(t * 8)), f = t * 8 - i, s = f * f * (3 - 2 * f); return k[i] + (k[i + 1] - k[i]) * s; };
  for (let k = 0; k < 2; k++) for (let j = 0; j < n; j++) { const y0 = y + (j / (n - 1)) * (h - H), a = knots(), b = knots(), side = rr(-3, 3) * (k ? 1 : 0.5); g.fillStyle = cols[(j + k) % cols.length]; for (let i = 0; i < H; i++) { const t = i / H, round = Math.pow(Math.abs(t - 0.5) * 2, 4) * 7, l = x + side + at(a, t) * 8 + round + rr(0, 1), r = x + w + side - at(b, t) * 9 - round - rr(0, 1.2); g.globalAlpha = 0.93 + rnd() * 0.07; g.fillRect(l, y0 + i, r - l, 1.6); } }
  g.globalAlpha = 1;
}
/** Weathered stone tag with the number and one tally stroke per chance in 36. */
export const plaque = (n: number) => canvas('n' + n + '/' + SKIN.n, 128, 150, (g) => {
  const hot = n === 6 || n === 8; g.textAlign = 'center';
  if (SKIN.n === 1) { inkBox(g, 13, 12, 98, 120, hot ? '#ff2f4e' : '#fffdf2', 9, 5); if (hot) { g.save(); g.beginPath(); g.rect(13, 12, 98, 120); g.clip(); g.fillStyle = '#ffd23f'; for (let y = 0; y < 16; y++) for (let x = 0; x < 12; x++) { const r = 5.4 * Math.max(0, (y - 5) / 11); if (r > 0.6) { g.beginPath(); g.arc(12 + x * 9 + (y % 2) * 4.5, 14 + y * 8, r, 0, 7); g.fill(); } } g.restore(); } inkEdge(g, 13, 12, 98, 120, 5, 8); g.font = '92px SevenC, Bangers'; g.lineJoin = 'round'; if (hot) { g.lineWidth = 13; g.strokeStyle = '#0d0620'; g.strokeText(String(n), 62, 94); g.fillStyle = '#fff'; } else g.fillStyle = '#0d0620'; g.fillText(String(n), 62, 94); g.fillStyle = '#0d0620'; g.save(); g.translate(-2, 0); tally(g, n, 103, 8, 18); g.restore(); return; }
  if (SKIN.n === 2) { dabBox(g, 10, 10, 108, 130, hot ? ['#ff4f86', '#ff6a72', '#ff8256'] : ['#fff1de', '#ffe3cd', '#fff7ea'], 40 + n); g.fillStyle = hot ? '#fff6e6' : '#2a1160'; g.font = (n > 9 ? 66 : 78) + 'px SevenP, Knewave'; g.fillText(String(n), 62, 88); g.fillStyle = hot ? '#fff6e6' : '#6a3bb0'; tally(g, n, 102, 7, 17); return; }
  g.beginPath(); g.moveTo(16, 20); g.quadraticCurveTo(64, 2, 112, 18); g.quadraticCurveTo(124, 70, 114, 128); g.quadraticCurveTo(64, 146, 14, 130); g.quadraticCurveTo(4, 72, 16, 20); g.fillStyle = hot ? '#ff6a4d' : '#f3f6ec'; g.fill(); g.lineWidth = 7; g.strokeStyle = hot ? '#7d1f0e' : '#27474a'; g.stroke();
  g.fillStyle = hot ? '#2b0a03' : '#15363a'; g.font = '800 80px Grenze,Georgia,serif'; g.fillText(String(n), 64, 91); const k = 6 - Math.abs(7 - n); for (let i = 0; i < k; i++) g.fillRect(64 + (i - (k - 1) / 2) * 14 - 3.5, 105, 7, 17); });
