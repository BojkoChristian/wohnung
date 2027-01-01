import { pointInPoly, projectOnSegment, lineIntersect } from './geom2d.js';
import { halfOf } from './dividers.js';
import { clipBy } from './roof.js';
import { wallTopFace } from './rooms.js';

export const GAP = { w: 6, lm: 600, kelvin: 2700 };   // Breite, Lumen je Meter, Lichtfarbe (warmweiß)
export const GAP_W = [1, 30];
export const PLATE = 5;        // cm: Dicke der Deckenplatte
const OVER = 15;               // cm: Hohlraum über der Decke ohne gemeinsames Dach
const BACK = 12;               // cm: so weit hinter die Plattenkante reicht der gezeichnete Hohlraum
const PIECE = 160;             // cm: längere Strecken werden für das Licht geteilt
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const dot = (a, b) => a.x * b.x + a.y * b.y;
const move = (P, u, t) => ({ x: P.x + u.x * t, y: P.y + u.y * t });

export function normGap(g) {
if (!g || !Array.isArray(g.walls) || !g.walls.length) return null;
const num = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);
return { walls: g.walls, w: clamp(num(g.w, GAP.w), ...GAP_W), light: !!g.light, lm: num(g.lm, GAP.lm), kelvin: num(g.kelvin, GAP.kelvin) };
}

export function gapRuns(p, d) {
const N = d.loop.length; const wall = (i) => p.walls[d.loop[i].wid]; const ok = (i) => !wall(i).hidden && !(wall(i).height > 0);
const same = (i, j) => ok(i) && ok(j) && dot(d.lines[i].d, d.lines[j].d) > 0.999 && Math.abs(dot({ x: d.faces[j][0].x - d.faces[i][0].x, y: d.faces[j][0].y - d.faces[i][0].y }, d.lines[i].n)) < 1;
let start = 0; while (start < N - 1 && same((start + N - 1) % N, start)) start++;
const runs = [];
for (let k = 0; k < N; k++) {
const i = (start + k) % N; if (!ok(i)) continue;
const last = runs.at(-1); if (last && (last.edges.at(-1) + 1) % N === i && same(last.edges.at(-1), i)) last.edges.push(i); else runs.push({ edges: [i] });
}
return runs.map(({ edges }) => {
const first = edges[0]; const lastI = edges.at(-1); const { d: u, n } = d.lines[first]; const A = d.faces[first][0]; const B = d.faces[lastI][1];
const before = (first + N - 1) % N; const after = (lastI + 1) % N;
const e0 = -dot(d.lines[before].d, n) > 0.1 ? halfOf(wall(before)) : 0; const e1 = dot(d.lines[after].d, n) > 0.1 ? halfOf(wall(after)) : 0;
return { walls: edges.map((i) => d.loop[i].wid), edges, A, B, u, n, len: dot({ x: B.x - A.x, y: B.y - A.y }, u), thick: Math.max(...edges.map((i) => wall(i).thick)), e0, e1 };
}).filter((r) => r.len > 1);
}

export function gapOf(p, d) {
const g = normGap(d.room.gap); if (!g || (d.follows && d.room.open)) return null;
const hits = (r) => r.walls.filter((w) => g.walls.includes(w)).length;
const run = gapRuns(p, d).filter(hits).sort((a, b) => hits(b) - hits(a) || b.len - a.len)[0];
return run ? { ...run, s: g.w, light: g.light, lm: g.lm, kelvin: g.kelvin } : null;
}

export function gapHole(g) {
const back = g.thick / 2 + 1; const t0 = -(g.e0 + 0.2); const t1 = g.len + g.e1 + 0.2;
const c = move(move(g.A, g.u, (t0 + t1) / 2), g.n, (g.s - back) / 2);
return { cx: c.x, cy: c.y, t: g.u, n: g.n, hw: (t1 - t0) / 2, hd: (g.s + back) / 2 };
}

export function hollowTop(derived, d, P) {
const c = d.ceilingAt.fn(P.x, P.y);
return Math.max(c + PLATE, d.follows ? derived.roof.shape.fn(P.x, P.y) - 0.3 : c + OVER);
}

function points(derived, d, P, Q) {
const len = Math.hypot(Q.x - P.x, Q.y - P.y) || 1; const ts = [0, len, ...d.ceilingAt.breaks(P, Q), ...(d.follows ? derived.roof.shape.breaks(P, Q) : [])].sort((a, b) => a - b);
return ts.filter((t, i) => !i || t - ts[i - 1] > 0.1).map((t) => ({ x: P.x + ((Q.x - P.x) * t) / len, y: P.y + ((Q.y - P.y) * t) / len }));
}

