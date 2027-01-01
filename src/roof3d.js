import * as THREE from 'three';
import { clipBy, subtractConvex } from './roof.js';
import { wallTopAt, wallTopFace, topBreaks } from './rooms.js';
import { halfOf } from './dividers.js';
import { lineIntersect, pointInPoly } from './geom2d.js';
import { skyHoles, roofHoles } from './skylight3d.js';

const M = 0.01;
const side = (a, b, h) => [{ ...a, h: h[0](a) }, { ...b, h: h[0](b) }, { ...b, h: h[1](b) }, { ...a, h: h[1](a) }];

function outline(p, derived, d, over) {
const ls = d.lines.map((l) => { const s = derived.wallSides[l.h.wid] || {}; const k = s.L && s.R ? 0 : halfOf(p.walls[l.h.wid]) + over; return { P: { x: l.A.x - l.n.x * k, y: l.A.y - l.n.y * k }, d: l.d, k, n: l.n, A: l.A }; });
return ls.flatMap((cur, i) => {
const prev = ls[(i - 1 + ls.length) % ls.length]; const par = Math.abs(prev.d.x * cur.d.y - prev.d.y * cur.d.x) < 0.02;
const at = (l) => ({ x: cur.A.x - l.n.x * l.k, y: cur.A.y - l.n.y * l.k });
if (par) return prev.k === cur.k ? [at(cur)] : [at(prev), at(cur)];
return [lineIntersect(prev.P, prev.d, cur.P, cur.d) || cur.P];
});
}

