export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y });
export const cross = (a, b) => a.x * b.y - a.y * b.x;
export const dot = (a, b) => a.x * b.x + a.y * b.y;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function projectOnSegment(P, A, B) {
const d = sub(B, A);
const l2 = dot(d, d);
const t = l2 < 1e-9 ? 0 : clamp(dot(sub(P, A), d) / l2, 0, 1);
const Q = { x: A.x + d.x * t, y: A.y + d.y * t };
return { t, Q, d: dist(P, Q) };
}

export function segIntersect(A, B, C, D) {
const r = sub(B, A);
const s = sub(D, C);
const den = cross(r, s);
if (Math.abs(den) < 1e-9) return null;
const q = sub(C, A);
const t = cross(q, s) / den;
const u = cross(q, r) / den;
return { t, u, P: { x: A.x + r.x * t, y: A.y + r.y * t } };
}

export function polyArea(pts) {
let s = 0;
for (let i = 0; i < pts.length; i++) {
const a = pts[i];
const b = pts[(i + 1) % pts.length];
s += a.x * b.y - b.x * a.y;
}
return s / 2;
}

export function pointInPoly(P, pts) {
let inside = false;
for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
const a = pts[i];
const b = pts[j];
if ((a.y > P.y) !== (b.y > P.y) && P.x < ((b.x - a.x) * (P.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
}
return inside;
}

export function polyOverlap(A, B) {
const box = (P) => [Math.min(...P.map((q) => q.x)), Math.min(...P.map((q) => q.y)), Math.max(...P.map((q) => q.x)), Math.max(...P.map((q) => q.y))];
const a = box(A); const b = box(B);
if (a[0] >= b[2] || b[0] >= a[2] || a[1] >= b[3] || b[1] >= a[3]) return 0;
const edges = (P) => P.map((q, i) => [q, P[(i + 1) % P.length]]);
const eA = edges(A); const eB = edges(B);
const ys = [...A, ...B].map((q) => q.y);
for (const [p, q] of eA) for (const [r, s] of eB) { const h = segIntersect(p, q, r, s); if (h && h.t >= 0 && h.t <= 1 && h.u >= 0 && h.u <= 1) ys.push(h.P.y); }
const y0 = Math.max(a[1], b[1]); const y1 = Math.min(a[3], b[3]);
const cuts = [...new Set(ys)].filter((y) => y >= y0 && y <= y1).sort((u, v) => u - v);
const spans = (es, y) => es.filter(([p, q]) => (p.y > y) !== (q.y > y)).map(([p, q]) => p.x + ((q.x - p.x) * (y - p.y)) / (q.y - p.y)).sort((u, v) => u - v);
let sum = 0;
for (let i = 0; i < cuts.length - 1; i++) {
const h = cuts[i + 1] - cuts[i]; if (h < 1e-6) continue;
const m = (cuts[i] + cuts[i + 1]) / 2; const sA = spans(eA, m); const sB = spans(eB, m);
for (let j = 0; j + 1 < sA.length; j += 2) for (let k = 0; k + 1 < sB.length; k += 2) sum += h * Math.max(0, Math.min(sA[j + 1], sB[k + 1]) - Math.max(sA[j], sB[k]));
}
return sum;
}

export function lineIntersect(P1, d1, P2, d2) {
const den = cross(d1, d2);
if (Math.abs(den) < 1e-9) return null;
const s = cross(sub(P2, P1), d2) / den;
return { x: P1.x + d1.x * s, y: P1.y + d1.y * s };
}

export const fmtCm = (cm) => `${(cm / 100).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m`;
export const bounds = (pts) => ({ x0: Math.min(...pts.map((q) => q.x)), y0: Math.min(...pts.map((q) => q.y)), x1: Math.max(...pts.map((q) => q.x)), y1: Math.max(...pts.map((q) => q.y)) });
