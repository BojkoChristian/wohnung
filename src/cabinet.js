import { roomAt, ceilingAt } from './rooms.js';
import { itemBase } from './levels.js';
import { itemPoly } from './collision.js';

export const FRONTS = {
eiche: { name: 'Eiche natur', base: '#c8a06a', vein: '#a67c47', light: '#dcb982', pores: 0.5, seed: 11 },
eiche_hell: { name: 'Eiche hell', base: '#e0c8a4', vein: '#bd9d74', light: '#eedcc0', pores: 0.3, seed: 19, px: 512, lines: 420 },   // auch Innenrahmen der Dachfenster (skylight3d.js)
eiche_furnier: { name: 'Eiche hell Furnier', base: '#ddc6a6', furnier: 'eiche_lang' },   // dasselbe Bild wie der Waschtisch Eiche
eiche_dunkel: { name: 'Eiche geräuchert', base: '#6e5237', vein: '#4a3622', light: '#86694a', pores: 0.55, seed: 23 },
nussbaum: { name: 'Nussbaum', base: '#6b4a32', vein: '#3f2918', light: '#82603f', pores: 0.7, seed: 37 },
nussbaum_hell: { name: 'Nussbaum hell', base: '#916749', vein: '#69482f', light: '#a87f5f', pores: 0.5, seed: 37 },
birke: { name: 'Birke', base: '#e3cfa6', vein: '#cdb386', light: '#f0e2c2', pores: 0.3, seed: 41 },
kirsche: { name: 'Kirsche', base: '#b9714a', vein: '#8f4f2f', light: '#cc8a60', pores: 0.4, seed: 53 },
esche_weiss: { name: 'Esche weiß lasiert', base: '#ddd6c8', vein: '#b9b0a0', light: '#efe9de', pores: 0.45, seed: 67 },
};
export const DEFAULT_FRONT = 'eiche';
export const frontDef = (id) => FRONTS[id] || FRONTS[DEFAULT_FRONT];

export const isCabinet = (it) => !!it?.cab;
const GAP = 0.3;        // cm Fuge zwischen Türen
const DOOR_T = 1.9;     // cm Dicke der Front

const rad = (d) => (d * Math.PI) / 180;
const SAMPLES = 9;

export function cabinetTop(p, derived, it) {
const base = itemBase(p, derived, it) + (it.y0 || 0);
const rid = roomAt(derived, it); const open = derived.rooms[rid]?.open || [];
const c = Math.cos(rad(it.rot || 0)); const s = Math.sin(rad(it.rot || 0));
const cap = it.cab?.maxH > 0 ? it.cab.maxH - 0.3 : Infinity;   // „Max. Höhe“: darüber läuft der Schrank oben waagrecht
const flat = Math.min(cap, (p.meta?.height || 250) - base - 0.3);
return (lx, lz) => {
if (!rid) return flat;
const x = it.x + lx * c - lz * s; const y = it.y + lx * s + lz * c;
const here = open.length > 1 ? roomAt(derived, { x, y }) : rid;   // reicht der Schrank über einen Raumteiler, zählt dort dessen Decke
return Math.max(20, Math.min(cap, ceilingAt(derived, open.includes(here) ? here : rid, x, y) - base - 0.3));
};
}

export function cabinetHull(it, top) {
const out = [];
const tri = (a, b, c) => out.push(...a, ...b, ...c);
const quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
const n = Math.max(1, Math.ceil(it.w / 4)); const z0 = -it.d / 2; const z1 = it.d / 2;
for (let k = 0; k < n; k++) {
const xa = -it.w / 2 + (it.w * k) / n; const xb = -it.w / 2 + (it.w * (k + 1)) / n;
const fa = top(xa, z1); const fb = top(xb, z1); const ba = top(xa, z0); const bb = top(xb, z0);
quad([xa, 0, z1], [xb, 0, z1], [xb, fb, z1], [xa, fa, z1]);
quad([xb, 0, z0], [xa, 0, z0], [xa, ba, z0], [xb, bb, z0]);
quad([xa, fa, z1], [xb, fb, z1], [xb, bb, z0], [xa, ba, z0]);   // Ecken von außen gesehen gegen den Uhrzeigersinn, sonst geht ein Klick von oben hindurch
quad([xa, 0, z0], [xb, 0, z0], [xb, 0, z1], [xa, 0, z1]);
if (k === 0) quad([xa, 0, z0], [xa, 0, z1], [xa, fa, z1], [xa, ba, z0]);
if (k === n - 1) quad([xb, 0, z1], [xb, 0, z0], [xb, bb, z0], [xb, fb, z1]);
}
return out;
}

export function topRange(it, top) {
let lo = Infinity; let hi = -Infinity;
for (let i = 0; i <= SAMPLES; i++) for (let j = 0; j <= SAMPLES; j++) {
const v = top((-0.5 + i / SAMPLES) * it.w, (-0.5 + j / SAMPLES) * it.d);
if (v < lo) lo = v; if (v > hi) hi = v;
}
return { lo, hi };
}

export function fullHeight(p, derived, it) {
const { hi } = topRange(it, cabinetTop(p, derived, it));
return Math.max(20, Math.round((hi + 0.3) * 10) / 10);
}

