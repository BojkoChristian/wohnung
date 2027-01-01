import { dist, dot, lineIntersect, cross, projectOnSegment, pointInPoly } from './geom2d.js';
import { addWall, wallLen } from './model.js';

export const halfOf = (w) => (w.hidden ? 0 : (w.thick || 0) / 2);

export function dividerCorner(p, prev, cur, ring) {
const N = p.nodes[cur.a]; const n = ring.length; const w = (h) => p.walls[h.wid];
const dir = (h) => { const B = p.nodes[h.b]; const l = dist(N, B) || 1; return { x: (B.x - N.x) / l, y: (B.y - N.y) / l }; };
const i = ring.findIndex((h) => h.wid === prev.wid && h.b === prev.a);
let g1 = null; let g2 = null;   // nächste feste Wand auf beiden Seiten der Lücke
for (let k = 0; k < n && !g1; k++) { const h = ring[(i + k) % n]; if (!w(h).hidden) g1 = h; }
for (let k = 1; k <= n && !g2; k++) { const h = ring[(i - k + n * 2) % n]; if (!w(h).hidden) g2 = h; }
if (!g1 || !g2) return [{ x: N.x, y: N.y }];
const u1 = dir(g1); const u2 = dir(g2); const t1 = halfOf(w(g1)); const t2 = halfOf(w(g2));
const P1 = { x: N.x + u1.y * t1, y: N.y - u1.x * t1 }; const P2 = { x: N.x - u2.y * t2, y: N.y + u2.x * t2 };
let mid;
if (g1 === g2) mid = [{ x: P1.x - u1.x * t1, y: P1.y - u1.y * t1 }, { x: P2.x - u2.x * t2, y: P2.y - u2.y * t2 }];   // freies Wandende: Stirnseite (wie in 3D um die halbe Dicke verlängert)
else if (Math.abs(cross(u1, u2)) < 0.01) mid = dist(P1, P2) < 0.05 ? [P2] : [P1, P2];
else mid = [lineIntersect(P1, u1, P2, u2)];
const FAR = 1e5; const end = (P, u) => ({ x: P.x + u.x * FAR, y: P.y + u.y * FAR });
const path = [end(mid[0], u1), ...mid, end(mid.at(-1), u2)];
const exit = (h) => {
const u = dir(h); const max = dist(N, p.nodes[h.b]) * 0.49; let best = null;
for (let k = 0; k < path.length - 1; k++) {
const A = path[k]; const e = { x: path[k + 1].x - A.x, y: path[k + 1].y - A.y }; const den = cross(u, e); if (Math.abs(den) < 1e-9) continue;
const q = { x: A.x - N.x, y: A.y - N.y }; const t = cross(q, e) / den; const s = cross(q, u) / den;
if (t > -1e-6 && s > -1e-9 && s < 1 + 1e-9 && (!best || t < best.t - 1e-6)) best = { t, k };
}
const t = best ? Math.min(Math.max(0, best.t), max) : 0;
return { k: best ? best.k : 0, P: { x: N.x + u.x * t, y: N.y + u.y * t } };
};
const from = w(prev).hidden ? exit(ring[i]) : null; const to = w(cur).hidden ? exit(cur) : null;
const out = [...(from ? [from.P] : []), ...mid.slice(from ? from.k : 0, to ? to.k : mid.length), ...(to ? [to.P] : [])];
return out.filter((q, k) => k === 0 || dist(q, out[k - 1]) > 1e-6);
}

