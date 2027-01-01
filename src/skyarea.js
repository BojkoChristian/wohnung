import { polyArea, polyOverlap } from './geom2d.js';
import { detectFaces, insetPolygon, wallZ } from './rooms.js';
import { wallLen } from './model.js';
import { halfOf, linked } from './dividers.js';

const CLEAR = 2;     // cm: so viel Luft muss eine Wand zur Decke lassen, damit sie nicht „bis zum Dach“ reicht
const SAME = 0.5;    // cm: so weit dürfen sich zwei Decken unterscheiden und gelten noch als dieselbe
const at = (A, B, len, t) => ({ x: A.x + ((B.x - A.x) * t) / len, y: A.y + ((B.y - A.y) * t) / len });
const merge = (list) => { const out = []; for (const [a, b] of list.sort((x, y) => x[0] - y[0])) { const last = out.at(-1); if (last && a <= last[1] + 0.5) last[1] = Math.max(last[1], b); else out.push([a, b]); } return out; };

export function wallReach(p, derived, w) {
if (w.hidden) return [];
const len = wallLen(p, w) || 1; const { L, R } = derived.wallSides[w.id] || {};
const ids = [...new Set([L, R, derived.freeWalls?.[w.id]])].filter((id) => derived.rooms[id]);
if (!(w.height > 0) || !ids.length) return [[0, len]];
const A = p.nodes[w.a]; const B = p.nodes[w.b]; const top = wallZ(derived, w).open + w.height + CLEAR; const hit = [];
for (const off of [-w.thick / 2, w.thick / 2]) {   // beide Wandflächen: unter der Schräge ist die Decke dort verschieden hoch
const n = { x: (-(B.y - A.y) / len) * off, y: ((B.x - A.x) / len) * off };
const P = { x: A.x + n.x, y: A.y + n.y }; const Q = { x: B.x + n.x, y: B.y + n.y };
for (const rid of ids) {
const c = derived.rooms[rid].ceilingAt; const ts = [0, ...c.breaks(P, Q), len]; const f = (t) => { const q = at(P, Q, len, t); return c.fn(q.x, q.y) - top; };
for (let i = 0; i < ts.length - 1; i++) {
const [a, b] = [ts[i], ts[i + 1]]; const fa = f(a); const fb = f(b); if (fa > 0 && fb > 0) continue;
const x = a + ((b - a) * fa) / (fa - fb); hit.push([fa > 0 ? x : a, fb > 0 ? x : b]);
}
}
}
return merge(hit);
}
function strip(p, w, [t0, t1]) {
const A = p.nodes[w.a]; const len = wallLen(p, w) || 1; const th = halfOf(w);
const u = { x: (p.nodes[w.b].x - A.x) / len, y: (p.nodes[w.b].y - A.y) / len };
const s0 = t0 < 0.5 ? -th : t0; const s1 = t1 > len - 0.5 ? len + th : t1;
return { pts: [[s0, -th], [s1, -th], [s1, th], [s0, th]].map(([t, o]) => ({ x: A.x + u.x * t - u.y * o, y: A.y + u.y * t + u.x * o })) };
}
export const wallRects = (p, derived, w) => wallReach(p, derived, w).map((s) => strip(p, w, s));