export function syncCabinets(p, derived) {
for (const it of Object.values(p.items || {})) {
if (!it.cab?.full) continue;
const h = fullHeight(p, derived, it);
if (Math.abs(h - it.h) > 0.05) it.h = h;
}
}

const tueren = (w) => Math.max(1, Math.round(w / 55));

export function cabinetParts(it, top = null) {
const { w, d } = it;
const range = top ? topRange(it, top) : null;
const h = range ? range.hi + 0.3 : it.h;
const parts = [];
const fd = Math.min(DOOR_T, d / 2);
const tall = (range ? range.lo : h) >= 230;
const topH = tall ? 45 : 0;
const split = tall ? (range ? range.lo : h) - topH : h;
const wedge = (key, x0, x1, z0, z1, yb, yt) => ({ key, wedge: true, x0, x1, z0, z1, yb, top: yt, x: (x0 + x1) / 2, z: (z0 + z1) / 2, y: (yb + h) / 2, w: x1 - x0, d: z1 - z0, h: h - yb });
if (top) parts.push(wedge('body', -w / 2, w / 2, -d / 2, d / 2 - fd, 0, (lx, lz) => top(lx, lz)));
else parts.push({ key: 'body', x: 0, y: h / 2, z: -fd / 2, w, h, d: d - fd });
const zones = tall ? [{ y0: 0, y1: split, sloped: false }, { y0: split, y1: h, sloped: !!top }] : [{ y0: 0, y1: h, sloped: !!top }];
const n = tueren(w);
const dw = w / n;
for (const [zi, z] of zones.entries()) {
for (let i = 0; i < n; i++) {
const x0 = -w / 2 + i * dw;
const fw = dw - GAP;
const fh = z.y1 - z.y0 - GAP;
if (fw <= 0 || fh <= 0) continue;
const xa = x0 + GAP / 2; const xb = x0 + dw - GAP / 2;
if (z.sloped) {
const yb = z.y0 + (zi ? GAP / 2 : 0);
parts.push({ ...wedge('front', xa, xb, d / 2 - fd, d / 2, yb, (lx, lz) => top(lx, lz)), door: i });
} else parts.push({ key: 'front', door: i, x: x0 + dw / 2, y: z.y0 + (z.y1 - z.y0) / 2, z: d / 2 - fd / 2, w: fw, h: fh, d: fd });
if (it.cab?.handle === 'stange') {
const hh = Math.min(30, fh * 0.35);
const left = i % 2 === 0 && n > 1;
const hx = n === 1 ? x0 + dw - 4 : left ? x0 + dw - 4 : x0 + 4;
const hy = tall ? (zi === 0 ? Math.min(105, fh - 10) : z.y0 + 12) : h <= 110 ? h - 14 : h / 2;
parts.push({ key: 'handle', x: hx, y: hy, z: d / 2 + 1.2, w: 1.2, h: hh, d: 2.4 });
}
}
}
return parts;
}

const FURNIER_LAENGS = 73;   // cm Versatz des Ausschnitts je Tür längs der Maserung
const FURNIER_QUER = 66;     // und quer dazu
export function furnierUV(q, face, lx, y, lz) {
const i = face === 'z' ? q.door || 0 : 0;
return [(face === 'y' ? lx : y) + i * FURNIER_LAENGS, (face === 'z' ? lx - (q.x - q.w / 2) : lz) + i * FURNIER_QUER];
}

export const furnierBahn = (it, lx) => Math.max(0, Math.min(tueren(it.w) - 1, Math.floor((lx + it.w / 2) / (it.w / tueren(it.w)))));

export const TEXTURE_CM = 80;

function rng(seed) { let t = seed >>> 0; return () => { t = (t + 0x6d2b79f5) >>> 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; }

export function drawWood(def, size = def.px || 256) {
const c = document.createElement('canvas'); c.width = c.height = size;
const g = c.getContext('2d');
g.fillStyle = def.base; g.fillRect(0, 0, size, size);
if (def.furnier) return c;   // Furnier hat ein eigenes Bild (assets/werkstoffe/), hier nur der Grundton
const r = rng(def.seed || 1);
const bands = 5; const bw = size / bands;
for (let i = 0; i < bands; i++) {
g.fillStyle = r() > 0.5 ? def.light : def.vein; g.globalAlpha = 0.10 + r() * 0.10;
g.fillRect(i * bw, 0, bw, size);
}
g.globalAlpha = 1;
for (let i = 0; i < (def.lines || 260); i++) {
const x = r() * size; const w = 0.5 + r() * 1.1; const amp = 0.4 + r() * 1.6; const f = (Math.round((0.01 + r() * 0.02) * 256) * Math.PI * 2) / size;   // ganze Wellen, sonst Versatz an der Kachelgrenze
const ph = r() * 6.28;
g.strokeStyle = r() > 0.35 ? def.vein : def.light; g.globalAlpha = (0.08 + r() * 0.22) * (def.pores + 0.4); g.lineWidth = w;
for (const dx of [-size, 0, size]) {
g.beginPath();
for (let y = 0; y <= size; y += 8) { const px = x + dx + Math.sin(y * f + ph) * amp; if (y === 0) g.moveTo(px, y); else g.lineTo(px, y); }
g.stroke();
}
}
g.globalAlpha = 1;
return c;
}