export function rootOf(rooms, id) {
const seen = new Set();
while (rooms[id]?.part && !seen.has(id)) { seen.add(id); id = rooms[id].part; }
return id;
}
export function linked(p, derived, link, through = (w) => w.hidden) {
const group = new Map(Object.keys(derived.rooms).map((id) => [id, [id]]));
for (const w of Object.values(p.walls)) {
if (!through(w)) continue;
const { L, R } = derived.wallSides[w.id] || {}; if (!L || !R || L === R) continue;
const a = group.get(L); const b = group.get(R); if (a === b || !link(w, L, R)) continue;
a.push(...b); for (const id of b) group.set(id, a);
}
return group;
}
export function roomParts(p, derived) {
if (derived.parts) return derived.parts;
const g = linked(p, derived, (w, a, b) => rootOf(p.rooms, a) === rootOf(p.rooms, b));
const order = Object.keys(derived.rooms);
for (const ids of new Set(g.values())) ids.sort((a, b) => (rootOf(p.rooms, b) === b) - (rootOf(p.rooms, a) === a) || order.indexOf(a) - order.indexOf(b));
derived.parts = g;
return g;
}
export const partsOf = (p, derived, id) => (roomParts(p, derived).get(id) || [id]).map((q) => derived.rooms[q]).filter(Boolean);

const LOOK = ['mat', 'tile', 'tileTo', 'layout', 'turn'];
export function roomLook(p, derived, id) {
const sum = new Map(); const d = derived.rooms[id]; if (!d) return null;
for (const h of d.loop) {
const w = p.walls[h.wid]; const s = w?.sides?.[h.fwd ? 'L' : 'R']; if (!s || w.hidden) continue;
const look = Object.fromEntries(LOOK.filter((k) => s[k] !== undefined).map((k) => [k, s[k]])); const key = JSON.stringify(look);
const e = sum.get(key) || { look, len: 0 }; e.len += wallLen(p, w); sum.set(key, e);
}
return [...sum.values()].sort((a, b) => b.len - a.len)[0]?.look || null;
}
function onWall(p, P) {
if (Object.values(p.nodes).some((n) => dist(n, P) < 2.5)) return P;
const hit = Object.values(p.walls).map((w) => projectOnSegment(P, p.nodes[w.a], p.nodes[w.b])).filter((q) => q.d < 2.5).sort((a, b) => a.d - b.d)[0];
return hit ? hit.Q : P;
}
export function drawWall(p, derived, P, Q, props = {}) {
const old = new Set(Object.keys(p.walls)); const looks = new Map();
for (const d of Object.values(derived.rooms)) looks.set(d.room.id, roomLook(p, derived, d.room.id));
if (props.hidden) { P = onWall(p, P); Q = onWall(p, Q); }
const id = addWall(p, P, Q, props);
for (const w of Object.values(p.walls)) {
const A = p.nodes[w.a]; const B = p.nodes[w.b];
if (projectOnSegment(A, P, Q).d > 2.5 || projectOnSegment(B, P, Q).d > 2.5) continue;
if (!props.hidden && w.hidden) { delete w.hidden; if (props.thick) w.thick = props.thick; }
if (old.has(w.id)) continue;
const M = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
const look = looks.get(Object.values(derived.rooms).find((d) => pointInPoly(M, d.center))?.room.id);
if (look && !props.sides) w.sides = { L: { ...w.sides.L, ...look }, R: { ...w.sides.R, ...look } };
}
return id;
}
export function hitsOpening(p, P, Q) {
const q = JSON.parse(JSON.stringify(p)); addWall(q, P, Q, { hidden: true });
return Object.keys(p.openings).some((id) => !q.openings[id]);
}

export function dividerLine(ctx, A, B) {
ctx.save(); ctx.strokeStyle = '#8f96a3'; ctx.lineWidth = 3; ctx.lineCap = 'butt'; ctx.setLineDash([18, 14]);
ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke(); ctx.restore();
}

