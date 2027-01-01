import { stairParts, partPoly, partCenter, stairSteps } from './stairs.js';

const M = 0.01;

function prism(batch, key, it, poly, zBot, zTop) {
if (poly.length < 3 || zTop - zBot < 0.05) return;
const c = Math.cos((it.rot * Math.PI) / 180); const s = Math.sin((it.rot * Math.PI) / 180);
const W = poly.map((q) => ({ x: (it.x + q.x * c - q.y * s) * M, z: (it.y + q.x * s + q.y * c) * M }));
const P = (q, y) => ({ x: q.x, y: y * M, z: q.z });
batch.poly(key, W.map((q) => P(q, zTop)), [0, 1, 0]);
batch.poly(key, W.map((q) => P(q, zBot)).reverse(), [0, -1, 0]);
const cx = W.reduce((a, q) => a + q.x, 0) / W.length; const cz = W.reduce((a, q) => a + q.z, 0) / W.length;
for (let i = 0; i < W.length; i++) {
const a = W[i]; const b = W[(i + 1) % W.length];
let nx = b.z - a.z; let nz = -(b.x - a.x);
if (nx * ((a.x + b.x) / 2 - cx) + nz * ((a.z + b.z) / 2 - cz) < 0) { nx = -nx; nz = -nz; }
batch.poly(key, [P(a, zBot), P(b, zBot), P(b, zTop), P(a, zTop)], [nx, 0, nz]);
}
}
const rectPoly = (x0, x1, y0, y1) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];

function bar(batch, key, it, a, b, th = 4) {
const c = Math.cos((it.rot * Math.PI) / 180); const s = Math.sin((it.rot * Math.PI) / 180);
const W = (q) => ({ x: (it.x + q.x * c - q.y * s) * M, y: q.z * M, z: (it.y + q.x * s + q.y * c) * M });
const A = W(a); const B = W(b);
const dx = B.x - A.x; const dy = B.y - A.y; const dz = B.z - A.z; const len = Math.hypot(dx, dy, dz) || 1;
const ax = { x: dx / len, y: dy / len, z: dz / len };
let up = { x: 0, y: 1, z: 0 };
let az = { x: ax.y * up.z - ax.z * up.y, y: ax.z * up.x - ax.x * up.z, z: ax.x * up.y - ax.y * up.x };
const l = Math.hypot(az.x, az.y, az.z);
if (l < 1e-6) az = { x: 1, y: 0, z: 0 }; else az = { x: az.x / l, y: az.y / l, z: az.z / l };
const ay = { x: az.y * ax.z - az.z * ax.y, y: az.z * ax.x - az.x * ax.z, z: az.x * ax.y - az.y * ax.x };
batch.box(key, { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2, z: (A.z + B.z) / 2 }, ax, ay, az, len, th * M, th * M);
}

export function buildStair(batch, it, base, key) {
const parts = stairParts(it);
const open = it.style === 'offen';
const rise = it.h / stairSteps(it);
const slab = 5; const riser = 2; const skirt = 3;
const spiral = parts.length && parts[0].type === 'sector';
if (!open) {
for (const p of parts) prism(batch, key, it, partPoly(p), base + (it.y0 || 0), base + p.top);
} else {
for (const p of parts) {
const top = base + p.top;
prism(batch, key, it, partPoly(p, p.landing || spiral ? 0 : 0), top - slab, top);                     // Trittbrett
if (p.type === 'rect' && !p.landing) {
const lowX = p.dir.x; const lowY = p.dir.y;                                                           // Setzstufe an der unteren Kante
const t = riser;
const q = Math.abs(lowY) > 0
? rectPoly(p.x0, p.x1, lowY < 0 ? p.y1 - t : p.y0, lowY < 0 ? p.y1 : p.y0 + t)
: rectPoly(lowX < 0 ? p.x1 - t : p.x0, lowX < 0 ? p.x1 : p.x0 + t, p.y0, p.y1);
prism(batch, key, it, q, top - rise, top - slab);
}
if (p.type === 'rect') {                                                                                 // Wangen: Seitenbretter
const side = [];
if (Math.abs(p.dir.y) > 0) { side.push(rectPoly(p.x0, p.x0 + skirt, p.y0, p.y1), rectPoly(p.x1 - skirt, p.x1, p.y0, p.y1)); }
else { side.push(rectPoly(p.x0, p.x1, p.y0, p.y0 + skirt), rectPoly(p.x0, p.x1, p.y1 - skirt, p.y1)); }
for (const q of side) prism(batch, key, it, q, base + (it.y0 || 0), top - slab);
} else {                                                                                                  // Wendel: Spindel unter dem Tritt
const a = partPoly({ ...p, r1: p.r0 + 1.5, r0: 0 });
prism(batch, key, it, a, base + (it.y0 || 0), top - slab);
}
}
if (spiral) {
const r = parts[0].r0; const poly = Array.from({ length: 10 }, (_, i) => ({ x: Math.cos((i * Math.PI) / 5) * r, y: Math.sin((i * Math.PI) / 5) * r }));
prism(batch, '#6b6f75', it, poly, base + (it.y0 || 0), base + parts[parts.length - 1].top + 100);
}
}
if (it.rail) buildRail(batch, it, base, parts);
}

function buildRail(batch, it, base, parts) {
const K = '#3a3d42'; const H = 90; const post = 3;
const posts = [];      // { side, grp, x, y, z }
parts.forEach((p, i) => {
const top = base + p.top;
if (p.type === 'sector') {
const a = (((p.a0 + p.a1) / 2) * Math.PI) / 180; const r = p.r1 - 2;
posts.push({ side: 'o', grp: 1, i, x: Math.cos(a) * r, y: Math.sin(a) * r, z: top });
} else {
const c = partCenter(p);
const horiz = Math.abs(p.dir.y) > 0;                     // Gehrichtung entlang y: Seiten bei x0/x1
const pts = horiz ? [{ s: 'a', x: p.x0 + 2, y: c.y }, { s: 'b', x: p.x1 - 2, y: c.y }] : [{ s: 'a', x: c.x, y: p.y0 + 2 }, { s: 'b', x: c.x, y: p.y1 - 2 }];
for (const q of pts) posts.push({ side: q.s, grp: p.landing ? 100 + i : p.grp, i, x: q.x, y: q.y, z: top });
}
});
for (const q of posts) {
const poly = rectPoly(q.x - post / 2, q.x + post / 2, q.y - post / 2, q.y + post / 2);
prism(batch, K, it, poly, q.z, q.z + H);
}
for (let a = 0; a < posts.length; a++) for (let b = a + 1; b < posts.length; b++) {
const A = posts[a]; const B = posts[b];
if (A.side === B.side && A.grp === B.grp && B.i === A.i + 1) bar(batch, K, it, { x: A.x, y: A.y, z: A.z + H }, { x: B.x, y: B.y, z: B.z + H });
}
}