export function gapEdge(derived, d, g) {
const A = move(g.A, g.n, g.s); const far = move(A, g.u, g.len);
const ts = [0, g.len];
d.inner.forEach((P, i) => {
const Q = d.inner[(i + 1) % d.inner.length]; const e = { x: Q.x - P.x, y: Q.y - P.y };
const hit = lineIntersect(A, g.u, P, e); if (!hit) return;
const k = dot({ x: hit.x - P.x, y: hit.y - P.y }, e) / (dot(e, e) || 1); const t = dot({ x: hit.x - A.x, y: hit.y - A.y }, g.u);
if (k >= -1e-6 && k <= 1 + 1e-6 && t > 0 && t < g.len) ts.push(t);
});
ts.sort((a, b) => a - b);
const out = [];
for (let i = 0; i < ts.length - 1; i++) {
if (ts[i + 1] - ts[i] < 0.5 || !pointInPoly(move(A, g.u, (ts[i] + ts[i + 1]) / 2), d.inner)) continue;
const q = points(derived, d, move(A, g.u, ts[i]), ts[i + 1] >= g.len ? far : move(A, g.u, ts[i + 1]));
for (let k = 0; k < q.length - 1; k++) out.push({ a: q[k], b: q[k + 1] });
}
return out;
}

export function gapCavity(p, derived, d, g) {
const tAt = (P) => dot({ x: P.x - g.A.x, y: P.y - g.A.y }, g.u); const nAt = (P) => dot({ x: P.x - g.A.x, y: P.y - g.A.y }, g.n);
let poly = d.inner;
for (const f of [(P) => nAt(P) + 0.01, (P) => g.s + BACK - nAt(P), (P) => tAt(P) + 0.01, (P) => g.len + 0.01 - tAt(P)]) poly = clipBy(poly, f);
poly = poly.filter((P, i) => { const Q = poly[(i + 1) % poly.length]; return Math.hypot(Q.x - P.x, Q.y - P.y) > 0.05; });
if (poly.length < 3) return { poly: [], sides: [] };
const turn = Math.sign(poly.reduce((s, P, i) => { const Q = poly[(i + 1) % poly.length]; return s + P.x * Q.y - Q.x * P.y; }, 0)) || 1;
const sides = [];
poly.forEach((P, i) => {
const Q = poly[(i + 1) % poly.length]; const len = Math.hypot(Q.x - P.x, Q.y - P.y);
const j = d.faces.findIndex(([A, B], k) => !p.walls[d.loop[k].wid].hidden && projectOnSegment(P, A, B).d < 0.3 && projectOnSegment(Q, A, B).d < 0.3);
const wall = j < 0 ? null : { wid: d.loop[j].wid, side: d.loop[j].fwd ? 'L' : 'R' };
const n = { x: (-(Q.y - P.y) / len) * turn, y: ((Q.x - P.x) / len) * turn };
const q = points(derived, d, P, Q);
for (let k = 0; k < q.length - 1; k++) {
const a = q[k]; const b = q[k + 1];
const low = (C) => (wall ? wallTopFace(derived, p.walls[wall.wid], C.x, C.y) ?? d.ceilingAt.fn(C.x, C.y) : d.ceilingAt.fn(C.x, C.y) + PLATE);
sides.push({ a, b, n, lo: [low(a), low(b)], hi: [hollowTop(derived, d, a), hollowTop(derived, d, b)], wall });
}
});
return { poly, sides };
}

export function gapLamps(p, derived) {
return Object.values(derived.rooms).flatMap((d) => {
const g = gapOf(p, d); if (!g?.light) return [];
return gapEdge(derived, d, g).flatMap(({ a, b }) => {
const len = Math.hypot(b.x - a.x, b.y - a.y); const k = Math.max(1, Math.round(len / PIECE)); const ha = d.ceilingAt.fn(a.x, a.y); const hb = d.ceilingAt.fn(b.x, b.y);
const step = { x: (b.x - a.x) / k, y: (b.y - a.y) / k, h: (hb - ha) / k };
return Array.from({ length: k }, (_, i) => ({
id: `spalt:${d.room.id}`, rid: d.room.id, x: a.x + step.x * (i + 0.5) + g.n.x, y: ha + step.h * (i + 0.5) - 3, z: a.y + step.y * (i + 0.5) + g.n.y,
lumen: (g.lm * len) / 100 / k / 2, band: true, flood: 1.6, dial: (g.lm / GAP.lm) ** 0.4, kelvin: g.kelvin, art: 'linie', strahl: 165,   // die Hälfte bleibt im Hohlraum
dir: [-g.n.x * 0.6, -0.8, -g.n.y * 0.6], half: [step.x / 2, step.y / 2, step.h / 2],
}));
});
});
}

export function runName(p, r) {
const where = r.n.y > 0.9 ? 'oben' : r.n.y < -0.9 ? 'unten' : r.n.x > 0.9 ? 'links' : r.n.x < -0.9 ? 'rechts' : 'schräg';
const has = (kind) => Object.values(p.openings).some((o) => o.kind === kind && r.walls.includes(o.wallId));
const what = [has('door') && 'Tür', has('window') && 'Fenster', has('open') && 'Durchgang'].filter(Boolean).join(', ');
return `${where}${what ? ` mit ${what}` : ''}, ${Math.round(r.len)} cm`;
}