export function straightOn(p, w, nid) {
let next = null; let divided = false;
for (const o of Object.values(p.walls)) {
if (o === w || (o.a !== nid && o.b !== nid)) continue;
if (o.hidden) divided = true; else if (next) return null; else next = o;
}
if (!divided || !next || next.thick !== w.thick) return null;
const N = p.nodes[nid]; const v = (q) => { const F = p.nodes[q.a === nid ? q.b : q.a]; const l = dist(N, F) || 1; return { x: (F.x - N.x) / l, y: (F.y - N.y) / l }; };
return dot(v(w), v(next)) < -0.9999 ? next : null;
}
function stepOn(p, w, nid) {
const am = Object.values(p.walls).filter((o) => o.a === nid || o.b === nid); const next = am.find((o) => o !== w);
if (am.length !== 2 || next.hidden || next.thick !== w.thick || (next.height || 0) === (w.height || 0)) return null;
const N = p.nodes[nid]; const v = (q) => { const F = p.nodes[q.a === nid ? q.b : q.a]; const l = dist(N, F) || 1; return { x: (F.x - N.x) / l, y: (F.y - N.y) / l }; };
return dot(v(w), v(next)) < -0.9999 ? next : null;
}
export function wallRun(p, w) {
const on = (q, nid) => straightOn(p, q, nid) || stepOn(p, q, nid);
let first = w;
for (let i = 0; i < 50; i++) { const q = on(first, first.a); if (!q || q.b !== first.a || q === w) break; first = q; }
const out = [{ w: first, at: 0 }];
for (let i = 0; i < 50; i++) { const e = out.at(-1); const q = on(e.w, e.w.b); if (!q || q.a !== e.w.b || out.some((o) => o.w === q)) break; out.push({ w: q, at: e.at + wallLen(p, e.w) }); }
return out;
}
export function wallPattern(p, w, breaks, ends) {
const run = wallRun(p, w); const me = run.find((e) => e.w === w); if (run.length < 2) return { u0: 0, end: (t) => t };
const last = run.at(-1); const total = last.at + wallLen(p, last.w); const seams = run.slice(1).map((e) => e.at);
const B = [0, total, ...run.flatMap((e) => breaks(e.w).map((t) => e.at + t))].filter((t) => !seams.some((s) => Math.abs(s - t) < 0.01)).sort((a, b) => a - b);
const pos = (b, off) => (b <= 0.001 ? ends(run[0].w).lo(off) : b >= total - 0.001 ? last.at + ends(last.w).hi(off) : b);
const end = (t, off) => {
const T = me.at + t; if (!seams.some((s) => Math.abs(s - T) < 0.01)) return T;
const b0 = B.filter((b) => b < T).at(-1); const b1 = B.find((b) => b > T); const x0 = pos(b0, off); const x1 = pos(b1, off);
return b0 + ((T - x0) / (x1 - x0 || 1)) * (b1 - b0);
};
return { u0: me.at, end };
}
export function wholeLen(p, w) {
let s = wallLen(p, w);
for (const end of ['a', 'b']) { let at = w; let nid = w[end]; for (let i = 0; i < 50; i++) { const q = straightOn(p, at, nid); if (!q || q === w) break; s += wallLen(p, q); nid = q.a === nid ? q.b : q.a; at = q; } }
return s;
}
export function dividerSpan(p, derived, w) {
const len = wallLen(p, w); const A = p.nodes[w.a]; const u = { x: (p.nodes[w.b].x - A.x) / (len || 1), y: (p.nodes[w.b].y - A.y) / (len || 1) };
let t0 = 0; let t1 = len;
for (const rid of Object.values(derived.wallSides[w.id] || {})) {
const d = derived.rooms[rid]; const i = d.loop.findIndex((h) => h.wid === w.id); if (i < 0) continue;
const t = d.faces[i].map((q) => (q.x - A.x) * u.x + (q.y - A.y) * u.y); t0 = Math.max(0, Math.min(...t)); t1 = Math.min(len, Math.max(...t));
}
return [t0, t1];
}
export function stepSpan(p, derived, w) {
const [t0, t1] = w.hidden ? dividerSpan(p, derived, w) : [0, wallLen(p, w)]; if (!derived.roof) return [t0, t1];
const low = (nid) => Object.values(p.walls).some((q) => !q.hidden && q.height > 0 && (q.a === nid || q.b === nid));
return [low(w.a) ? 0 : t0, low(w.b) ? wallLen(p, w) : t1];
}
export function ceilingSteps(p, derived, w, span = dividerSpan(p, derived, w)) {
const { L, R } = derived.wallSides[w.id] || {}; if (!L || !R || L === R) return [];
const cL = derived.rooms[L].ceilingAt; const cR = derived.rooms[R].ceilingAt; if (cL.same(cR)) return [];
const A = p.nodes[w.a]; const B = p.nodes[w.b]; const len = wallLen(p, w) || 1; const [a, b] = span;
const h = (c, t) => c.fn(A.x + ((B.x - A.x) * t) / len, A.y + ((B.y - A.y) * t) / len); const diff = (t) => h(cL, t) - h(cR, t);
let ts = [a, b, ...cL.breaks(A, B), ...cR.breaks(A, B)].filter((t) => t >= a && t <= b).sort((x, y) => x - y);
for (let i = ts.length - 2; i >= 0; i--) { const f0 = diff(ts[i]); const f1 = diff(ts[i + 1]); if (f0 * f1 < 0) ts.push(ts[i] + ((ts[i + 1] - ts[i]) * f0) / (f0 - f1)); }
ts = ts.sort((x, y) => x - y); const out = [];
for (let i = 0; i < ts.length - 1; i++) {
const [t0, t1] = [ts[i], ts[i + 1]]; if (t1 - t0 < 0.01) continue;
const m = diff((t0 + t1) / 2); if (Math.abs(m) < 0.05) continue;
const [lo, hi, side] = m > 0 ? [cR, cL, 'L'] : [cL, cR, 'R'];
out.push({ t0, t1, lo: [h(lo, t0), h(lo, t1)], hi: [h(hi, t0), h(hi, t1)], side });
}
return out;
}

