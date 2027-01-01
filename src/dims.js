import { itemPoly, obstaclesFor } from './collision.js';
import { isStuetze } from './stuetze.js';
import { wallLen } from './model.js';
import { wallFace, faceSpan } from './wallspan.js';


export function rayPoly(O, u, poly) {
let best = null;
for (let i = 0; i < poly.length; i++) {
const A = poly[i]; const B = poly[(i + 1) % poly.length];
const ex = B.x - A.x; const ey = B.y - A.y;
const den = u.x * ey - u.y * ex;
if (Math.abs(den) < 1e-9) continue;
const ox = A.x - O.x; const oy = A.y - O.y;
const t = (ox * ey - oy * ex) / den;
const s = (ox * u.y - oy * u.x) / den;
if (t >= -1e-6 && s >= -1e-6 && s <= 1 + 1e-6 && (best === null || t < best)) best = Math.max(0, t);
}
return best;
}

export function openingGaps(p, id, side) {
const o = p.openings[id]; return o ? spanGaps(p, o, side) : [];
}
export function spanGaps(p, o, side = 'L') {
const { id } = o;
const w = p.walls[o.wallId]; if (!w) return [];
const A = p.nodes[w.a]; const B = p.nodes[w.b]; if (!A || !B) return [];
const len = wallLen(p, w) || 1;
const ux = (B.x - A.x) / len; const uy = (B.y - A.y) / len;
const n = (side === 'R' ? -w.thick : w.thick) / 2;   // Maßlinie auf der Wandfläche, an der gemessen wird
const at = (t) => ({ x: A.x + ux * t - uy * n, y: A.y + uy * t + ux * n });
const { lo, hi } = faceSpan(p, wallFace(p, w.id, side), o.pos, o.pos + o.width, id);
const out = [];
out.push({ kind: 'op', side: 0, id, a: at(lo), b: at(o.pos), len: o.pos - lo, dir: { x: ux, y: uy }, bound: lo, wall: w.id, wside: side });
out.push({ kind: 'op', side: 1, id, a: at(o.pos + o.width), b: at(hi), len: hi - (o.pos + o.width), dir: { x: ux, y: uy }, bound: hi, wall: w.id, wside: side });
return out;
}

export function itemGaps(p, id, range = 800, it = p.items[id]) {
if (!it) return [];
const obs = isStuetze(it) ? obstaclesFor(p, { ...it, bau: null, y0: 0, h: 100 }, id).filter((o) => o.wall) : obstaclesFor(p, { ...it, h: Math.max(it.h || 0, 4) }, id);   // Stütze: nur bis zu den Wänden, wie beim Bauen gemessen
const r = ((it.rot || 0) * Math.PI) / 180;
const c = Math.cos(r); const s = Math.sin(r);
const out = [];
for (const [lx, ly] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
const dir = { x: lx * c - ly * s, y: lx * s + ly * c };
const half = lx ? it.w / 2 : it.d / 2;
const a = { x: it.x + dir.x * half, y: it.y + dir.y * half };
let best = null;
for (const ob of obs) { const t = rayPoly(a, dir, ob.poly); if (t !== null && (best === null || t < best)) best = t; }
if (best === null || best > range) continue;
out.push({ kind: 'item', id, a, b: { x: a.x + dir.x * best, y: a.y + dir.y * best }, len: best, dir });
}
return out;
}

export function gapsFor(p, target, side) {
if (!target) return [];
if (target.type === 'opening') return openingGaps(p, target.id, side);
if (target.type === 'item') return itemGaps(p, target.id);
return [];
}

export function gapEdit(p, gap, v) {
if (gap.kind === 'op') {
const o = p.openings[gap.id]; if (!o) return null;
return { pos: Math.round((gap.side === 0 ? gap.bound + v : gap.bound - v - o.width) * 100) / 100 };
}
const it = p.items[gap.id]; if (!it) return null;
const d = gap.len - v;
return { x: it.x + gap.dir.x * d, y: it.y + gap.dir.y * d };
}