function triangles(poly) {
const rest = polyArea(poly) < 0 ? [...poly].reverse() : [...poly]; const out = [];
const turn = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
for (let guard = 0; rest.length > 3 && guard < 500; guard++) {
const n = rest.length;
const i = rest.findIndex((b, k) => { const a = rest[(k + n - 1) % n]; const c = rest[(k + 1) % n]; return turn(a, b, c) > 1e-6 && !rest.some((q) => q !== a && q !== b && q !== c && turn(a, b, q) > -1e-6 && turn(b, c, q) > -1e-6 && turn(c, a, q) > -1e-6); });
if (i < 0) { const k = rest.findIndex((b, j) => Math.abs(turn(rest[(j + n - 1) % n], b, rest[(j + 1) % n])) <= 1e-6); rest.splice(Math.max(0, k), 1); continue; }   // Punkt auf gerader Kante
out.push([rest[(i + n - 1) % n], rest[i], rest[(i + 1) % n]]); rest.splice(i, 1);
}
if (rest.length === 3) out.push(rest);
return out;
}
function otherCeiling(d, e) {
const a = d.ceilingAt; const b = e.ceilingAt; if (a.same(b)) return [];
const cells = triangles(e.center).flatMap((t) => b.split(t)).flatMap((c) => a.split(c));
const off = cells.filter((c) => c.some((q) => Math.abs(a.fn(q.x, q.y) - b.fn(q.x, q.y)) > SAME));
return off.length === cells.length ? [{ pts: e.center }] : off.map((pts) => ({ pts }));
}
function otherAlong(p, derived, d, w) {
const A = p.nodes[w.a]; const B = p.nodes[w.b]; const len = wallLen(p, w) || 1; const out = [];
for (const rid of Object.values(derived.wallSides[w.id] || {})) {
const c = derived.rooms[rid].ceilingAt; if (c.same(d.ceilingAt)) continue;
const ts = [...new Set([0, len, ...c.breaks(A, B), ...d.ceilingAt.breaks(A, B)])].sort((x, y) => x - y);
for (let i = 0; i < ts.length - 1; i++) if ([0.01, 0.5, 0.99].some((k) => { const q = at(A, B, len, ts[i] + (ts[i + 1] - ts[i]) * k); return Math.abs(c.fn(q.x, q.y) - d.ceilingAt.fn(q.x, q.y)) > SAME; })) out.push([ts[i], ts[i + 1]]);
}
return merge(out);
}

export function skyAreas(p, derived) {
const comp = linked(p, derived, () => true, () => true);
const inside = new Set(Object.keys(p.walls).filter((id) => derived.wallSides[id]?.L && derived.wallSides[id]?.R));   // Wände zwischen zwei Räumen
let faces = null; const reach = new Map(); const reachOf = (w) => reach.get(w.id) || reach.set(w.id, wallReach(p, derived, w)).get(w.id);
const build = (d) => {
const all = comp.get(d.room.id); const out = { ids: [d.room.id], inner: d.inner, blocks: [], walls: [], axes: [] }; if (all.length < 2) return out;
const other = new Map(all.filter((id) => id !== d.room.id).map((id) => [id, otherCeiling(d, derived.rooms[id])]));
out.ids.push(...[...other].filter(([id, cells]) => !(cells.length === 1 && cells[0].pts === derived.rooms[id].center)).map(([id]) => id));
faces = faces || detectFaces(p, inside);
const f = faces.filter((q) => polyOverlap(d.center, q.center) > d.areaCenter * 5e3).sort((a, b) => a.area - b.area)[0]; if (!f) return out;
const pts = insetPolygon(p, f.loop, faces.around, true).pts; if (!(polyArea(pts) > 0)) return out;
out.inner = pts;
for (const cells of other.values()) out.blocks.push(...cells);
const outline = new Set(f.loop.map((h) => h.wid));
for (const wid of new Set(all.flatMap((id) => derived.rooms[id].loop.map((h) => h.wid)))) {
if (outline.has(wid)) continue;
const w = p.walls[wid]; const len = wallLen(p, w) || 1;
if (!inside.has(wid)) { out.blocks.push(strip(p, w, [0, len])); continue; }   // Schacht o. Ä.: nur auf einer Seite ein Raum
out.blocks.push(...otherAlong(p, derived, d, w).map((s) => strip(p, w, s)));
out.walls.push(...reachOf(w).map((s) => strip(p, w, s)));
const A = p.nodes[w.a]; out.axes.push({ P: A, u: { x: (p.nodes[w.b].x - A.x) / len, y: (p.nodes[w.b].y - A.y) / len }, len });
}
return out;
};
for (const d of Object.values(derived.rooms)) {
let made = null; const get = () => (made ||= build(d));
d.sky = { comp: comp.get(d.room.id), get ids() { return get().ids; }, get inner() { return get().inner; }, get blocks() { return get().blocks; }, get walls() { return get().walls; }, get axes() { return get().axes; } };
}
}
