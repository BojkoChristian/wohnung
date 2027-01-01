import { pointInPoly, projectOnSegment } from './geom2d.js';
import { floorZ } from './rooms.js';
import { rayPoly } from './dims.js';
import { Ceiling } from './ceiling.js';
import { wallRects } from './skyarea.js';
import { purlinPoint } from './pfetten.js';

export const SKY_SIZES = {
slope: [[55, 78], [78, 98], [78, 118], [78, 140], [94, 118], [114, 118], [114, 140], [134, 98]],
flat: [[60, 60], [80, 80], [100, 100], [120, 120], [150, 100]],
};
export const SKY_DEFAULT = { slope: { w: 78, l: 118 }, flat: { w: 80, l: 80 } };
export const SKY_FRAMES = { eiche_hell: 'Eiche hell', weiss: 'Weiß' };
export const skyFrame = (sk) => (sk.frame === 'weiss' ? 'weiss' : 'eiche_hell');
export function setSkyFrame(sk, v) { if (v === 'weiss') sk.frame = v; else delete sk.frame; return sk; }
export const SKY_MIN = 20;
export const SKY_MAX = 400;
const TOL = 0.1;   // cm: Lagen sind auf 1 mm gerundet, so viel darf ein bündiges Fenster überstehen
const rad = (d) => (d * Math.PI) / 180;
const r1 = (v) => Math.round(v * 10) / 10 + 0;

export const skyName = (flat) => (flat ? 'Deckenfenster' : 'Dachfenster');
export const skySize = (sk) => `${r1(sk.w).toLocaleString('de-DE')} × ${r1(sk.l).toLocaleString('de-DE')}`;

export function skyRoom(derived, P) {
for (const d of Object.values(derived.rooms)) if (pointInPoly(P, d.center) || d.center.some((a, i) => projectOnSegment(P, a, d.center[(i + 1) % d.center.length]).d < 0.06)) return d.room.id;
return null;
}
export function skyShares(derived, sk) {
const out = new Map(); const rid = skyRoom(derived, sk); const d = derived.rooms[rid]; if (!d) return out;
const o = skyPose(d, sk); const N = 10;
if (skyCorners(sk, o).every((c) => pointInPoly(c, d.center))) return out.set(rid, 1);
for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
const a = ((i + 0.5) / N) * 2 - 1; const b = ((j + 0.5) / N) * 2 - 1;
const id = skyRoom(derived, { x: sk.x + o.t.x * o.hw * a + o.n.x * o.hd * b, y: sk.y + o.t.y * o.hw * a + o.n.y * o.hd * b }) || rid;
out.set(id, (out.get(id) || 0) + 1 / (N * N));
}
return out;
}
const { dist: along } = Ceiling;
export const flatAt = (d, P) => d.ceilingAt.faceAt(P).flat;
function poseIn(d, sk, plane) {
let t; let n; let c = 1; let s = 0;
if (!plane) { const r = rad(sk.rot || 0); t = { x: Math.cos(r), y: Math.sin(r) }; n = { x: -t.y, y: t.x }; }
else { n = plane.n; t = { x: -n.y, y: n.x }; const a = Math.atan(plane.tan); c = Math.cos(a); s = Math.sin(a); }
return {
flat: !plane, plane, t, n, cos: c, hw: sk.w / 2, hd: (sk.l * c) / 2, y: d.ceilingAt.fn(sk.x, sk.y),
ax: { x: t.x, y: 0, z: t.y }, ay: { x: -n.x * s, y: c, z: -n.y * s }, az: { x: n.x * c, y: s, z: n.y * c },
};
}
export const skyPose = (d, sk) => poseIn(d, sk, d.ceilingAt.faceAt(sk).plane || null);
export const skyCorners = (sk, o) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ({ x: sk.x + o.t.x * o.hw * a + o.n.x * o.hd * b, y: sk.y + o.t.y * o.hw * a + o.n.y * o.hd * b }));

