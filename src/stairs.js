export const RISE_TARGET = 17;

export const SHAPES = { straight: 'Gerade', L: 'L-Treppe (Viertelwendung)', U: 'U-Treppe (Halbwendung)', spiral: 'Wendeltreppe' };
export const shapeOf = (it) => (SHAPES[it.shape] ? it.shape : 'straight');

export function stairSteps(it) {
const n = Math.max(1, Math.round(it.steps || it.h / RISE_TARGET));
return shapeOf(it) === 'straight' ? n : Math.max(3, n);
}
export const stairRise = (it) => it.h / stairSteps(it);

const R = (x0, x1, y0, y1, top, dx, dy, grp, landing = false) => ({ type: 'rect', x0, x1, y0, y1, top, dir: { x: dx, y: dy }, grp, landing });

export function stairParts(it) {
const n = stairSteps(it); const rise = it.h / n; const w = it.w; const d = it.d; const base = it.y0 || 0;
const shape = shapeOf(it);
let parts = [];
const flight = (k0, cnt, from, to, mk) => {            // cnt Tritte von from nach to
const t = (to - from) / cnt;
for (let j = 1; j <= cnt; j++) parts.push(mk(from + (j - 1) * t, from + j * t, k0 + j));
};
if (shape === 'straight' || n < 3) {
flight(0, n, d / 2, -d / 2, (a, b, k) => R(-w / 2, w / 2, Math.min(a, b), Math.max(a, b), k * rise, 0, -1, 1));
} else if (shape === 'U') {
const ld = Math.min(it.landing || 90, d * 0.45);
const n1 = Math.max(1, Math.floor((n - 1) / 2)); const n2 = Math.max(1, n - 1 - n1);
flight(0, n1, d / 2, -d / 2 + ld, (a, b, k) => R(0, w / 2, Math.min(a, b), Math.max(a, b), k * rise, 0, -1, 1));
parts.push(R(-w / 2, w / 2, -d / 2, -d / 2 + ld, (n1 + 1) * rise, -1, 0, 0, true));
flight(n1 + 1, n2, -d / 2 + ld, d / 2, (a, b, k) => R(-w / 2, 0, Math.min(a, b), Math.max(a, b), k * rise, 0, 1, 2));
} else if (shape === 'L') {
const fw = Math.min(it.fw || 90, w / 2, d / 2);
const L1 = d - fw; const L2 = w - fw;
const n1 = Math.min(n - 2, Math.max(1, Math.round(((n - 1) * L1) / (L1 + L2)))); const n2 = n - 1 - n1;
flight(0, n1, d / 2, -d / 2 + fw, (a, b, k) => R(w / 2 - fw, w / 2, Math.min(a, b), Math.max(a, b), k * rise, 0, -1, 1));
parts.push(R(w / 2 - fw, w / 2, -d / 2, -d / 2 + fw, (n1 + 1) * rise, -1, 0, 0, true));
flight(n1 + 1, n2, w / 2 - fw, -w / 2, (a, b, k) => R(Math.min(a, b), Math.max(a, b), -d / 2, -d / 2 + fw, k * rise, -1, 0, 2));
} else {
const r1 = Math.min(w, d) / 2; const r0 = Math.min(10, r1 * 0.18);
const da = Math.min(30, 330 / n);
for (let k = 1; k <= n; k++) parts.push({ type: 'sector', r0, r1, a0: 90 + (k - 1) * da, a1: 90 + k * da, top: k * rise, grp: 1, landing: false });
}
parts = parts.map((p) => ({ ...p, top: p.top + base }));
if (it.mirror) parts = parts.map(mirrorPart);
return parts;
}

function mirrorPart(p) {
if (p.type === 'rect') return { ...p, x0: -p.x1, x1: -p.x0, dir: { x: -p.dir.x, y: p.dir.y } };
return { ...p, a0: 180 - p.a1, a1: 180 - p.a0, mirrored: true };
}

export function partContains(p, lx, ly) {
if (p.type === 'rect') return lx >= p.x0 && lx <= p.x1 && ly >= p.y0 && ly <= p.y1;
const r = Math.hypot(lx, ly);
if (r < p.r0 || r > p.r1) return false;
const lo = Math.min(p.a0, p.a1); const hi = Math.max(p.a0, p.a1);
let a = (Math.atan2(ly, lx) * 180) / Math.PI; a = ((a - lo) % 360 + 360) % 360;
return a <= hi - lo;
}

export function stairTopAt(it, lx, ly) {
let best = null;
for (const p of stairParts(it)) if (partContains(p, lx, ly) && (best == null || p.top > best)) best = p.top;
return best;
}

export function partPoly(p, grow = 0) {
if (p.type === 'rect') return [{ x: p.x0 - grow, y: p.y0 - grow }, { x: p.x1 + grow, y: p.y0 - grow }, { x: p.x1 + grow, y: p.y1 + grow }, { x: p.x0 - grow, y: p.y1 + grow }];
const lo = Math.min(p.a0, p.a1); const hi = Math.max(p.a0, p.a1);
const seg = Math.max(2, Math.ceil((hi - lo) / 8));
const pts = [];
for (let i = 0; i <= seg; i++) { const a = ((lo + ((hi - lo) * i) / seg) * Math.PI) / 180; pts.push({ x: Math.cos(a) * p.r1, y: Math.sin(a) * p.r1 }); }
for (let i = seg; i >= 0; i--) { const a = ((lo + ((hi - lo) * i) / seg) * Math.PI) / 180; pts.push({ x: Math.cos(a) * p.r0, y: Math.sin(a) * p.r0 }); }
return pts;
}

export const partCenter = (p) => (p.type === 'rect' ? { x: (p.x0 + p.x1) / 2, y: (p.y0 + p.y1) / 2 } : (() => { const a = (((p.a0 + p.a1) / 2) * Math.PI) / 180; const r = (p.r0 + p.r1) / 2; return { x: Math.cos(a) * r, y: Math.sin(a) * r }; })());

export function stairTread(it) {
let best = Infinity;
for (const p of stairParts(it)) {
if (p.type === 'sector') best = Math.min(best, (((p.a1 - p.a0) * Math.PI) / 180) * ((p.r0 + p.r1) / 2));
else if (!p.landing) best = Math.min(best, Math.abs(p.dir.y) > 0 ? p.y1 - p.y0 : p.x1 - p.x0);
}
return Number.isFinite(best) ? best : it.d;
}
