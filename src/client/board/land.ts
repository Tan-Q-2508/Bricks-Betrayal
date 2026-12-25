// The big moments that change the map: land turning over, continents colliding, numbers trading places, raiders arriving.
import * as T from 'three';
import type { Board, TO } from './board';
import { isWater, NB } from '../../engine/hex';
import { V3, back, ease, glow, out, toss, GEO } from './kit';
import { longship } from './dress';

/** Light bubbles up along the crack before the land moves. */
export async function rumble(b: Board, ids: number[], ms = 1500) { const os = ids.map((i) => b.tiles.get(i)!).filter(Boolean); if (!os.length) return; b.shake = 0.1; b.stream(ms, 0.02, () => { const o = os[Math.floor(Math.random() * os.length)]; b.puff(o.g.position.clone().setY(o.y), { n: 2, col: ['#ffb067', '#ff7a3a', '#8a7a68'], spread: 1.6, up: 2, out: 0.6, s: 0.11 }); }); await b.tw(ms, (t) => os.forEach((o, i) => { o.g.position.y = Math.sin(t * 60 + i * 2) * 0.035 * Math.sin(t * Math.PI); })); os.forEach((o) => (o.g.position.y = 0)); b.shake = 0; }
export interface Change { tile: number; was: string; t: string; n: number; how: string }
const clamp = (x: number) => Math.max(0, Math.min(1, x));

/** Blind Landing: every tile flips over in a wave and shows what was underneath. */
export async function flipLand(b: Board, next: () => void, ms = 4200) {
  const old = [...b.tiles.values()]; b.tiles.clear(); next(); const neu = [...b.tiles.values()], by = new Map(old.map((o) => [o.t.id, o])); b.world.updateWorldMatrix(true, true);
  const pieces = [...b.builds.values(), ...b.roads.values()].map((x) => ({ m: x.m as T.Object3D, p: x.m.parent! })); for (const x of pieces) b.sc.attach(x.m); const life = [...b.beasts.values()].map((x: any) => x.wrap as T.Object3D); if (b.witch) life.push(b.witch); for (const w of life) w.visible = false; b.harb.visible = false;
  const far = neu.map((o) => o.g.position.x * 0.75 + o.g.position.z), lo = Math.min(...far), hi = Math.max(...far), each = 620 / ms, popped = new Set<TO>(); neu.forEach((o) => { o.g.visible = false; if (o.tag) o.tag.visible = false; });
  await b.tw(ms, (t) => neu.forEach((o, i) => {
    const k = clamp((t - ((far[i] - lo) / (hi - lo || 1)) * (1 - each)) / each), a = by.get(o.t.id), first = k < 0.5, water = isWater(o.t.t) && (!a || isWater(a.t.t)); if (water) { if (a) a.g.visible = !k; o.g.visible = k > 0; return; }
    const lift = Math.sin(k * Math.PI) * 1.5; if (a) { a.g.visible = first; a.g.rotation.x = k * Math.PI; a.g.position.y = lift; } o.g.visible = !first; o.g.rotation.x = first ? 0 : (k - 1) * Math.PI; o.g.position.y = lift;
    if (k >= 1 && !popped.has(o)) { popped.add(o); if (o.tag) o.tag.visible = true; if (popped.size % 2) b.puff(o.g.position.clone().setY(o.y), { n: 5, col: [b.look.sand, '#ffffff'], spread: 1.4, up: 1.4, s: 0.08 }); }
  }));
  old.forEach((o) => toss(o.g)); neu.forEach((o) => { o.g.visible = true; o.g.rotation.x = 0; o.g.position.y = 0; if (o.tag) o.tag.visible = true; }); for (const x of pieces) if (x.m.parent === b.sc) x.p.attach(x.m); b.harb.visible = true;
  const s0 = life.map((w) => w.scale.x); life.forEach((w) => (w.visible = true)); await b.tw(600, (t) => { life.forEach((w, i) => w.scale.setScalar(Math.max(0.01, s0[i] * back(t)))); b.harb.position.y = -0.8 * (1 - out(t)); }); b.harb.position.y = 0; for (const w of life) { const p = w.getWorldPosition(V3()); b.puff(p, { n: 10, col: ['#ffffff', b.look.sand], up: 1.6, out: 1.4, s: 0.1 }); }
}