export function joinSlope(p, derived, id) {
const d = derived.rooms[id]; const s = d?.room.slope; if (!s?.on || d.follows || d.ceilingAt.planes.length !== 1) return null;
const q = d.ceilingAt.planes[0]; const z = q.base - s.lowHeight;
for (const h of [...d.loop].sort((a, b) => wallLen(p, p.walls[b.wid]) - wallLen(p, p.walls[a.wid]))) {
if (!p.walls[h.wid].hidden) continue;
const other = derived.wallSides[h.wid]?.[h.fwd ? 'R' : 'L']; if (!other || other === id) continue;
const A = p.nodes[h.a]; const B = p.nodes[h.b]; const len = dist(A, B) || 1; const o = derived.rooms[other].ceilingAt;
if (Math.abs(((B.x - A.x) * q.n.x + (B.y - A.y) * q.n.y) / len) > 0.01) continue;          // nur parallel zur niedrigen Wand
const D = (A.x + B.x - 2 * q.P.x) * q.n.x / 2 + (A.y + B.y - 2 * q.P.y) * q.n.y / 2; if (D < 10) continue;
const at = [0.02, 0.5, 0.98].map((t) => o.fn(A.x + (B.x - A.x) * t, A.y + (B.y - A.y) * t)); if (Math.max(...at) - Math.min(...at) > 1) continue;
const mine = d.ceilingAt.fn((A.x + B.x) / 2, (A.y + B.y) / 2); if (Math.abs(mine - at[1]) < 0.5) continue;
const angle = (Math.atan((at[1] - q.base) / D) * 180) / Math.PI; if (!(angle >= 1 && angle <= 80)) continue;
const height = at[1] - z;
return { angle: Math.round(angle * 1000) / 1000, height, room: other, ...(s.capOn && s.capHeight < height ? { capHeight: Math.ceil(height * 10) / 10 } : {}) };
}
return null;
}