export function alignRot(d) {
let v; let period = 180;
if (d.ceilingAt.sloped) {
const c = { x: 0, y: 0 }; for (const q of d.inner) { c.x += q.x / d.inner.length; c.y += q.y / d.inner.length; }
const h = (q) => q.base + along(q, c) * q.tan; const { n } = d.ceilingAt.planes.reduce((a, b) => (h(b) < h(a) - 0.01 ? b : a));   // die Schräge, die über dem Raum am tiefsten liegt
v = { x: -n.y, y: n.x }; } else {
period = 90; let best = 0;
d.sky.inner.forEach((a, i) => { const b = d.sky.inner[(i + 1) % d.sky.inner.length]; const l = Math.hypot(b.x - a.x, b.y - a.y); if (l > best) { best = l; v = { x: b.x - a.x, y: b.y - a.y }; } });
}
let a = (Math.atan2(v.y, v.x) * 180) / Math.PI;
a -= Math.round(a / period) * period;
return Math.abs(a) < 2 ? 0 : r1(a);   // leicht schief gezeichnete Wände zählen als gerade
}

const support = (o, m) => o.hw * Math.abs(m.x * o.t.x + m.y * o.t.y) + o.hd * Math.abs(m.x * o.n.x + m.y * o.n.y);
function hits(C, o, { pts }) {
const r = o.hw + o.hd; let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
for (const q of pts) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
if (C.x + r < x0 || C.x - r > x1 || C.y + r < y0 || C.y - r > y1) return false;
return pointInPoly(C, pts) || pts.some((a, i) => crosses(C, o, a, pts[(i + 1) % pts.length]));
}
function crosses(C, o, A, B) {
let t0 = 0; let t1 = 1;
for (const [ax, h] of [[o.t, o.hw - TOL], [o.n, o.hd - TOL]]) {
const a = (A.x - C.x) * ax.x + (A.y - C.y) * ax.y; const b = (B.x - A.x) * ax.x + (B.y - A.y) * ax.y;
if (Math.abs(b) < 1e-9) { if (Math.abs(a) >= h) return false; continue; }
const u = (-h - a) / b; const v = (h - a) / b;
t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
}
return t1 - t0 > 1e-9;
}
function overlap(C, o, D, q) {
for (const m of [o.t, o.n, q.t, q.n]) if (Math.abs((C.x - D.x) * m.x + (C.y - D.y) * m.y) >= support(o, m) + support(q, m) - TOL) return false;
return true;
}
function neighbours(p, derived, d, id) {
return Object.values(p.skylights || {}).filter((o) => o.id !== id && d.sky.comp.includes(skyRoom(derived, o))).map((o) => ({ x: o.x, y: o.y, o: skyPose(d, o) }));
}
function check(d, C, o, zone, others) {
const { inner } = d.sky;
if (!pointInPoly(C, inner)) return 'room';
for (let i = 0; i < inner.length; i++) if (crosses(C, o, inner[i], inner[(i + 1) % inner.length])) return 'room';
if (d.sky.blocks.some((b) => hits(C, o, b))) return 'room';
for (const { m, P } of zone.limits) if (m.x * (C.x - P.x) + m.y * (C.y - P.y) < support(o, m) - TOL) return 'kink';
return others.some((q) => overlap(C, o, q, q.o)) ? 'overlap' : null;
}
const zonesOf = (d, o) => d.ceilingAt.zones(d.sky.inner).filter((z) => z.flat === o.flat && (z.flat || z.plane === o.plane));
export function skyProblem(p, derived, sk) {
const d = derived.rooms[skyRoom(derived, sk)]; if (!d) return 'none';
const o = skyPose(d, sk);
const zs = zonesOf(d, o); const nb = neighbours(p, derived, d, sk.id);
const all = zs.map((z) => check(d, sk, o, z, nb));
return all.includes(null) ? null : all[0] || 'kink';
}
export const SKY_PROBLEMS = { none: 'Das Fenster liegt in keinem Raum.', room: 'Das Fenster ragt über die Außenwand oder in eine andere Decke.', kink: 'Das Fenster liegt über dem Knick zwischen Schräge und flacher Decke.', overlap: 'Das Fenster überlappt ein anderes.' };