export function buildHouseRoof(p, derived, { sun = null, degree = {}, frame }, add) {
const R = derived.roof; const under = (q) => R.shape.fn(q.x, q.y); const over = (q) => under(q) + R.t;
const tris = { top: [], under: [], wall: [] };
const put = (key, q, h, up = 0) => {   // ebenes, konvexes Stück; up: Richtung der Oberseite
const mid = q.reduce((s, c) => ({ x: s.x + c.x / q.length, y: s.y + c.y / q.length }), { x: 0, y: 0 });
const v = q.map((c) => { const l = Math.hypot(c.x - mid.x, c.y - mid.y) || 1; const e = { x: c.x + ((c.x - mid.x) / l) * 0.15, y: c.y + ((c.y - mid.y) / l) * 0.15 }; return [e.x * M, h(e) * M, e.y * M]; });   // Stücke überlappen minimal, sonst blitzt es an den Nähten
for (let i = 1; i < v.length - 1; i++) { const t = [v[0], v[i], v[i + 1]]; const y = (t[1][2] - t[0][2]) * (t[2][0] - t[0][0]) - (t[1][0] - t[0][0]) * (t[2][2] - t[0][2]); if (up && y * up < 0) t.reverse(); tris[key].push(...t.flat()); }
};
const lids = [];
for (const d of Object.values(derived.rooms)) {
if (d.follows) continue;
const own = (q) => d.ceilingAt.fn(q.x, q.y); const pts = outline(p, derived, d, R.roof.overhang + 2);   // etwas weiter als der Dachrand, damit dort nichts stehen bleibt
const parts = THREE.ShapeUtils.triangulateShape(pts.map((q) => new THREE.Vector2(q.x, q.y)), []).map((t) => t.map((i) => ({ x: pts[i].x, y: pts[i].y })));
const cut = parts.flatMap((q) => d.ceilingAt.split(q)).flatMap((q) => R.shape.split(q)).map((q) => clipBy(q, (c) => own(c) - under(c))).filter((q) => q.length >= 3);
if (cut.length) lids.push({ d, own, pts, cut });
}
const minus = (q, holes) => holes.reduce((ps, h) => ps.flatMap((a) => subtractConvex(a, h)), [q]);
const cuts = lids.flatMap((l) => l.cut);
const sunHoles = sun ? roofHoles(p, derived, (x, y) => ({ u: x, v: y }), sun) : null; const sky = sun ? [] : skyHoles(p, derived);
for (const f of R.faces) {
const mid = f.reduce((s, q) => ({ x: s.x + q.x / f.length, y: s.y + q.y / f.length }), { x: 0, y: 0 }); const face = R.shape.faceAt(mid); const plane = (x, y) => face.a * x + face.b * y + face.c;
const parts = minus(f, cuts);
const low = sunHoles ? sunHoles.map((h) => h(plane).map((q) => ({ x: q.u, y: q.v }))) : sky.map((h) => h.low);
for (const q of parts.flatMap((a) => minus(a, low))) put('under', q, under, -1);
if (!sun) for (const q of parts.flatMap((a) => minus(a, sky.map((h) => h.high)))) put('top', q, over, 1);
}
if (!sun) {
R.rect.forEach((A, i) => {   // Kante rundum, nicht dort, wo ein Raum mit eigener Decke bis an den Rand reicht
const B = R.rect[(i + 1) % 4]; const l = Math.hypot(B.x - A.x, B.y - A.y); const ts = [0, ...R.shape.breaks(A, B), l]; const at = (t) => ({ x: A.x + ((B.x - A.x) * t) / l, y: A.y + ((B.y - A.y) * t) / l });
const n = { x: -(B.y - A.y) / l, y: (B.x - A.x) / l }; const strip = (a, b) => [a, b, { x: b.x + n.x, y: b.y + n.y }, { x: a.x + n.x, y: a.y + n.y }];
for (let k = 0; k < ts.length - 1; k++) for (const q of minus(strip(at(ts[k]), at(ts[k + 1])), cuts)) {
const on = q.filter((c) => Math.abs((c.x - A.x) * n.x + (c.y - A.y) * n.y) < 0.05).sort((a, b) => (a.x - b.x) * (B.x - A.x) + (a.y - b.y) * (B.y - A.y));
if (on.length >= 2) band(on[0], on.at(-1), [under, over]);
}
});
for (const { own, pts, cut, d } of lids) {
const holes = sky.map((h) => [h.low, h.high]); const top = (q) => own(q) + R.t;
for (const q of cut) { for (const a of minus(q, holes.map((h) => h[0]))) put('under', a, own, -1); for (const a of minus(q, holes.map((h) => h[1]))) put('top', a, top, 1); }
pts.forEach((A, i) => {
const B = pts[(i + 1) % pts.length]; const l = Math.hypot(B.x - A.x, B.y - A.y); if (l < 0.5) return; const at = (t) => ({ x: A.x + ((B.x - A.x) * t) / l, y: A.y + ((B.y - A.y) * t) / l });
const f = (t) => own(at(t)) - under(at(t)); const ts = [0, l, ...d.ceilingAt.breaks(A, B), ...R.shape.breaks(A, B)].sort((a, b) => a - b);
for (let k = ts.length - 2; k >= 0; k--) { const a = f(ts[k]); const b = f(ts[k + 1]); if (a * b < 0) ts.splice(k + 1, 0, ts[k] + ((ts[k + 1] - ts[k]) * a) / (a - b)); }
for (let k = 0; k < ts.length - 1; k++) {
const c = at((ts[k] + ts[k + 1]) / 2); if (ts[k + 1] - ts[k] <= 0.01 || own(c) - under(c) <= 0.1) continue;
const beside = { x: c.x + ((B.y - A.y) / l) * 0.5, y: c.y - ((B.x - A.x) / l) * 0.5 }; const next = lids.find((o) => o.d !== d && o.cut.some((q) => pointInPoly(beside, q)));   // daneben liegt auch ein Raum mit eigener Decke
if (!next || own(c) - next.own(c) > 0.1) band(at(ts[k]), at(ts[k + 1]), [own, top]);
if (!next && inRect(c)) band(at(ts[k]), at(ts[k + 1]), [under, over]);
}
});
}
gables();
}
add('roof', tris.top, true); add('wall', tris.under.concat(tris.wall), false);

function band(a, b, h) { const q = side(a, b, h); const v = q.map((c) => [c.x * M, c.h * M, c.y * M]); tris.wall.push(...v[0], ...v[1], ...v[2], ...v[0], ...v[2], ...v[3]); }
function inRect(q) { return R.rect.every((A, i) => { const B = R.rect[(i + 1) % 4]; return (B.x - A.x) * (q.y - A.y) - (B.y - A.y) * (q.x - A.x) > 1; }); }
function gables() {
for (const w of Object.values(p.walls)) {
const s = derived.wallSides[w.id] || {}; if (w.hidden || w.height > 0 || !(s.L || s.R) || (s.L && s.R)) continue;
const { A, len, ux, uy, nL, th, lo, hi } = frame(w, degree); const B = p.nodes[w.b];
const ts = [...topBreaks(p, derived, w), ...R.shape.breaks(A, B)].sort((a, b) => a - b);
for (const off of [th, -th]) {
const at = (t) => { const k = t <= 0.001 ? lo(off) : t >= len - 0.001 ? hi(off) : t; return { x: A.x + ux * k + nL.x * off, y: A.y + uy * k + nL.y * off }; };
const wall = (q) => wallTopFace(derived, w, q.x, q.y) ?? wallTopAt(p, derived, w, 0);
for (let k = 0; k < ts.length - 1; k++) { const a = at(ts[k]); const b = at(ts[k + 1]); if (Math.max(under(a) - wall(a), under(b) - wall(b)) > 0.5) band(a, b, [(q) => Math.min(wall(q), under(q)), under]); }
}
}
}
}
