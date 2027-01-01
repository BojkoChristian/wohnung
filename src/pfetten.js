export const PURLIN_WOODS = [['fichte', 'Fichte hell'], ['eiche', 'Eiche'], ['nussbaum', 'Nussbaum'], ['nussbaum_hell', 'Nussbaum hell'], ['lack-weiss', 'Weiß']];
export const DEFAULT_PURLINS = Object.freeze({ on: false, count: 3, width: 20, height: 20, double: true, wood: 'fichte' });
export const HEADROOM = 200;   // cm: ist darunter so viel frei, stört eine Pfette weder Rundgang noch Möbel
export const JOINT = 0.6;      // cm: halbe Fuge zwischen den beiden Balken
const INSET = 0.3;             // cm: Stirnflächen etwas vor der Grenze, damit sie nicht mit der Deckenstufe dort flimmern

const PARALLEL = 1;            // cm: so viel dürfen die Wandenden quer zum First auseinander liegen

const size = (v, d, lo, hi) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.min(hi, Math.max(lo, n)) : d; };
export function normPurlins(q) {
const out = {
on: !!q?.on, count: Math.round(size(q?.count, 3, 1, 9)), width: size(q?.width, 20, 5, 60), height: size(q?.height, 20, 5, 60),
double: q?.double !== false, wood: PURLIN_WOODS.some(([k]) => k === q?.wood) ? q.wood : 'fichte',
};
const walls = Object.entries(q?.walls || {}).filter(([i, b]) => /^\d$/.test(i) && Number(i) < out.count && typeof b?.wall === 'string' && Number.isFinite(b.c));
if (walls.length) out.walls = Object.fromEntries(walls.map(([i, b]) => [i, { wall: b.wall, c: b.c }]));   // ohne Wandwahl fehlt das Feld: alte Projekte bleiben gleich
return out;
}

function wallLine(p, w, v) {
if (!w || w.hidden) return null;
const c = [w.a, w.b].map((n) => p.nodes[n].x * v.x + p.nodes[n].y * v.y);
return Math.abs(c[0] - c[1]) <= PARALLEL ? (c[0] + c[1]) / 2 : null;
}
const wallSpan = (p, w) => Math.hypot(p.nodes[w.b].x - p.nodes[w.a].x, p.nodes[w.b].y - p.nodes[w.a].y);
const planSign = (v) => ((Math.abs(v.y) >= Math.abs(v.x) ? v.y : v.x) < 0 ? -1 : 1);
export function followWalls(p, v) {
const out = {};
for (const [i, b] of Object.entries(p.roof?.purlins?.walls || {})) {
let w = p.walls[b.wall];
if (!w) {
w = Object.values(p.walls).filter((q) => Math.abs((wallLine(p, q, v) ?? Infinity) - b.c) <= PARALLEL).sort((x, y) => wallSpan(p, y) - wallSpan(p, x))[0];
if (w) b.wall = w.id;
}
const line = wallLine(p, w, v);
if (line !== null) b.c = Math.round(line * 100) / 100;
else if (w && !w.hidden) {   // eher quer als längs zum First (Firstrichtung geändert): die gemerkte Lage sagt nichts mehr
const A = p.nodes[w.a]; const B = p.nodes[w.b]; if (Math.abs((B.x - A.x) * v.x + (B.y - A.y) * v.y) > wallSpan(p, w) * Math.SQRT1_2) continue;
}
out[i] = { wall: b.wall, c: b.c };
}
return out;
}

export function purlinLayout({ v, lo, hi, planes, cap, cfg, bound = {} }) {
if (!cfg.on || !(hi - lo > 0)) return [];
return Array.from({ length: cfg.count }, (_, i) => {
const even = lo + ((hi - lo) * (i + 1)) / (cfg.count + 1); const fixed = planes.length === 2 && 2 * i + 1 === cfg.count;
const b = !fixed && bound[i] && bound[i].c > lo && bound[i].c < hi ? bound[i] : null; const c = b ? b.c : even;
const x = v.x * c; const y = v.y * c;
let z = cap; for (const q of planes) z = Math.min(z, q.base + Math.max(0, (x - q.P.x) * q.n.x + (y - q.P.y) * q.n.y) * q.tan);
return { c, z, i, even, fixed, ...(b ? { wall: b.wall } : {}) };
});
}