export function fitSkylight(p, derived, sk, { room = null, flat = null, maxShift = Infinity } = {}) {
const d = derived.rooms[room || skyRoom(derived, sk)]; if (!d) return null;
const nb = neighbours(p, derived, d, sk.id);
let best = null;
const { inner } = d.sky;
const zones = d.ceilingAt.zones(inner).filter((z) => flat === null || z.flat === flat).map((z) => {
const rot = z.flat ? sk.rot ?? alignRot(d) : sk.rot;
return { z, rot, o: poseIn(d, { ...sk, rot }, z.plane) };
});
const take = (hit, { z, rot }, s) => { best = { x: hit.x, y: hit.y, flat: z.flat, rot, room: skyRoom(derived, hit) || d.room.id, shift: s }; };
const wish = { x: r1(sk.x), y: r1(sk.y) }; const off = Math.hypot(wish.x - sk.x, wish.y - sk.y);
const free = off <= maxShift && zones.find((q) => check(d, wish, q.o, q.z, nb) === null); if (free) { take(wish, free, off); return best; }
const solve = (q, near) => {   // near: nur Stellen in diesem Umkreis
const { z, o } = q;
const lines = [];   // Grenzlinien für die Mitte: m · C = c
const add = (m, P, h) => { const c = m.x * P.x + m.y * P.y; lines.push({ m, c: c + h }, { m, c: c - h }); };
const edge = (A, B) => { const l = Math.hypot(B.x - A.x, B.y - A.y); if (l > 1e-6) { const m = { x: -(B.y - A.y) / l, y: (B.x - A.x) / l }; add(m, A, support(o, m)); } };
const corner = (A) => { add(o.t, A, o.hw); add(o.n, A, o.hd); };
const N = inner.length; const reachBox = near + o.hw + o.hd;
for (let i = 0; i < N; i++) {
const A = inner[i]; const B = inner[(i + 1) % N]; const v = inner[(i + N - 1) % N];
edge(A, B);
if ((A.x - v.x) * (B.y - A.y) - (A.y - v.y) * (B.x - A.x) < 0) corner(A);   // einspringende Ecke
}
for (const { pts } of d.sky.blocks) {
if (Math.min(...pts.map((c) => c.x)) > sk.x + reachBox || Math.max(...pts.map((c) => c.x)) < sk.x - reachBox || Math.min(...pts.map((c) => c.y)) > sk.y + reachBox || Math.max(...pts.map((c) => c.y)) < sk.y - reachBox) continue;
pts.forEach((A, i) => { edge(A, pts[(i + 1) % pts.length]); corner(A); });
}
for (const { m, P } of z.limits) add(m, P, support(o, m));
for (const n of nb) for (const m of [o.t, o.n, n.o.t, n.o.n]) add(m, n, support(o, m) + support(n.o, m));
const cands = [];
const put = (x, y) => { const s = Math.hypot(x - sk.x, y - sk.y); if (s <= near && (!best || s < best.shift)) cands.push({ x: r1(x), y: r1(y), s }); };
lines.forEach((a, i) => {
const k = a.c - (a.m.x * sk.x + a.m.y * sk.y); put(sk.x + a.m.x * k, sk.y + a.m.y * k);
for (let j = i + 1; j < lines.length; j++) {
const b = lines[j]; const den = a.m.x * b.m.y - a.m.y * b.m.x; if (Math.abs(den) < 1e-6) continue;
put((a.c * b.m.y - b.c * a.m.y) / den, (a.m.x * b.c - b.m.x * a.c) / den);
}
});
cands.sort((a, b) => a.s - b.s);
const hit = cands.find((c) => check(d, c, o, z, nb) === null);
if (hit) take(hit, q, hit.s);
};
for (const near of [150, Infinity]) { for (const q of zones) solve(q, Math.min(near, maxShift)); if (best || near >= maxShift) break; }
return best;
}
export const reach = (sk) => 2 * Math.hypot(sk.w, sk.l) * 0.5 + 20;
export function putSkylight(sk, at) { sk.x = at.x; sk.y = at.y; if (at.flat && (at.rot || sk.rot !== undefined)) sk.rot = at.rot || 0; return sk; }

