import { wallLen, freeOpeningPos } from './model.js';

const FLUSH = 0.25;   // cm: so weit dürfen zwei Wandflächen versetzt sein und gelten noch als eine
const r2 = (v) => Math.round(v * 100) / 100;

function endAt(p, w, nid, s) {
const N = p.nodes[nid]; const A = p.nodes[w.a]; const B = p.nodes[w.b]; const len = wallLen(p, w) || 1;
const u = { x: (B.x - A.x) / len, y: (B.y - A.y) / len }; const n = { x: -u.y * s, y: u.x * s };   // n: von der Wand in den Raum
const k = nid === w.a ? 1 : -1; const H = w.thick / 2;
let best = null; let hidden = false;
for (const v of Object.values(p.walls)) {
if (v.id === w.id || (v.a !== nid && v.b !== nid)) continue;
if (v.hidden) { hidden = true; continue; }
const F = p.nodes[v.a === nid ? v.b : v.a]; const l = Math.hypot(F.x - N.x, F.y - N.y) || 1; const d = { x: (F.x - N.x) / l, y: (F.y - N.y) / l };
const c = (d.x * u.x + d.y * u.y) * k; const q = d.x * n.x + d.y * n.y;   // Richtung der anderen Wand: c entlang dieser Wand, q in den Raum
const ang = (Math.atan2(q, c) + 2 * Math.PI) % (2 * Math.PI);
if (!best || ang < best.ang) best = { v, c, q, ang };
}
if (!best) return { inset: hidden ? 0 : -H };   // freies Ende: Die Wand steht um ihre halbe Dicke über den Knoten
const { v, c, q } = best; const h = v.thick / 2;
if (Math.abs(q) < 0.01) return c < 0 && Math.abs(h - H) < FLUSH ? { inset: 0, next: v, side: ((v.a === nid) === (k < 0) ? s : -s) } : { inset: 0 };
const x = (h + H * c) / q;
return { inset: c < 0 && Math.abs(x) > 2 * Math.max(h, H) ? 0 : x };   // fast gerade weiter, aber verschieden dick: Kante am Knoten
}

export function wallFace(p, wid, side = 'L') {
const w0 = p.walls[wid]; const len = wallLen(p, w0); const s0 = side === 'R' ? -1 : 1;
const chain = [{ id: wid, t0: 0, t1: len, same: true }]; const ends = [0, len];
for (const dir of [0, 1]) {
let w = w0; let s = s0; let at = dir ? w0.b : w0.a; let t = dir ? len : 0;
for (let i = 0; i < 100; i++) {
const e = endAt(p, w, at, s);
if (!e.next || chain.some((c) => c.id === e.next.id)) { t += dir ? -e.inset : e.inset; break; }
const l = wallLen(p, e.next); const from = e.next.a === at;
chain.push(dir ? { id: e.next.id, t0: t, t1: t + l, same: from } : { id: e.next.id, t0: t - l, t1: t, same: !from });
t += dir ? l : -l; w = e.next; s = e.side; at = from ? w.b : w.a;
}
ends[dir] = t;
}
const [lo, hi] = ends[1] - ends[0] > 1 ? ends : [0, len];
return { wid, side: s0 > 0 ? 'L' : 'R', lo, hi, len, thick: w0.thick, chain };
}

export function sideOf(p, wid, P) {
const w = p.walls[wid]; const A = p.nodes[w.a]; const B = p.nodes[w.b];
return (P.x - A.x) * -(B.y - A.y) + (P.y - A.y) * (B.x - A.x) >= 0 ? 'L' : 'R';
}
export const viewOf = (derived, wid, side) => ({ wall: wid, side, room: derived.wallSides[wid]?.[side] || null });
export function measureSide(derived, wid, view = null) {
const s = derived.wallSides[wid] || {};
if (!s.L !== !s.R) return s.L ? 'L' : 'R';
if (view?.wall === wid) return view.side;
if (!s.L) return 'L';
if (view?.room && s.L !== s.R) { if (view.room === s.L) return 'L'; if (view.room === s.R) return 'R'; }
return derived.rooms[s.R].area > derived.rooms[s.L].area ? 'R' : 'L';
}

