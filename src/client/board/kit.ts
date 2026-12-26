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
    for (let i = 0; i < a.count; i += 3) { _c.set(col).multiplyScalar(1 + (rnd() - 0.5) * j); for (let k = 0; k < 3; k++) { v.fromBufferAttribute(a as T.BufferAttribute, i + k).applyMatrix4(M); this.p.push(v.x, v.y, v.z); this.c.push(_c.r, _c.g, _c.b); } } if (!this.whole) this.note(x, z, n); return this;
  }
  geo() { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3)); g.computeVertexNormals(); g.computeBoundingSphere(); return g; }
  mesh(m: T.Material = SOLID) { const x = new T.Mesh(this.geo(), m); x.castShadow = x.receiveShadow = true; return x; }
}
export const SOLID = new T.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: T.DoubleSide });
const glows = new Map<string, T.Material>();
export const glow = (c: string, i = 2) => { const k = c + i; let m = glows.get(k); if (!m) glows.set(k, (m = new T.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: i }))); return m; };
/** Frees a group's geometry. Shared materials and shared base shapes stay. */
export const toss = (o: T.Object3D) => { o.removeFromParent(); o.traverse((x: any) => { if (x.geometry && !x.userData.keep) x.geometry.dispose(); if (x.isSprite && !x.userData.keep) x.material.dispose(); }); };
export const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const out = (t: number) => 1 - Math.pow(1 - t, 3);
export const back = (t: number) => 1 + 2.7 * Math.pow(t - 1, 3) + 1.7 * Math.pow(t - 1, 2);
const tex = new Map<string, T.CanvasTexture>();
export function canvas(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) { let t = tex.get(key); if (t) return t; const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!); t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; tex.set(key, t); return t; }
/** Weathered stone tag with the number and one tally stroke per chance in 36. */
export const plaque = (n: number) => canvas('n' + n, 128, 150, (g) => {
  const hot = n === 6 || n === 8; g.beginPath(); g.moveTo(16, 20); g.quadraticCurveTo(64, 2, 112, 18); g.quadraticCurveTo(124, 70, 114, 128); g.quadraticCurveTo(64, 146, 14, 130); g.quadraticCurveTo(4, 72, 16, 20); g.fillStyle = hot ? '#ff6a4d' : '#f3f6ec'; g.fill(); g.lineWidth = 7; g.strokeStyle = hot ? '#7d1f0e' : '#27474a'; g.stroke();
  g.fillStyle = hot ? '#2b0a03' : '#15363a'; g.font = '800 80px Grenze,Georgia,serif'; g.textAlign = 'center'; g.fillText(String(n), 64, 91); const k = 6 - Math.abs(7 - n); for (let i = 0; i < k; i++) g.fillRect(64 + (i - (k - 1) / 2) * 14 - 3.5, 105, 7, 17); });