const STAGES = [['gone'], ['peak'], ['volcano'], ['rise'], ['plain'], ['shoal', 'clay', 'slide']], LEN: Record<string, number> = { gone: 1700, rise: 2100, shoal: 1000, clay: 1000, slide: 1000, plain: 1200, peak: 1900, volcano: 1700 };
const DUST = (b: Board): Record<string, string[]> => ({ gone: ['#ffffff', b.look.sea[2]], rise: ['#ffffff', b.look.sea[2], b.look.sand], shoal: ['#ffffff', b.look.sea[2], '#ff6a4d'], clay: ['#b1563a', '#8a4630', '#d8855a'], slide: ['#7a6a60', '#5a4e48', '#a89888'], plain: ['#ffe27a', '#b9d84a', '#ffffff'], peak: ['#b8aca0', '#8a7f78', '#e8e0d4'], volcano: ['#ff7a2a', '#4a4044', '#ffc23a'] });
/** Shows each kind of change in turn: old ground goes, new ground comes. `next` swaps in the new state. */
export async function reshape(b: Board, land: Change[], next: () => void, say?: (how: string) => void) {
  const old = new Map<number, TO>(); for (const l of land) { const o = b.tiles.get(l.tile); if (o) { old.set(l.tile, o); b.tiles.delete(l.tile); } } next(); const show = (id: number, on: boolean) => { const o = b.tiles.get(id); if (o) o.g.visible = on; }; for (const l of land) show(l.tile, false);
  for (const stage of STAGES) {
    const ls = land.filter((l) => stage.includes(l.how)); if (!ls.length) continue; const how = ls[0].how; ls.forEach((l) => say?.(l.how)); const ms = LEN[how], big = how === 'peak' || how === 'volcano' || how === 'rise', dust = DUST(b); void b.lookAt(ls.map((l) => l.tile), 0.9); await b.wait(320);
    const from = ls.map((l) => old.get(l.tile)), to = ls.map((l) => b.tiles.get(l.tile)), at = ls.map((_l, i) => (to[i] ?? from[i])!.g.position.clone());
    b.shake = big ? 0.24 : how === 'plain' || how === 'shoal' ? 0 : 0.1; b.stream(ms, big ? 0.012 : 0.03, () => { const i = Math.floor(Math.random() * at.length); b.puff(at[i].clone().setY(0.4), { n: 3, col: dust[ls[i].how], spread: 1.6, up: big ? 3.4 : 1.8, out: big ? 2 : 0.9, s: big ? 0.17 : 0.11 }); }); if (how === 'volcano') b.stream(ms, 0.015, () => b.puff(at[0].clone().setY(2.2), { n: 3, col: ['#ff6a1f', '#ffc23a'], up: 6, out: 2, g: 8, life: 1.2, s: 0.15 }));
    const each = at.length > 1 ? 0.62 : 1; await b.tw(ms, (t) => at.forEach((_p, i) => {
      const k = clamp((t - (i / Math.max(1, at.length - 1 || 1)) * (1 - each)) / each), a = from[i], o = to[i], h = ls[i].how, half = h === 'gone' ? k : clamp(k / 0.45), up = clamp((k - (h === 'rise' ? 0.08 : 0.3)) / (h === 'rise' ? 0.92 : 0.7));
      if (a) { a.g.visible = half < 1; a.g.position.y = (h === 'gone' ? -3 : -2.2) * ease(half); if (h === 'gone') { a.g.rotation.z = 0.2 * half * (i % 2 ? 1 : -1); a.g.rotation.x = 0.12 * half; } else a.g.scale.y = 1 - 0.6 * half; } if (o && h !== 'gone') { o.g.visible = up > 0; const s = big ? back(up) : out(up); o.g.scale.y = h === 'rise' ? 1 : Math.max(0.02, h === 'clay' || h === 'slide' ? 1 + (1 - up) * 1.1 : s); o.g.position.y = h === 'rise' ? -2.8 * (1 - out(up)) : big ? -1.1 * (1 - out(up)) : -0.5 * (1 - up); }
    })); b.shake = 0; at.forEach((_p, i) => { const o = to[i]; if (o) { o.g.visible = true; o.g.scale.y = 1; o.g.position.y = 0; } if (from[i]) toss(from[i]!.g); }); await b.wait(big ? 650 : 420);
  }
  for (const o of old.values()) toss(o.g); for (const l of land) show(l.tile, true);
}
/** One land rams the other: a shove, a jolt, and back. */
export async function shove(b: Board, ids: number[], dir: number, seam: number[]) {
  const os = ids.map((i) => b.tiles.get(i)!).filter(Boolean), d = V3(Math.sqrt(3) * 2 * (NB[dir][0] + NB[dir][1] / 2), 0, 3 * NB[dir][1]).normalize(), sm = seam.map((i) => b.tiles.get(i)!).filter(Boolean); b.ride(ids); b.shake = 0.12;
  b.stream(1900, 0.014, () => { const o = sm[Math.floor(Math.random() * sm.length)]; if (o) b.puff(o.g.position.clone().setY(o.y), { n: 3, col: ['#b8a68c', '#8a7a68', '#ffb067'], spread: 1.5, up: 3, out: 1.6, s: 0.15 }); });
  await b.tw(900, (t) => os.forEach((o, i) => { o.g.position.y = Math.sin(t * 50 + i) * 0.03; })); const p0 = os.map((o) => o.g.position.clone().setY(0)); b.shake = 0.42; await b.tw(420, (t) => os.forEach((o, i) => o.g.position.copy(p0[i]).addScaledVector(d, 0.42 * out(t)))); await b.tw(620, (t) => { b.shake = 0.42 * (1 - t); os.forEach((o, i) => o.g.position.copy(p0[i]).addScaledVector(d, 0.42 * (1 - ease(t)))); }); b.shake = 0;
}
/** A piece of land swings round like a wheel, a sixth of a turn at a time. */
export async function turnLand(b: Board, ids: number[], at: [number, number], n: number, ms = 3000) {
  const os = ids.map((i) => b.tiles.get(i)!).filter(Boolean), W = Math.sqrt(3) * 2, c = V3(W * (at[0] + at[1] / 2), 0, 3 * at[1]), k = n > 3 ? n - 6 : n, full = -(k * Math.PI) / 3, p0 = os.map((o) => o.g.position.clone().sub(c)), up = V3(0, 1, 0); b.ride(ids); b.shake = 0.12; let f = 0; const set = new Set(ids);
  b.stream(ms, 0.02, () => { const o = os[Math.floor(Math.random() * os.length)]; if (o) b.puff(o.g.position.clone().setY(0.2), { n: 3, col: ['#ffffff', b.look.sea[2], '#b8a08a'], spread: 1.9, up: 1.7, out: 1.6, s: 0.13 }); });
  await b.tw(ms, (t) => { const s = ease(t), a = full * s; os.forEach((o, i) => { o.g.position.copy(p0[i]).applyAxisAngle(up, a).add(c); o.g.position.y = 0.5 * Math.sin(t * Math.PI) + Math.sin(t * 40 + i) * 0.02; o.g.rotation.y = a; }); if (++f % 4 === 0) b.bakeSea({ ids: set, d: c }); }); b.shake = 0; os.forEach((o) => { o.sig = ''; b.puff(o.g.position.clone().setY(0.2), { n: 5, col: ['#ffffff', b.look.sand], spread: 1.8, up: 1.5, s: 0.1 }); });
}
/** Two number stones lift off, cross in the air and land on each other's tile. */
export async function swapNumbers(b: Board, x: number, y: number, next: () => void) {
  const a = b.tiles.get(x), c = b.tiles.get(y); if (!a?.tag || !c?.tag) { next(); return; } const A = a.tag, C = c.tag, pa = A.getWorldPosition(V3()), pc = C.getWorldPosition(V3()); void b.glowTiles([x, y], '#ffd98a', 1500); b.sc.attach(A); b.sc.attach(C);
  await b.tw(1500, (t) => { const s = ease(t), h = Math.sin(t * Math.PI) * 2.6, z = 1 + Math.sin(t * Math.PI) * 0.7; A.position.lerpVectors(pa, pc, s); C.position.lerpVectors(pc, pa, s); A.position.y += h; C.position.y += h * 0.55; A.scale.set(0.86 * z, z, 1); C.scale.set(0.86 * z, z, 1); }); for (const s of [A, C]) { s.removeFromParent(); s.material.dispose(); } a.tag = c.tag = undefined; a.num = c.num = -1; next(); for (const p of [pa, pc]) b.puff(p, { n: 14, col: ['#ffd98a', '#ffffff'], up: 1.8, out: 1.6, s: 0.09 });
}
/** The raiding fleet. Held: arrows and fire send it to the bottom. Not held: it lands, burns the shore and leaves. */
export async function raid(b: Board, held: boolean) {
  const land = [...b.tiles.values()].filter((o) => !isWater(o.t.t) && o.t.t !== 'I'); if (!land.length) return; const right = V3(1, 0, 0.35).normalize(), dot = (p: T.Vector3) => p.clone().sub(b.centre).dot(right), shore = [...land].sort((p, q) => dot(q.g.position) - dot(p.g.position)).slice(0, 3), base = shore[0].g.position.clone(), side = V3(-right.z, 0, right.x), n = 7;
  const ships = Array.from({ length: n }, (_, i) => { const m = longship(i).mesh(); m.scale.setScalar(1.15); m.rotation.y = Math.atan2(right.z, -right.x) ; b.sc.add(m); const off = i - (n - 1) / 2; return { m, a: base.clone().addScaledVector(right, 17 + Math.abs(off) * 2).addScaledVector(side, off * 2.6), z: base.clone().addScaledVector(right, (held ? 3.6 : 2.5) + Math.abs(off) * 0.8).addScaledVector(side, off * 2.1), f: i * 1.3 }; });
  const bob = (s: (typeof ships)[0]) => { s.m.position.y = 0.02 + Math.sin(b.time * 3 + s.f) * 0.06; s.m.rotation.z = Math.sin(b.time * 2.2 + s.f) * 0.05; }; b.stream(1900, 0.03, () => { const s = ships[Math.floor(Math.random() * n)]; b.puff(s.m.position.clone().setY(0.1), { n: 2, col: ['#ffffff', b.look.sea[2]], spread: 0.6, up: 1.1, out: 1.3, s: 0.1 }); });
  void b.lookAt(shore.slice(0, 1).map((o) => o.t.id), 1.5); await b.tw(1900, (t) => ships.forEach((s) => { s.m.position.lerpVectors(s.a, s.z, out(t)); bob(s); }));
  if (held) {
    const shots = Array.from({ length: 26 }, (_, i) => { const m = new T.Mesh(GEO.ball, glow('#ffb03a', 2.6)); m.userData.keep = true; m.scale.setScalar(0.12); m.visible = false; b.sc.add(m); const from = shore[i % shore.length].g.position.clone().add(V3((Math.random() - 0.5) * 2, 1, (Math.random() - 0.5) * 2)), s = ships[i % n]; return { m, from, s, at: (i / 26) * 0.7 }; });
    await b.tw(1500, (t) => { ships.forEach(bob); for (const x of shots) { const k = clamp((t - x.at) / 0.3); x.m.visible = k > 0 && k < 1; if (!x.m.visible) continue; x.m.position.lerpVectors(x.from, x.s.m.position, k); x.m.position.y += Math.sin(k * Math.PI) * 2.6 + 0.6 * k; if (Math.random() < 0.3) b.puff(x.m.position.clone(), { n: 1, col: ['#ff8a2a', '#ffd45a'], up: 0.3, out: 0.3, g: 0, life: 0.4, s: 0.09 }); } }); shots.forEach((x) => toss(x.m));
    b.stream(1500, 0.012, () => { const s = ships[Math.floor(Math.random() * n)]; b.puff(s.m.position.clone().setY(0.7), { n: 2, col: ['#ff7a1f', '#ffc23a', '#3a3234'], spread: 0.6, up: 2.2, out: 0.4, g: -0.4, life: 0.8, s: 0.18 }); }); await b.tw(1700, (t) => ships.forEach((s, i) => { const k = clamp(t * 1.4 - (i % 3) * 0.16); s.m.position.y = -2.6 * k * k; s.m.rotation.x = k * 0.9 * (i % 2 ? 1 : -1); s.m.rotation.z = -k * 0.5; }));
  } else {
    b.shake = 0.12; void b.fire(shore.map((o) => o.t.id), 1900); await b.tw(1900, (t) => { if (t > 0.3) b.shake = 0; ships.forEach(bob); }); await b.tw(1300, (t) => ships.forEach((s) => { s.m.rotation.y = Math.atan2(right.z, -right.x) + Math.PI * clamp(t * 2.6); s.m.position.lerpVectors(s.z, s.a, ease(clamp((t - 0.2) / 0.8))); bob(s); }));
  } ships.forEach((s) => toss(s.m)); await b.unlook();
}
