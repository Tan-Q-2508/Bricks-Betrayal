// How creatures get about: some fly, some glide, some hop across country, and some dive and come up elsewhere.
import * as T from 'three';
import type { Board, TO } from './board';
import { makeBeast, type Beast } from './beasts';
import { BEASTS } from '../../engine/defs';
import { isWater } from '../../engine/hex';
import { V3, back, ease, out } from './kit';

export const SIZE = 1.5;
const DIVE = new Set(['tentacles', 'whirl', 'shade', 'seal', 'turtle', 'ship']), FLY = new Set(['bird', 'dragon', 'horse']), clamp = (x: number) => Math.max(0, Math.min(1, x));
/** A creature on the board. `wrap` stands on the tile, `pose` turns the creature to whoever is watching, and `yaw` is where it heads while it travels. */
export interface Critter extends Beast { k: string; tile: number; heads: number; wrap: T.Group; pose: T.Group; yaw: number | null }
export function critter(k: string, heads: number): Critter { const b = makeBeast(k, heads), wrap = new T.Group(), pose = new T.Group(); pose.rotation.order = 'YXZ'; pose.add(b.g); wrap.add(pose, aura(k)); return { ...b, k, heads, tile: -1, wrap, pose, yaw: null }; }
/** Creatures look at the player: they turn with the view, and tall ones lean back a little, so their faces show from high above. */
export function attend(b: Critter, az: number, steep: number, dt: number) { const p = b.pose.rotation; let d = (b.yaw ?? az) - p.y; d -= Math.round(d / 6.2832) * 6.2832; p.y += d * (1 - Math.exp(-dt * (b.yaw === null ? 5 : 12))); p.x += ((b.yaw === null ? -b.lean * steep : 0) - p.x) * (1 - Math.exp(-dt * 8)); }
/** Where a creature stands on its tile: in front of the number, never on top of it. */
export const stand = (o: TO) => V3(0.72, isWater(o.t.t) ? 0.05 : o.y + 0.02, 0.62);
const paints = new Map<string, T.Material>(), paint = (color: string, opacity: number) => { let m = paints.get(color); if (!m) paints.set(color, (m = new T.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, fog: false, toneMapped: false }))); return m; };
/** A dark disc with a ring shows friend (green) or foe (red) at a glance, and keeps pale creatures readable on pale land. */
function aura(k: string) { const g = new T.Group(), add = (geo: T.BufferGeometry, color: string, opacity: number, y: number) => { const m = new T.Mesh(geo.rotateX(-Math.PI / 2), paint(color, opacity)); m.position.y = y; m.renderOrder = 2; m.raycast = () => {}; g.add(m); }; add(new T.CircleGeometry(0.41, 28), '#0b2328', 0.34, 0.065); add(new T.RingGeometry(0.41, 0.5, 32), BEASTS[k].helper ? '#8ff5b4' : '#ff5a3c', 0.92, 0.07); g.name = 'aura'; return g; }
const ringOn = (w: T.Group, on: boolean) => { const r = w.getObjectByName('aura'); if (r) r.visible = on; };
/** A ring of dust that runs outwards over the ground. */
export async function shock(b: Board, at: T.Vector3, col: string, r = 3.2) { const m = new T.Mesh(new T.RingGeometry(0.82, 1, 44).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: col, transparent: true, depthWrite: false, fog: false, toneMapped: false })); m.position.copy(at).setY(at.y + 0.12); m.renderOrder = 4; b.sc.add(m); await b.tw(650, (t) => { m.scale.setScalar(0.3 + r * out(t)); (m.material as T.MeshBasicMaterial).opacity = 0.9 * (1 - t); }); m.removeFromParent(); m.geometry.dispose(); }