export const endDist = (f, end, t, width = 0) => (end ? f.hi - t - width : t - f.lo);
export const fromEnd = (f, end, v, width = 0) => r2(end ? f.hi - v - width : f.lo + v);
export const leftEnd = (f) => (f.side === 'L' ? 0 : 1);
export const cornerDist = (f, t) => endDist(f, leftEnd(f), t);
export function planEnds(p, wid) {
const w = p.walls[wid]; const dx = p.nodes[w.b].x - p.nodes[w.a].x; const dy = p.nodes[w.b].y - p.nodes[w.a].y; const flat = Math.abs(dx) >= Math.abs(dy);
const first = (flat ? dx : dy) >= 0 ? 0 : 1; return [[first, flat ? 'links' : 'oben'], [1 - first, flat ? 'rechts' : 'unten']];
}
export function chainAt(f, t, width = 0) {
const c = f.chain.find((q) => t >= q.t0 - 0.01 && t + width <= q.t1 + 0.01) || f.chain[0];
return { id: c.id, pos: r2(c.same ? t - c.t0 : c.t1 - t - width), same: c.same };
}

export function clearRange(p, wid) {
const L = wallFace(p, wid, 'L'); const R = wallFace(p, wid, 'R');
const lo = Math.max(0, L.lo, R.lo); const hi = Math.min(L.len, L.hi, R.hi);
return hi - lo > 1 ? { lo, hi } : { lo: 0, hi: L.len };
}
const openingsOn = (p, wid, skip) => Object.values(p.openings).filter((q) => q.wallId === wid && q.id !== skip);
export function faceSpan(p, f, t0, t1, skip = null) {
let { lo, hi } = f;
for (const c of f.chain) for (const q of openingsOn(p, c.id, skip)) {
const a = c.same ? c.t0 + q.pos : c.t1 - q.pos - q.width; const b = a + q.width;
if (b <= t0 + 0.01) lo = Math.max(lo, b); else if (a >= t1 - 0.01) hi = Math.min(hi, a);
}
return { lo, hi };
}
export function growSpan(p, wid, t0, t1, skip = null) {
const c = clearRange(p, wid); let { lo, hi } = t0 >= c.lo - 0.01 && t1 <= c.hi + 0.01 ? c : { lo: 0, hi: wallLen(p, p.walls[wid]) };
for (const q of openingsOn(p, wid, skip)) { if (q.pos + q.width <= t0 + 0.01) lo = Math.max(lo, q.pos + q.width); else if (q.pos >= t1 - 0.01) hi = Math.min(hi, q.pos); }
return { lo, hi };
}
export function clearPos(p, wid, width, pos, skip = null, strict = false) {
const c = clearRange(p, wid); const others = openingsOn(p, wid, skip); const max = c.hi - width;
const free = (q) => q >= c.lo - 0.01 && q <= max + 0.01 && others.every((o) => q + width <= o.pos + 0.01 || q >= o.pos + o.width - 0.01);
const at = [pos, c.lo, max, ...others.flatMap((o) => [o.pos - width, o.pos + o.width])].filter(free).sort((a, b) => Math.abs(a - pos) - Math.abs(b - pos))[0];
return at !== undefined ? r2(at) : strict ? null : freeOpeningPos(p, wid, width, pos, skip);
}
export function clearGap(p, wid) {
const c = clearRange(p, wid); let at = c.lo; let best = 0;
for (const o of openingsOn(p, wid).sort((a, b) => a.pos - b.pos)) { best = Math.max(best, o.pos - at); at = Math.max(at, o.pos + o.width); }
return Math.max(best, c.hi - at);
}
export function snapSpan(p, f, width, pos, step, skip = null) {
const s = faceSpan(p, f, pos, pos + width, skip); const a = pos - s.lo; const b = s.hi - pos - width; const g = (v) => Math.round(v / step) * step;
return r2(a <= b ? s.lo + g(a) : s.hi - width - g(b));
}
export function snapPoint(f, pos, step) {
return Math.min(Math.max(fromEnd(f, leftEnd(f), Math.round(cornerDist(f, pos) / step) * step), 0, r2(f.lo)), f.len, r2(f.hi));
}