export function roomJoints({ v, lo, hi, purlins, two, rooms }) {
const out = {}; if (!two || !purlins.length) return out;
const ridge = (lo + hi) / 2;
const first = [purlins.filter((q) => q.c <= ridge + 1), purlins.filter((q) => q.c >= ridge - 1)].map((l) => l.sort((a, b) => a.z - b.z)[0]);
for (const d of rooms) {
const cs = d.inner.map((q) => q.x * v.x + q.y * v.y); const min = Math.min(...cs); const max = Math.max(...cs);
const pick = (test) => first.filter((q, side) => q && test(q, side));
let use = pick((q, side) => (side ? max > q.c + 1 : min < q.c - 1));
if (!use.length) use = pick((q, side) => (side ? max > ridge + 1 : min < ridge - 1));
if (use.length) out[d.room.id] = Math.min(...use.map((q) => q.z));
}
return out;
}

export const purlinCap = (R, room) => (R.joint === null ? null : (R.joints[room.id] ?? R.joint) - (room.purlinUnder ? R.roof.purlins.height : 0));

export const purlinOrder = (R) => { const k = planSign(R.v); return [...R.purlins].sort((a, b) => k * (a.c - b.c)); };
export function purlinWalls(p, derived, beam) {
const R = derived.roof; const edge = R.roof.purlins.width / 2; const lines = [];
for (const w of Object.values(p.walls)) {
const c = wallLine(p, w, R.v); const sides = derived.wallSides[w.id];
if (c === null || !sides || c <= R.lo + edge || c >= R.hi - edge) continue;
let line = lines.find((l) => Math.abs(l.c - c) <= PARALLEL); if (!line) lines.push(line = { c, walls: [], rooms: new Set() });
line.walls.push(w); for (const id of Object.values(sides)) line.rooms.add(p.rooms[id].name);
}
return lines.map((l) => {
const ids = l.walls.sort((x, y) => wallSpan(p, y) - wallSpan(p, x)).map((w) => w.id);
return { id: ids[0], ids, c: l.c, rooms: [...l.rooms], off: planSign(R.v) * (l.c - beam.even) };
}).sort((a, b) => Math.abs(a.off) - Math.abs(b.off));
}
export function setPurlinWall(p, i, wallId) {
const { walls: old, ...cfg } = normPurlins(p.roof.purlins); const walls = { ...old }; delete walls[i];
if (p.walls[wallId]) walls[i] = { wall: wallId, c: 0 };   // c setzt followWalls beim Neuberechnen
p.roof.purlins = Object.keys(walls).length ? { ...cfg, walls } : cfg;
}

export const purlinPoint = (R, c, s, d = 0) => ({ x: R.u.x * s + R.v.x * (c + d), y: R.u.y * s + R.v.y * (c + d) });

function crossings(poly, R, c) {
const hits = [];
poly.forEach((a, i) => {
const b = poly[(i + 1) % poly.length]; const da = a.x * R.v.x + a.y * R.v.y - c; const db = b.x * R.v.x + b.y * R.v.y - c;
if (da < 0 !== db < 0) { const sa = a.x * R.u.x + a.y * R.u.y; const sb = b.x * R.u.x + b.y * R.u.y; hits.push(sa + ((sb - sa) * da) / (da - db)); }
});
hits.sort((x, y) => x - y);
return Array.from({ length: hits.length >> 1 }, (_, i) => [hits[2 * i], hits[2 * i + 1]]);
}

