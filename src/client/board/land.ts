// The big moments that change the map: land turning over, continents colliding, numbers trading places, raiders arriving.
import * as T from 'three';
import type { Board, TO } from './board';
import { isWater, NB } from '../../engine/hex';
import { V3, back, ease, glow, out, toss, GEO } from './kit';
import { longship } from './dress';
import { backRoom, wayRound, type XZ } from '../../engine/crack';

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
      const solid = !!a && !isWater(a.t.t) && h !== 'gone'; // old ground stays underneath until the new ground covers it, so no hole ever shows
      if (a) { if (a.tag) a.tag.visible = k < 0.12; if (solid) { a.g.visible = up < 0.92; a.g.position.y = -0.3 * a.y * ease(half); a.g.scale.y = 1 - 0.35 * half; } else { a.g.visible = half < 1; a.g.position.y = (h === 'gone' ? -3 : -2.2) * ease(half); if (h === 'gone') { a.g.rotation.z = 0.2 * half * (i % 2 ? 1 : -1); a.g.rotation.x = 0.12 * half; } else a.g.scale.y = 1 - 0.6 * half; } }
      if (o && h !== 'gone') { o.g.visible = up > 0; if (o.tag) o.tag.visible = up > 0.85; const s = big ? back(up) : out(up); o.g.scale.y = h === 'rise' ? 1 : Math.max(0.02, h === 'clay' || h === 'slide' ? 1 + (1 - up) * 1.1 : s); o.g.position.y = h === 'rise' ? -2.8 * (1 - out(up)) : big ? (solid ? -0.5 : -1.1) * (1 - out(up)) : -0.5 * (1 - up); }
    })); b.shake = 0; at.forEach((_p, i) => { const o = to[i]; if (o) { o.g.visible = true; o.g.scale.y = 1; o.g.position.y = 0; if (o.tag) { o.tag.visible = true; const s = o.tag, w = 0.86; void b.tw(260, (t) => s.scale.set(w * back(t), back(t), 1)); } } if (from[i]) toss(from[i]!.g); }); await b.wait(big ? 650 : 420);
  }
  for (const o of old.values()) toss(o.g); for (const l of land) show(l.tile, true);
}
const xz = (o: TO): XZ => [o.g.position.x, o.g.position.z], WAY = (dir: number) => V3(Math.sqrt(3) * 2 * (NB[dir][0] + NB[dir][1] / 2), 0, 3 * NB[dir][1]).normalize();
/** One land rams the other: it pulls back, a gap of water opens, then it crashes in. */
export async function shove(b: Board, ids: number[], dir: number, seam: number[]) {
  const os = ids.map((i) => b.tiles.get(i)!).filter(Boolean), d = WAY(dir), sm = seam.map((i) => b.tiles.get(i)!).filter(Boolean), room = backRoom(os.map(xz), b.others(new Set(ids)), [-d.x, -d.z], 1.5), p0 = os.map((o) => o.g.position.clone().setY(0)); b.ride(ids); b.fadeWarn(); let f = 0;
  const put = (x: number, y = 0) => { os.forEach((o, i) => o.g.position.copy(p0[i]).addScaledVector(d, x).setY(y ? Math.sin(b.time * 50 + i) * y : 0)); if (++f % 4 === 0) b.bakeSea(); }; b.shake = 0.1; await b.tw(room ? 1300 : 700, (t) => put(-room * ease(t), 0.02)); b.shake = 0; await b.wait(260);
  await b.tw(room ? 520 : 200, (t) => put(-room * (1 - t * t * t))); b.shake = 0.5; for (const o of sm) b.puff(o.g.position.clone().setY(o.y), { n: 16, col: ['#b8a68c', '#8a7a68', '#ffb067'], spread: 1.7, up: 4, out: 2.6, s: 0.17 }); await b.tw(700, (t) => { b.shake = 0.5 * (1 - t); put(-0.16 * Math.abs(Math.sin(t * 9)) * (1 - t)); }); put(0); b.shake = 0; b.bakeSea();
}
/** A piece of land breaks off, pulls clear into open water, turns there, and sails into its new place. It never passes over other land. */
export async function turnLand(b: Board, ids: number[], at: [number, number], n: number, ms = 5400) {
  const os = ids.map((i) => b.tiles.get(i)!).filter(Boolean), W = Math.sqrt(3) * 2, c = V3(W * (at[0] + at[1] / 2), 0, 3 * at[1]), k = n > 3 ? n - 6 : n, full = -(k * Math.PI) / 3, up = V3(0, 1, 0), p0 = os.map((o) => o.g.position.clone().setY(0)), p1 = p0.map((p) => p.clone().sub(c).applyAxisAngle(up, full).add(c)), way = wayRound(p0.map((p): XZ => [p.x, p.z]), p1.map((p): XZ => [p.x, p.z]), b.others(new Set(ids))); if (!way) { os.forEach((o, i) => { o.g.position.copy(p1[i]); o.g.rotation.y = full; o.sig = ''; }); return; }
  const g = V3(way.from[0], 0, way.from[1]), h = V3(way.to[0], 0, way.to[1]), A = g.clone().add(V3(way.out[0], 0, way.out[1])), B = h.clone().add(V3(way.into[0], 0, way.into[1])), r0 = p0.map((p) => p.clone().sub(g)), l1 = A.distanceTo(g), l2 = Math.max(A.distanceTo(B), 4 + Math.abs(full) * way.size * 0.6), l3 = B.distanceTo(h), sum = l1 + l2 + l3, m = V3(), rim = [A, B].flatMap((p) => [0, 1, 2, 3].map((i) => p.clone().add(V3(Math.cos(i * 1.571), 0, Math.sin(i * 1.571)).multiplyScalar(way.size)))); b.ride(ids); b.fadeWarn(); b.shake = 0.12; let f = 0;
  void b.lookPts([...p0, ...p1, ...rim], 1); b.stream(ms, 0.016, () => { const o = os[Math.floor(Math.random() * os.length)]; if (o) b.puff(o.g.position.clone().setY(0.2), { n: 3, col: ['#ffffff', b.look.sea[2]], spread: 1.9, up: 1.5, out: 1.7, s: 0.13 }); });
  const set = (x: number, a: number, t: number) => { os.forEach((o, i) => { o.g.position.copy(r0[i]).applyAxisAngle(up, a).add(m); o.g.position.y = Math.sin(t * 34 + i) * 0.018; o.g.rotation.y = a; }); void x; if (++f % 4 === 0) { b.bakeSea(); b.shy(os); } };
  await b.tw(Math.max(900, (ms * l1) / sum), (t) => { m.lerpVectors(g, A, ease(t)); set(0, 0, t); }); b.shake = 0; await b.tw(Math.max(1400, (ms * l2) / sum), (t) => { m.lerpVectors(A, B, ease(t)); set(1, full * ease(t), t); }); await b.tw(Math.max(900, (ms * l3) / sum), (t) => { m.lerpVectors(B, h, ease(t)); set(2, full, t); });
  b.shake = 0.3; os.forEach((o, i) => { o.g.position.copy(p1[i]); o.sig = ''; b.puff(o.g.position.clone().setY(0.2), { n: 6, col: ['#ffffff', b.look.sand, '#b8a08a'], spread: 1.8, up: 1.9, s: 0.11 }); }); await b.tw(420, (t) => { b.shake = 0.3 * (1 - t); }); b.shake = 0; b.shy([]);
}
/** Hidden land turns over and shows what it is. */
export async function reveal(b: Board, tile: number, next: () => void) {
  const a = b.tiles.get(tile); if (!a) { next(); return; } b.tiles.delete(tile); next(); const o = b.tiles.get(tile); if (!o) { toss(a.g); return; } o.g.visible = false; if (o.tag) o.tag.visible = false;
  await b.tw(900, (t) => { const k = ease(t), first = k < 0.5, y = Math.sin(k * Math.PI) * 1.7; a.g.visible = first; o.g.visible = !first; a.g.rotation.x = k * Math.PI; o.g.rotation.x = first ? 0 : (k - 1) * Math.PI; a.g.position.y = o.g.position.y = y; }); toss(a.g); o.g.rotation.x = 0; o.g.position.y = 0; b.puff(o.g.position.clone().setY(o.y), { n: 22, col: ['#ffffff', b.look.sand, '#ffe27a'], spread: 1.3, up: 2.2, out: 1.6, s: 0.1 }); if (o.tag) { o.tag.visible = true; const s = o.tag; await b.tw(260, (t) => s.scale.set(0.86 * back(t), back(t), 1)); }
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