export function skyGaps(p, derived, sk, room = null) {
const d = derived.rooms[room || skyRoom(derived, sk)]; if (!d) return [];
const o = skyPose(d, sk); const polys = [d.sky.inner, ...neighbours(p, derived, d, sk.id).map((q) => skyCorners(q, q.o)), ...d.sky.blocks.map((b) => b.pts)];
const walls = d.sky.walls.map((w) => w.pts);
const out = [];
for (const [ax, h, along] of [[o.n, -o.hd, true], [o.t, o.hw, false], [o.n, o.hd, true], [o.t, -o.hw, false]]) {
const k = Math.sign(h); const dir = { x: ax.x * k, y: ax.y * k }; const a = { x: sk.x + ax.x * h, y: sk.y + ax.y * h };
let len = null;
const ray = (q, back) => { const from = { x: a.x - dir.x * back, y: a.y - dir.y * back }; const t = rayPoly(from, dir, q); if (t !== null && (len === null || t - back < len)) len = t - back; };
for (const q of polys) ray(q, 0.2);
for (const q of walls) if (!pointInPoly({ x: a.x - dir.x * OVER, y: a.y - dir.y * OVER }, q)) ray(q, OVER);
if (len === null) continue;
const off = len; len = Math.max(0, len);
out.push({ kind: 'sky', id: sk.id, a, b: { x: a.x + dir.x * len, y: a.y + dir.y * len }, len, off, dir, along, level: along && !o.flat });   // level: führt an der Schräge entlang, Maß ist trotzdem waagrecht
}
return out;
}
const ON_AXIS = 5;   // cm: so nah neben der Achse einer Innenwand rastet die Fenstermitte darauf ein
const OVER = 4;      // cm: so weit in oder vor einer Wand rastet die Fensterkante bündig ein
function toAxis(d, sk, o, dir) {
let best = null;
for (const { P, u, len } of d.sky.axes) {
const c = -u.y * dir.x + u.x * dir.y; if (Math.abs(c) < 0.999) continue;
const s = (sk.x - P.x) * u.x + (sk.y - P.y) * u.y; const h = support(o, u); if (s + h <= 0 || s - h >= len) continue;
const v = ((P.x - sk.x) * -u.y + (P.y - sk.y) * u.x) / c;
if (Math.abs(v) <= ON_AXIS && (best === null || Math.abs(v) < Math.abs(best))) best = v;
}
return best;
}
export function snapSky(p, derived, sk, room = null) {
const gs = skyGaps(p, derived, sk, room); let { x, y } = sk;
const d = derived.rooms[room || skyRoom(derived, sk)]; const o = d && skyPose(d, sk);
for (const along of [true, false]) {
const [a, b] = gs.filter((g) => g.along === along);
const mid = a && b ? (b.len - a.len) / 2 : null;       // Verschiebung in Richtung b bis zur Mitte
const axis = o ? (along ? o.n : o.t) : null; const over = axis ? toAxis(d, sk, o, axis) : null;
if (over !== null && !(mid !== null && Math.abs(mid) <= 4 && Math.abs(mid) < Math.abs(over))) { x += axis.x * over; y += axis.y * over; continue; }
if (mid === null) continue;
const g = a.len <= b.len ? a : b; const five = g.len - Math.round(g.len / 5) * 5; const v = Math.abs(g.off) <= OVER ? g.off : Math.abs(five) <= 1.5 ? five : 0;
const [dir, s] = Math.abs(mid) <= 4 ? [b.dir, mid] : [g.dir, v];
x += dir.x * s; y += dir.y * s;
}
return { ...sk, x, y };
}
export function skyEdges(d, sk) {
const o = skyPose(d, sk); const z = floorZ(d.room);
const h = (k) => d.ceilingAt.fn(sk.x + o.n.x * o.hd * k, sk.y + o.n.y * o.hd * k) - z;
return { flat: o.flat, low: h(-1), high: h(1), eave: o.flat ? null : (along(o.plane, sk) - o.hd) / o.cos };
}
export function skyAtEdge(d, sk, edge, h, derived = null) {
const o = skyPose(d, sk); if (o.flat) return null;
const e = skyEdges(d, sk); const at = (v) => ({ x: sk.x + (o.n.x * v) / o.plane.tan, y: sk.y + (o.n.y * v) / o.plane.tan });
const P = at(h - e[edge]); const next = derived && derived.rooms[skyRoom(derived, P)];
if (!next || next === d || !d.sky.ids.includes(next.room.id)) return P;
const Q = at(h - e[edge] + floorZ(next.room) - floorZ(d.room));
return skyRoom(derived, Q) === next.room.id ? Q : P;
}
export function dragSkyCorner(p, derived, from, sx, sy, P, step = 5) {
const d = derived.rooms[skyRoom(derived, from)]; if (!d) return null;
const o = skyPose(d, from); const nb = neighbours(p, derived, d, from.id); const zs = zonesOf(d, o);
const F = { x: from.x - o.t.x * o.hw * sx - o.n.x * o.hd * sy, y: from.y - o.t.y * o.hw * sx - o.n.y * o.hd * sy };
const make = (w, l) => ({ x: F.x + (o.t.x * w * sx + o.n.x * l * o.cos * sy) / 2, y: F.y + (o.t.y * w * sx + o.n.y * l * o.cos * sy) / 2, w, l });
const free = (w, l) => { const q = make(w, l); const oq = { ...o, hw: w / 2, hd: (l * o.cos) / 2 }; return zs.some((z) => check(d, q, oq, z, nb) === null); };
const snap = (v, was) => (Math.abs(v - was) <= Math.max(1, step / 2) ? was : Math.min(SKY_MAX, Math.max(SKY_MIN, Math.round(v / step) * step)));   // die andere Seite bleibt, solange man nicht deutlich in ihre Richtung zieht
let w = snap(((P.x - F.x) * o.t.x + (P.y - F.y) * o.t.y) * sx, from.w); let l = snap((((P.x - F.x) * o.n.x + (P.y - F.y) * o.n.y) * sy) / o.cos, from.l);
if (free(Math.min(w, from.w), Math.min(l, from.l))) {   // lag es schon vorher falsch, wird nicht begrenzt
while (w > from.w && !free(w, Math.min(l, from.l))) w = Math.max(from.w, Math.ceil(w) - 1);
while (l > from.l && !free(w, l)) l = Math.max(from.l, Math.ceil(l) - 1);
}
const q = make(w, l); return { x: r1(q.x), y: r1(q.y), w, l };
}
export function besideSky(p, derived, sk, gap = 20) {
const d = derived.rooms[skyRoom(derived, sk)]; if (!d) return null;
const o = skyPose(d, sk);
for (const [ax, h, k] of [[o.t, o.hw, 1], [o.t, o.hw, -1], [o.n, o.hd, 1], [o.n, o.hd, -1]]) {
const c = { ...sk, id: null, x: r1(sk.x + ax.x * (2 * h + gap) * k), y: r1(sk.y + ax.y * (2 * h + gap) * k) };
if (d.sky.ids.includes(skyRoom(derived, c)) && flatAt(d, c) === o.flat && !skyProblem(p, derived, c)) return { x: c.x, y: c.y };
}
return null;
}