function underRoof(R, c, z, s0, s1) {
const A = purlinPoint(R, c, s0); const B = purlinPoint(R, c, s1); const f = (s) => { const q = purlinPoint(R, c, s); return R.shape.fn(q.x, q.y) - (z - 0.5); };
const ts = [s0, ...R.shape.breaks(A, B).map((t) => s0 + t), s1]; let from = null; let to = null;
for (let i = 0; i < ts.length - 1; i++) {
const a = ts[i]; const b = ts[i + 1]; const fa = f(a); const fb = f(b); if (fa < 0 && fb < 0) continue;
const x = fa < 0 ? a + ((b - a) * fa) / (fa - fb) : a; const y = fb < 0 ? a + ((b - a) * fa) / (fa - fb) : b;
from = from === null ? x : Math.min(from, x); to = to === null ? y : Math.max(to, y);
}
return from === null ? null : [from, to];
}

export function purlinSegments(derived) {
const R = derived.roof; if (!R?.purlins.length) return [];
const rooms = Object.values(derived.rooms).filter((d) => d.follows);
return R.purlins.map(({ c, z, i, wall }) => {
const parts = [];
for (const d of rooms) for (const side of [0.013, -0.013]) for (const [a, b] of crossings(d.center, R, c + side)) {   // beide Seiten einen Hauch daneben: auch eine Wand genau auf der Pfettenlinie (First) zählt
const cut = underRoof(R, c, z, a, b); if (cut && cut[1] - cut[0] > 0.5 && !parts.some((q) => q.room === d.room.id && Math.abs(q.s0 - cut[0]) < 1 && Math.abs(q.s1 - cut[1]) < 1)) parts.push({ room: d.room.id, s0: cut[0], s1: cut[1] });
}
parts.sort((a, b) => a.s0 - b.s0);
const segs = [];
for (const q of parts) { const last = segs.at(-1); if (last && q.s0 - last[1] < 1) last[1] = Math.max(last[1], q.s1); else segs.push([q.s0, q.s1]); }
return { c, z, i, ...(wall ? { wall } : {}), segs: segs.map(([a, b]) => [a + INSET, b - INSET]).filter(([a, b]) => b - a > 5), parts };
});
}

export function purlinProfile(R, q, s) {
const cfg = R.roof.purlins; const w = cfg.width / 2; const h = cfg.height; const j = cfg.double ? JOINT : 0;
const lower = [[-w, q.z - h], [w, q.z - h], [w, q.z - j], [-w, q.z - j]];
if (!cfg.double) return { lower, upper: null };
const top = (d) => { const P = purlinPoint(R, q.c, s, d); return Math.max(q.z + j + 1, Math.min(q.z + h, R.shape.fn(P.x, P.y) + R.t - 0.5)); };
return { lower, upper: [[-w, q.z + j], [w, q.z + j], ...Array.from({ length: 9 }, (_, i) => w - (i * w) / 4).map((d) => [d, top(d)])] };
}

const low = new WeakMap();   // Projekt -> Balkenstücke mit weniger als HEADROOM darunter; wird bei jedem deriveAll neu gesetzt
export const lowPurlins = (p) => low.get(p) || [];
export function notePurlins(p, derived) {
const R = derived.roof; const list = [];
for (const q of derived.purlins) for (const part of q.parts) {
const d = derived.rooms[part.room]; const bottom = q.z - R.roof.purlins.height; const clear = bottom - (d.room.floor?.z || 0); const w = R.roof.purlins.width / 2;
if (clear >= HEADROOM) continue;
const mid = purlinPoint(R, q.c, (part.s0 + part.s1) / 2);
if (d.ceilingAt.fn(mid.x, mid.y) <= bottom + 1) continue;   // liegt über der Decke
list.push({ room: part.room, clear, poly: [[part.s0, -w], [part.s1, -w], [part.s1, w], [part.s0, w]].map(([s, o]) => purlinPoint(R, q.c, s, o)) });
}
if (list.length) low.set(p, list); else low.delete(p);
}