/** A creature wakes: it climbs out of the ground, comes up from the deep or swoops down from the sky, and then its ring lights up. */
export async function arise(b: Board, i: number, k: string, late = 0) {
  const B = b.beasts.get(i + k), o = B && b.tiles.get(B.tile); if (!B || !o) return; const w = B.wrap, p = w.position.clone(), at = o.g.position.clone().add(p), art = BEASTS[k].art, sea = isWater(o.t.t), air = FLY.has(art) && !sea, col = sea ? ['#ffffff', b.look.sea[2]] : ['#8a7a68', '#d8c8a8', BEASTS[k].tint];
  w.visible = false; b.tidy(); ringOn(w, false); if (late) await b.wait(late); w.visible = true; b.tidy(); b.shake = air ? 0 : 0.1; b.stream(760, 0.02, () => b.puff(at.clone().setY(at.y + 0.1), { n: 3, col, spread: 1, up: sea ? 3 : 2, out: 1.2, s: 0.12 }));
  await b.tw(980, (t) => { const s = Math.min(1.06, back(t)); w.scale.setScalar(SIZE * (sea ? 1 : 0.35 + 0.65 * s)); w.position.set(p.x, p.y + (air ? 6 * (1 - out(t)) : -(sea ? 3.6 : 2.2) * (1 - s)), p.z); });
  w.position.copy(p); w.scale.setScalar(SIZE); ringOn(w, true); void shock(b, at, '#ff8a5c'); await b.tw(200, (t) => { b.shake = 0.1 * (1 - t); }); b.shake = 0;
}
export async function roar(b: Board, i: number, k: string) {
  const B = b.beasts.get(i + k); if (!B) return; if (!B.wrap.visible) return arise(b, i, k); const w = B.wrap, g = B.g, c = BEASTS[k].tint, p = w.getWorldPosition(V3()); b.tidy(); b.shake = 0.08; b.stream(600, 0.03, () => b.puff(p.clone().setY(p.y + 0.2), { n: 2, col: [c, '#ffffff'], spread: 0.7, up: 2, out: 1.2, s: 0.09 }));
  await b.tw(760, (t) => { const s = Math.sin(t * Math.PI); w.scale.setScalar(SIZE * (1 + 0.42 * s)); g.rotation.x = -0.28 * Math.sin(t * Math.PI * 2) * (1 - t * 0.4); }); w.scale.setScalar(SIZE); g.rotation.x = 0; b.shake = 0;
}
export async function travel(b: Board, i: number, k: string, to: number) {
  const o = b.tiles.get(to), B = b.beasts.get(i + k); if (!B || !o) return; const w = B.wrap, art = BEASTS[k].art, c = BEASTS[k].tint, sea = isWater(o.t.t) || DIVE.has(art); w.visible = true; const a = w.getWorldPosition(V3()), e = o.g.position.clone().add(stand(o)), dx = e.x - a.x, dz = e.z - a.z, far = Math.hypot(dx, dz), turn = (t: number) => { B.yaw = t < 0.86 ? -Math.atan2(dz, dx) - B.rest : null; };
  b.sc.add(w); w.position.copy(a); ringOn(w, false); B.tile = -1; b.tidy();
  if (sea) {
    const foam = ['#ffffff', b.look.sea[2]], boil = b.seaU.boil.value; b.stream(500, 0.02, () => b.puff(a.clone().setY(0.15), { n: 3, col: foam, spread: 1, up: 2.2, s: 0.12 })); await b.tw(560, (t) => { w.position.y = a.y - 3.6 * t * t; w.rotation.z = Math.sin(t * 9) * 0.12; }); w.rotation.z = 0;
    const n = 18; let last = -1; await b.tw(Math.min(1100, 300 + far * 60), (t) => { const j = Math.floor(ease(t) * n); boil.set(a.x + dx * ease(t), a.z + dz * ease(t), 0.55); if (j > last) { last = j; b.puff(V3(a.x + dx * ease(t), 0.12, a.z + dz * ease(t)), { n: 5, col: foam, spread: 0.7, up: 0.9, s: 0.08 }); } });
    boil.set(e.x, e.z, 0); b.stream(900, 0.02, () => b.puff(e.clone().setY(0.15), { n: 4, col: foam, spread: 1.2, up: 3.2, s: 0.13 })); b.shake = 0.1; await b.tw(1000, (t) => { boil.z = Math.sin(t * Math.PI); w.position.set(e.x, e.y - 3.6 * (1 - Math.min(1.06, back(t))), e.z); }); boil.z = 0;
  } else if (FLY.has(art)) {
    await b.tw(Math.min(1900, 1000 + far * 45), (t) => { const s = ease(t); w.position.set(a.x + dx * s, a.y + (e.y - a.y) * s + Math.sin(s * Math.PI) * (2.4 + far * 0.12) + Math.sin(t * 40) * 0.05, a.z + dz * s); turn(t); w.rotation.z = Math.sin(t * 7) * 0.14; if (Math.random() < 0.6) b.puff(w.position, { n: 1, col: [c, '#ffffff'], spread: 0.3, up: 0.1, out: 0.3, g: 1, life: 0.9, s: 0.08 }); }); w.rotation.z = 0;
  } else if (art === 'ghost') {
    await b.tw(Math.min(1900, 1000 + far * 50), (t) => { const s = ease(t); w.position.set(a.x + dx * s + Math.sin(t * 11) * 0.25, a.y + (e.y - a.y) * s + 0.7 * Math.sin(s * Math.PI) + Math.sin(t * 9) * 0.1, a.z + dz * s); turn(t); w.rotation.x = 0.22 * Math.sin(s * Math.PI); b.puff(w.position.clone().setY(w.position.y + 0.4), { n: 1, col: [c, '#ffffff'], spread: 0.25, up: 0.5, out: 0.2, g: -0.4, life: 1.1, s: 0.13 }); }); w.rotation.x = 0;
  } else {
    const hops = Math.max(2, Math.min(6, Math.round(far / 3))); let at = 0; await b.tw(Math.min(1900, 340 * hops), (t) => { const s = t * hops, f = s - Math.floor(s), n = Math.floor(s); w.position.set(a.x + dx * t, a.y + (e.y - a.y) * t + Math.sin(f * Math.PI) * (t >= 1 ? 0 : 1.15), a.z + dz * t); turn(t); w.scale.set(SIZE * (1 + 0.12 * Math.cos(f * 6.28)), SIZE * (1 - 0.14 * Math.cos(f * 6.28)), SIZE * (1 + 0.12 * Math.cos(f * 6.28))); if (n > at && n < hops) { at = n; b.puff(w.position.clone(), { n: 9, col: ['#d8c8a8', '#a89878'], out: 1.6, up: 1.3, s: 0.11 }); } }); w.scale.setScalar(SIZE);
  }
  B.yaw = null; w.rotation.set(0, 0, 0); void shock(b, e, BEASTS[k].helper ? '#b8ffd0' : '#ff8a5c'); if (!sea) b.puff(e, { n: 26, col: ['#d8c8a8', '#a89878', c], out: 2.6, up: 2, s: 0.14 }); b.shake = 0.14; B.tile = to; o.g.add(w); b.seat(w, o); ringOn(w, true); b.tidy(); await b.tw(220, (t) => { b.shake = 0.14 * (1 - t); }); b.shake = 0;
}
export async function flee(b: Board, i: number, k: string) {
  const B = b.beasts.get(i + k); if (!B) return; const w = B.wrap, home = w.parent, p0 = w.position.clone(), a = w.getWorldPosition(V3()), d = a.clone().sub(b.centre).setY(0); if (d.lengthSq() < 0.5) d.set(0.6, 0, -0.8); d.normalize(); ringOn(w, false); w.visible = true;
  for (let j = 0; j < 3; j++) { b.puff(a.clone().setY(a.y + 0.7), { n: 16, col: ['#ffd45a', '#ff8a3a', '#ffffff'], out: 3, up: 2.6, s: 0.1 }); b.shake = 0.12; await b.tw(210, (t) => { w.rotation.z = Math.sin(t * 12) * 0.3; w.position.x = p0.x + Math.sin(t * 20) * 0.08; }); } b.shake = 0; w.rotation.z = 0;
  b.sc.add(w); w.position.copy(a); B.yaw = -Math.atan2(d.z, d.x) - B.rest; const low = DIVE.has(BEASTS[k].art); await b.tw(1200, (t) => { const s = t * t; w.position.set(a.x + d.x * s * 11, low ? a.y - 3 * s : a.y + Math.abs(Math.sin(t * 13)) * 0.9 * (1 - t) + s * 3, a.z + d.z * s * 11); w.scale.setScalar(SIZE * (1 - 0.92 * s)); if (Math.random() < 0.7) b.puff(w.position, { n: 1, col: ['#d8c8a8', '#ffffff'], spread: 0.3, up: 0.8, s: 0.1 }); });
  w.visible = false; b.tidy(); B.yaw = null; home?.add(w); w.position.copy(p0); w.rotation.set(0, 0, 0); w.scale.setScalar(SIZE); ringOn(w, true); b.puff(a, { n: 30, col: ['#ffe27a', '#ffffff', '#9fe0a8'], spread: 0.8, up: 2.4, out: 1.2, s: 0.1 });
}
