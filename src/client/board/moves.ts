// How creatures get about: some fly, some glide, some hop across country, and some dive and come up elsewhere.
import * as T from 'three';
import type { Board, TO } from './board';
import { BEASTS } from '../../engine/defs';
import { isWater } from '../../engine/hex';
import { V3, back, ease, out } from './kit';

export const SIZE = 1.5;
const DIVE = new Set(['tentacles', 'whirl', 'shade', 'seal', 'turtle', 'ship']), FLY = new Set(['bird', 'dragon', 'horse']), clamp = (x: number) => Math.max(0, Math.min(1, x));
const wrapOf = (b: Board, i: number, k: string) => (b.beasts.get(i + k) as any)?.wrap as T.Group | undefined;
/** Where a creature stands on its tile: in front of the number, never on top of it. */
export const stand = (o: TO) => V3(0.72, isWater(o.t.t) ? 0.05 : o.y + 0.02, 0.62);
/** A ring on the ground shows friend (green) or foe (red) at a glance. */
export function aura(k: string) { const m = new T.Mesh(new T.RingGeometry(0.4, 0.5, 30).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: BEASTS[k].helper ? '#8ff5b4' : '#ff5a3c', transparent: true, opacity: 0.85, depthWrite: false, fog: false, toneMapped: false })); m.position.y = 0.07; m.renderOrder = 2; m.name = 'aura'; return m; }
const ringOn = (w: T.Group, on: boolean) => { const r = w.getObjectByName('aura'); if (r) r.visible = on; };
/** A ring of dust that runs outwards over the ground. */
export async function shock(b: Board, at: T.Vector3, col: string, r = 3.2) { const m = new T.Mesh(new T.RingGeometry(0.82, 1, 44).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: col, transparent: true, depthWrite: false, fog: false, toneMapped: false })); m.position.copy(at).setY(at.y + 0.12); m.renderOrder = 4; b.sc.add(m); await b.tw(650, (t) => { m.scale.setScalar(0.3 + r * out(t)); (m.material as T.MeshBasicMaterial).opacity = 0.9 * (1 - t); }); m.removeFromParent(); m.geometry.dispose(); }

export async function roar(b: Board, i: number, k: string) {
  const w = wrapOf(b, i, k); if (!w) return; const c = BEASTS[k].tint, p = w.getWorldPosition(V3()), g = w.children[0]; w.visible = true; b.shake = 0.08; b.stream(600, 0.03, () => b.puff(p.clone().setY(p.y + 0.2), { n: 2, col: [c, '#ffffff'], spread: 0.7, up: 2, out: 1.2, s: 0.09 }));
  await b.tw(760, (t) => { const s = Math.sin(t * Math.PI); w.scale.setScalar(SIZE * (1 + 0.42 * s)); g.rotation.x = -0.28 * Math.sin(t * Math.PI * 2) * (1 - t * 0.4); }); w.scale.setScalar(SIZE); g.rotation.x = 0; b.shake = 0;
}
export async function travel(b: Board, i: number, k: string, to: number) {
  const w = wrapOf(b, i, k), o = b.tiles.get(to), B = b.beasts.get(i + k) as any; if (!w || !o) return; const art = BEASTS[k].art, c = BEASTS[k].tint, sea = isWater(o.t.t) || DIVE.has(art); w.visible = true; const a = w.getWorldPosition(V3()), e = o.g.position.clone().add(stand(o)), dx = e.x - a.x, dz = e.z - a.z, far = Math.hypot(dx, dz), yaw = art === 'dragon' ? -Math.atan2(dz, dx) : Math.atan2(dx, dz), turn = (t: number) => { let y = yaw; if (y > Math.PI) y -= 2 * Math.PI; w.rotation.y = y * clamp(t * 7) * clamp((1 - t) * 7); };
  b.sc.add(w); w.position.copy(a); ringOn(w, false);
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
  w.rotation.set(0, 0, 0); void shock(b, e, BEASTS[k].helper ? '#b8ffd0' : '#ff8a5c'); if (!sea) b.puff(e, { n: 26, col: ['#d8c8a8', '#a89878', c], out: 2.6, up: 2, s: 0.14 }); b.shake = 0.14; await b.tw(220, (t) => { b.shake = 0.14 * (1 - t); }); b.shake = 0; B.tile = to; o.g.add(w); b.seat(w, o); ringOn(w, true);
}
export async function flee(b: Board, i: number, k: string) {
  const w = wrapOf(b, i, k); if (!w) return; const home = w.parent, p0 = w.position.clone(), a = w.getWorldPosition(V3()), d = a.clone().sub(b.centre).setY(0); if (d.lengthSq() < 0.5) d.set(0.6, 0, -0.8); d.normalize(); ringOn(w, false); w.visible = true;
  for (let j = 0; j < 3; j++) { b.puff(a.clone().setY(a.y + 0.7), { n: 16, col: ['#ffd45a', '#ff8a3a', '#ffffff'], out: 3, up: 2.6, s: 0.1 }); b.shake = 0.12; await b.tw(210, (t) => { w.rotation.z = Math.sin(t * 12) * 0.3; w.position.x = p0.x + Math.sin(t * 20) * 0.08; }); } b.shake = 0; w.rotation.z = 0;
  b.sc.add(w); w.position.copy(a); w.rotation.y = Math.atan2(d.x, d.z); const low = DIVE.has(BEASTS[k].art); await b.tw(1200, (t) => { const s = t * t; w.position.set(a.x + d.x * s * 11, low ? a.y - 3 * s : a.y + Math.abs(Math.sin(t * 13)) * 0.9 * (1 - t) + s * 3, a.z + d.z * s * 11); w.scale.setScalar(SIZE * (1 - 0.92 * s)); if (Math.random() < 0.7) b.puff(w.position, { n: 1, col: ['#d8c8a8', '#ffffff'], spread: 0.3, up: 0.8, s: 0.1 }); });
  w.visible = false; home?.add(w); w.position.copy(p0); w.rotation.set(0, 0, 0); w.scale.setScalar(SIZE); ringOn(w, true); b.puff(a, { n: 30, col: ['#ffe27a', '#ffffff', '#9fe0a8'], spread: 0.8, up: 2.4, out: 1.2, s: 0.1 });
}
