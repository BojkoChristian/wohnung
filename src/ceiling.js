const TINY = 1e-9;

const distOf = (q, x, y) => (x - q.P.x) * q.n.x + (y - q.P.y) * q.n.y;
function clip(poly, f) {
const out = [];
for (let i = 0; i < poly.length; i++) {
const a = poly[i]; const b = poly[(i + 1) % poly.length]; const fa = f(a); const fb = f(b); const ia = fa >= -TINY; const ib = fb >= -TINY;
if (ia) out.push(a);
if (ia !== ib) { const t = fa / (fa - fb); out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }); }
}
return out;
}
const area = (P) => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i]; const b = P[(i + 1) % P.length]; s += a.x * b.y - b.x * a.y; } return Math.abs(s) / 2; };

export class Ceiling {
constructor(planes, cap = Infinity) {
this.planes = planes; this.cap = cap;
this.fn = (x, y) => { let h = cap; for (const q of planes) { const d = distOf(q, x, y); const v = q.base + (d > 0 ? d * q.tan : 0); if (v < h) h = v; } return h; };
this.faces = [];
planes.forEach((q) => {
const a = q.n.x * q.tan; const b = q.n.y * q.tan;
if (q.tan > TINY) this.faces.push({ flat: false, plane: q, a, b, c: q.base - a * q.P.x - b * q.P.y });
this.faces.push({ flat: true, foot: q, a: 0, b: 0, c: q.base });
});
if (Number.isFinite(cap)) this.faces.push({ flat: true, a: 0, b: 0, c: cap });
}
get sloped() { return this.faces.some((f) => !f.flat); }
get line() { return this.planes[0] || null; }
static dist(plane, P) { return distOf(plane, P.x, P.y); }
faceAt(P) {
const h = this.fn(P.x, P.y);
const hit = (f) => Math.abs(f.a * P.x + f.b * P.y + f.c - h) < 1e-7 && (!f.plane || distOf(f.plane, P.x, P.y) >= -1e-6) && (!f.foot || distOf(f.foot, P.x, P.y) < -1e-6 || f.foot.tan <= TINY);
return this.faces.find((f) => f.flat && hit(f)) || this.faces.find(hit) || this.faces.at(-1);
}
zones(poly) {
const out = [];
for (const f of this.faces) {
const limits = []; let never = false;
if (f.foot) { if (f.foot.tan > TINY && !poly.some((q) => distOf(f.foot, q.x, q.y) < -1)) continue; if (f.foot.tan > TINY) limits.push({ m: { x: -f.foot.n.x, y: -f.foot.n.y }, P: f.foot.P }); }
if (f.plane) limits.push({ m: f.plane.n, P: f.plane.P });
for (const g of this.faces) {   // nirgends höher als die anderen Flächen
if (g === f || g.foot) continue;
const a = g.a - f.a; const b = g.b - f.b; const c = g.c - f.c; const l = Math.hypot(a, b);
if (f.foot && g.plane === f.foot) continue;
if (l < TINY) { if (c < -TINY || (Math.abs(c) <= TINY && this.faces.indexOf(g) < this.faces.indexOf(f))) never = true; continue; }
limits.push({ m: { x: a / l, y: b / l }, P: { x: (-a * c) / (l * l), y: (-b * c) / (l * l) } });
}
if (!never) out.push({ flat: f.flat, plane: f.plane || null, limits });
}
return out;
}
split(poly) {
let cells = [poly];
for (const q of this.planes) {
if (q.tan <= TINY || !poly.some((P) => distOf(q, P.x, P.y) < -0.01)) continue;
cells = cells.flatMap((c) => [clip(c, (P) => distOf(q, P.x, P.y)), clip(c, (P) => -distOf(q, P.x, P.y))]).filter((c) => c.length >= 3 && area(c) > 1e-6);
}
const out = [];
for (const cell of cells) {
const mid = { x: 0, y: 0 }; for (const P of cell) { mid.x += P.x / cell.length; mid.y += P.y / cell.length; }
const fs = this.faces.filter((f) => (f.plane ? distOf(f.plane, mid.x, mid.y) >= -0.01 : !f.foot || f.foot.tan <= TINY || distOf(f.foot, mid.x, mid.y) < -0.01));
fs.forEach((f, i) => {
let c = cell;
fs.forEach((g, j) => {
if (j === i || c.length < 3) return;
const a = g.a - f.a; const b = g.b - f.b; const k = g.c - f.c; const l = Math.hypot(a, b);
if (l < TINY) { if (k < -TINY || (k <= TINY && j < i)) c = []; return; }
c = clip(c, (P) => (a * P.x + b * P.y + k) / l);
});
if (c.length >= 3 && area(c) > 1e-6) out.push(c);
});
}
return out;
}
breaks(A, B) {
const len = Math.hypot(B.x - A.x, B.y - A.y); if (!this.planes.length || len < 1) return [];
const at = (t) => ({ x: A.x + ((B.x - A.x) * t) / len, y: A.y + ((B.y - A.y) * t) / len }); const h = (t) => { const P = at(t); return this.fn(P.x, P.y); };
const ts = []; const zero = (f) => { const f0 = f(A); const f1 = f(B); if (Math.abs(f1 - f0) > 1e-9) ts.push((len * f0) / (f0 - f1)); };
for (const q of this.planes) zero((P) => distOf(q, P.x, P.y));
this.faces.forEach((f, i) => { for (const g of this.faces.slice(i + 1)) zero((P) => (f.a - g.a) * P.x + (f.b - g.b) * P.y + f.c - g.c); });
const out = [];
for (const t of ts.filter((v) => v > 0.5 && v < len - 0.5).sort((a, b) => a - b)) if ((!out.length || t - out.at(-1) > 1e-6) && Math.abs(h(t - 0.25) + h(t + 0.25) - 2 * h(t)) > 1e-6) out.push(t);
return out;
}
same(o) {
const eq = (a, b, e = 0.01) => a === b || Math.abs(a - b) < e;
return this.planes.length === o.planes.length && eq(this.cap, o.cap)
&& this.planes.every((q) => o.planes.some((r) => eq(q.base, r.base) && eq(q.tan, r.tan, 1e-6) && eq(q.n.x, r.n.x, 1e-5) && eq(q.n.y, r.n.y, 1e-5) && Math.abs(distOf(q, r.P.x, r.P.y)) < 0.01));
}
}