const inset = (o) => ({ ...o, hw: Math.max(0.5, o.hw - 1), hd: Math.max(0.5, o.hd - 1) });   // bündig zählt nicht
export function skyWalls(p, derived, sk) {
const d = derived.rooms[skyRoom(derived, sk)]; if (!d) return [];
const o = inset(skyPose(d, sk));
return Object.values(p.walls).filter((w) => !w.hidden && wallRects(p, derived, w).some((r) => hits(sk, o, r)));
}
export const skyOverWall = (p, derived, sk) => skyWalls(p, derived, sk).length > 0;
export function skyOverPurlin(derived, sk) {
const d = derived.rooms[skyRoom(derived, sk)]; const R = derived.roof; if (!d?.follows || !R) return false;
const o = inset(skyPose(d, sk)); const w = R.roof.purlins.width / 2;
return derived.purlins.some((q) => q.segs.some(([s0, s1]) => {
const near = purlinPoint(R, q.c, Math.min(s1, Math.max(s0, sk.x * R.u.x + sk.y * R.u.y)));
return d.ceilingAt.fn(near.x, near.y) > q.z - R.roof.purlins.height + 1 && hits(sk, o, { pts: [[s0, -w], [s1, -w], [s1, w], [s0, w]].map(([s, v]) => purlinPoint(R, q.c, s, v)) });
}));
}
export function skyHints(p, derived, sk) {
const d = derived.rooms[skyRoom(derived, sk)]; if (!d) return [];
return [skyOverWall(p, derived, sk) && `Liegt über einer Wand bis ${flatAt(d, sk) ? 'zur Decke' : 'zum Dach'}.`, skyOverPurlin(derived, sk) && 'Liegt über einer Pfette.'].filter(Boolean);
}

export function skyGroups(p, derived, roomId = null) {
const m = new Map();
for (const sk of Object.values(p.skylights || {})) {
const rid = skyRoom(derived, sk); if (roomId && rid !== roomId) continue;
const flat = rid ? flatAt(derived.rooms[rid], sk) : false; const key = `${flat}|${skySize(sk)}`;
if (!m.has(key)) m.set(key, { w: sk.w, l: sk.l, flat, count: 0, label: `${skySize(sk)} cm${flat ? ' (flach)' : ''}` });
m.get(key).count++;
}
return [...m.values()];
}
export const skyGroupText = (gs) => gs.map((g) => `${g.count}× ${g.label}`).join(', ');
