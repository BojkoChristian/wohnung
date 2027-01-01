import { leuchteOf, formOf } from './furniture-leuchten.js';
import { itemPolys, itemSolid } from './collision.js';
import { itemBase } from './levels.js';
import { ceilingAt, roomAt, floorZ } from './rooms.js';
import { pointInPoly } from './geom2d.js';
import { wallFace, sideOf } from './wallspan.js';
import { wallLen } from './model.js';

const OVER_TABLE = 65;      // cm zwischen Tischplatte und Pendel
const OVER_NIGHT = 50;      // cm über einem Nachttisch oder anderen kleinen Tisch
const HEAD = 205;           // cm: frei hängende Pendel enden so hoch über dem Boden
const ITEM_HANG = 215;      // cm: so hoch hängt die Unterkante eines Pendels mit fester Unterkante
const THIN = 4;             // cm: Fliesen, Spiegel und Bilder gelten als Teil der Wand
const r1 = (v) => Math.round(v * 10) / 10;
const rad = (d) => (d * Math.PI) / 180;
export { leuchteOf, formOf };

export function ceilingOver(p, derived, it) {
const rid = roomAt(derived, it); if (!rid) return { z: itemBase(p, derived, it) + (p.meta?.height || 250), a: 0, b: 0 };
const c = derived.rooms[rid].ceilingAt; const { a, b } = c.faceAt(it); let z = c.fn(it.x, it.y);
if (!leuchteOf(it)?.schirm) for (const q of itemPolys(it)[0]) { const r = roomAt(derived, q); if (r === rid) z = Math.min(z, c.fn(q.x, q.y) - a * (q.x - it.x) - b * (q.y - it.y)); }
return { z, a, b };
}

const SURFACE = { 'eigen-nachtkaestchen': 50 / 86, 'real-kueche_spuele80': 90 / 114 };
const SEAT = /stuhl|hocker|sessel|sofa|sitzbank|pouf|bett\b|hausbett/i;   // darauf stellt niemand eine Leuchte
export function tableUnder(p, P, lo = 20, hi = 135) {
let best = null;
for (const o of Object.values(p.items)) {
if (o.light || !itemSolid(o) || SEAT.test(o.name) || (o.y0 || 0) > 100) continue;
const top = (o.y0 || 0) + o.h * (SURFACE[o.model] || 1); if (top < lo || top > hi) continue;
if (itemPolys(o).some((q) => pointInPoly(P, q)) && (!best || o.w * o.d > best.item.w * best.item.d)) best = { item: o, top };
}
return best;
}
function hangTable(p, P) {
const t = tableUnder(p, P, 40, 110); if (!t) return null; const small = Math.max(t.item.w, t.item.d) <= 65;
return t.top >= 60 || small ? { ...t, gap: small ? OVER_NIGHT : OVER_TABLE } : null;
}
const local = (o, P) => { const c = Math.cos(rad(o.rot || 0)); const s = Math.sin(rad(o.rot || 0)); const x = P.x - o.x; const y = P.y - o.y; return { x: x * c + y * s, y: -x * s + y * c }; };

function followTable(p, it) {
const a = it.auf; const o = a && p.items[a.id];
if (o && it.x === a.lx && it.y === a.ly && (o.x !== a.x || o.y !== a.y || (o.rot || 0) !== a.rot)) {
const q = local(a, it); const c = Math.cos(rad(o.rot || 0)); const s = Math.sin(rad(o.rot || 0));
it.x = r1(o.x + q.x * c - q.y * s); it.y = r1(o.y + q.x * s + q.y * c); it.rot = (((it.rot || 0) + (o.rot || 0) - a.rot) % 360 + 360) % 360;
}
const t = tableUnder(p, it);
if (t) it.auf = { id: t.item.id, x: t.item.x, y: t.item.y, rot: t.item.rot || 0, lx: it.x, ly: it.y }; else delete it.auf;
return t;
}

function keepBottom(p, derived, it) {
const room = ceilingOver(p, derived, it).z - itemBase(p, derived, it);
it.hang ??= it.y0;
const y = Math.round(Math.min(it.hang, room - leuchteOf(it).min) * 100) / 100; const h = Math.round((room - y) * 100) / 100;
if (Math.abs(y - it.y0) > 0.005) it.y0 = y;
if (Math.abs(h - it.h) > 0.005) it.h = h;
}
function settle(p, derived, it) {
const { ort } = leuchteOf(it); let y = it.y0; if (it.bank) return;   // auf der Fensterbank: Höhe aus leibung.js
if (leuchteOf(it).fest) { keepBottom(p, derived, it); return; }
if (ort === 'decke') y = ceilingOver(p, derived, it).z - itemBase(p, derived, it) - it.h;
else if (ort === 'tisch') { const t = followTable(p, it); y = t ? t.top + (t.item.id ? itemBase(p, derived, t.item) - itemBase(p, derived, it) : 0) : 0; }
y = Math.round(y * 100) / 100; if (Math.abs(y - it.y0) > 0.005) it.y0 = y;
}
export function syncLeuchten(p, derived) { for (const it of Object.values(p.items || {})) if (leuchteOf(it)) settle(p, derived, it); }

export function wallSpot(p, it) {
const z0 = it.y0 || 0; const z1 = z0 + it.h; let best = null;
for (const w of Object.values(p.walls)) {
const A = p.nodes[w.a]; const B = p.nodes[w.b]; if (!A || !B || w.hidden || (w.height > 0 && w.height < z1) || w.z0 > z0) continue;
const len = wallLen(p, w) || 1; const u = { x: (B.x - A.x) / len, y: (B.y - A.y) / len };
const t = (it.x - A.x) * u.x + (it.y - A.y) * u.y; const over = Math.max(0, -t, t - len); const off = Math.abs((it.y - A.y) * u.x - (it.x - A.x) * u.y);
const d = Math.hypot(over, Math.max(0, off - w.thick / 2)); if (!best || d < best.d - 0.01) best = { d, w, A, u, t, len };
}
if (!best) return null;
const { w, A, u, len } = best; const side = sideOf(p, w.id, it); const k = side === 'L' ? 1 : -1; const n = { x: -u.y * k, y: u.x * k }; const half = w.thick / 2;
const f = wallFace(p, w.id, side); const lo = Math.max(f.lo, 0) + it.w / 2; const hi = Math.min(f.hi, len) - it.w / 2;
const busy = []; const skins = [];   // belegte Stücke der Wand, flache Verkleidungen [von, bis, Dicke]
for (const o of Object.values(p.openings)) if (o.wallId === w.id && (o.kind !== 'niche' || (o.side || 'L') === side)) { const b = o.kind === 'window' || o.kind === 'niche' ? o.sill : 0; if (o.kind === 'open' || (b < z1 && b + o.height > z0)) busy.push([o.pos, o.pos + o.width]); }
for (const o of Object.values(p.items)) {
const z = o.id !== it.id && !o.light && itemSolid(o); if (!z || z.z0 >= z1 - 0.1 || z.z1 <= z0 + 0.1) continue;
for (const q of itemPolys(o)) {
const ts = q.map((c) => (c.x - A.x) * u.x + (c.y - A.y) * u.y); const ns = q.map((c) => (c.x - A.x) * n.x + (c.y - A.y) * n.y - half);
const n0 = Math.min(...ns); const n1 = Math.max(...ns); if (n1 < 0.5 || n0 > it.d - 0.5) continue;
(n0 < 1 && n1 <= THIN ? skins : busy).push([Math.min(...ts), Math.max(...ts), n1]);
}
}
const free = (t) => t >= lo - 0.01 && t <= hi + 0.01 && busy.every(([a, b]) => t + it.w / 2 <= a + 0.01 || t - it.w / 2 >= b - 0.01);
const t = [best.t, lo, hi, ...busy.flatMap(([a, b]) => [a - it.w / 2, b + it.w / 2])].filter(free).sort((a, b) => Math.abs(a - best.t) - Math.abs(b - best.t))[0];
if (t === undefined) return null;
const skin = Math.max(0, ...skins.filter(([a, b]) => a < t + it.w / 2 - 0.1 && b > t - it.w / 2 + 0.1).map((q) => q[2]));
const e = half + skin + it.d / 2; const rot = ((Math.round((Math.atan2(-n.x, n.y) * 180) / Math.PI * 100) / 100) + 360) % 360;   // Vorderseite zeigt in den Raum
return { x: A.x + u.x * t + n.x * e, y: A.y + u.y * t + n.y * e, rot, wallId: w.id };
}

const MAGNET = 25;   // cm: so nah an der Tischmitte rastet ein Pendel ein
export function overTable(p, it) {
const s = leuchteOf(it); const t = s?.schirm && hangTable(p, it); if (!t) return null;
const o = t.item; if (o.lform || Math.hypot(o.x - it.x, o.y - it.y) > MAGNET) return null;
return { x: o.x, y: o.y, rot: s.rund ? it.rot : ((o.rot || 0) + (o.d > o.w ? 90 : 0)) % 360 };
}

export function fitNew(p, derived, it, raw = it) {
const s = leuchteOf(it); if (!s) return it;
if (s.fest) { const t = hangTable(p, it); it.hang = t ? t.top + t.gap : ITEM_HANG; }
else if (s.schirm) {
const room = ceilingOver(p, derived, it).z - itemBase(p, derived, it); const t = hangTable(p, it);
it.h = Math.max(s.min, Math.min(400, Math.round(room - (t ? t.top + t.gap : HEAD))));
}
if (s.ort === 'wand') {
const rid = roomAt(derived, it); if (rid) { const top = ceilingAt(derived, rid, it.x, it.y) - floorZ(derived.rooms[rid].room); if (it.y0 + it.h > top - 5) it.y0 = Math.max(20, Math.round(top - it.h - 10)); }
const o = s.unter && Object.values(p.items).find((q) => q.id !== it.id && !q.light && itemSolid(q) && q.y0 >= 60 && q.y0 <= 230 && itemPolys(q).some((k) => pointInPoly(raw, k) || pointInPoly(it, k)));
if (o) {   // unter dem Schrank, so lang wie er
const along = Math.abs(Math.cos(rad((o.rot || 0) - it.rot))) > 0.7; const next = { ...it, x: o.x, y: o.y, w: Math.max(10, Math.round((along ? o.w : o.d) - 4)), y0: o.y0 - it.h };
const at = wallSpot(p, next); if (at) Object.assign(it, next, { x: at.x, y: at.y, rot: at.rot });
}
}
settle(p, derived, it); return it;
}

export function lampBoxes(it) {
const s = leuchteOf(it); const { w, d, h } = it;
if (s?.schirm) return [[0, s.schirm / 2, 0, w, s.schirm, d], [0, (h + s.schirm) / 2, 0, Math.min(w, 8), h - s.schirm, Math.min(d, 8)]];
if (it.leuchte === 'l_bogen') return [[-w / 2 + 14, h * 0.3, 0, 28, h * 0.6, Math.min(d, 28)], [0, h * 0.95, 0, w * 0.7, h * 0.1, 6], [w * 0.36, h * 0.8, 0, 32, h * 0.2, 32]];
return [[0, h / 2, 0, Math.max(w, 6), Math.max(h, 5), Math.max(d, 6)]];
}

export const onSymbol = (it, lx, ly, grow) => Math.abs(lx) <= Math.max(it.w / 2, grow) && Math.abs(ly) <= Math.max(it.d / 2, grow);
export const isOver = (it) => ['decke', 'tisch', 'wand'].includes(leuchteOf(it)?.ort);

export function drawLeuchte(ctx, it, s, sel = false) {
const key = formOf(it); const q = leuchteOf({ leuchte: key }); if (!q) return false;
const w = Math.max(it.w * s, 8); const d = Math.max(it.d * s, 5); const R = Math.min(w, d) / 2; const line = sel ? '#3b6ef6' : '#7a5f1d';
const circle = (x, y, r, dash) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); if (dash) ctx.setLineDash([4, 3]); ctx.stroke(); ctx.setLineDash([]); };
const cross = (x, y, r) => { const k = r * Math.SQRT1_2; ctx.beginPath(); ctx.moveTo(x - k, y - k); ctx.lineTo(x + k, y + k); ctx.moveTo(x + k, y - k); ctx.lineTo(x - k, y + k); ctx.stroke(); };
const box = () => { ctx.beginPath(); ctx.roundRect(-w / 2, -d / 2, w, d, Math.min(3, d / 3)); ctx.fill(); ctx.stroke(); };
ctx.fillStyle = it.on === false ? '#e9e9e6ee' : '#ffeeb8ee'; ctx.strokeStyle = line; ctx.lineWidth = sel ? 2 : 1.2;
if (key === 'l_bogen' || key === 'l_lese') {
const f = key === 'l_bogen' ? 14 : 11; const r = (key === 'l_bogen' ? 16 : 8) * s; const x0 = -w / 2 + f * s; const x1 = w / 2 - r;
circle(x0, 0, f * s); ctx.beginPath(); ctx.moveTo(x0, 0); ctx.lineTo(x1 - r, 0); ctx.stroke(); circle(x1, 0, r); cross(x1, 0, r);
} else if (key === 'l_pendel_gruppe') {
circle(0, 0, R, true); for (const a of [-90, 30, 150]) { const x = Math.cos(rad(a)) * R * 0.58; const y = Math.sin(rad(a)) * R * 0.58; circle(x, y, R * 0.34); cross(x, y, R * 0.34); }
} else if (key === 'l_schiene') {
ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.lineTo(w / 2, 0); ctx.lineWidth += 1; ctx.stroke(); ctx.lineWidth -= 1; const r = Math.max(4, d / 2);
for (const k of [-1, 0, 1]) { circle((k * w) / 3, 0, r); cross((k * w) / 3, 0, r); }
} else if (q.lang) { box(); ctx.beginPath(); ctx.moveTo(-w / 2 + 3, 0); ctx.lineTo(w / 2 - 3, 0); ctx.stroke(); } else if (q.ort === 'wand') {
ctx.beginPath(); ctx.moveTo(-w / 2, -d / 2); ctx.lineTo(w / 2, -d / 2); ctx.bezierCurveTo(w / 2, d * 0.83, -w / 2, d * 0.83, -w / 2, -d / 2); ctx.closePath(); ctx.fill(); ctx.stroke();
} else if (key === 'l_decke_eckig') { box(); cross(0, 0, R); } else {
circle(0, 0, R, !!q.schirm);
if (it.neig > 0) { ctx.beginPath(); ctx.moveTo(0, R); ctx.lineTo(0, R + 7); ctx.moveTo(-3.5, R + 3.5); ctx.lineTo(0, R + 7); ctx.lineTo(3.5, R + 3.5); ctx.stroke(); }   // wohin geschwenkt
if (q.ort === 'decke') cross(0, 0, R); else { ctx.beginPath(); ctx.arc(0, 0, R * 0.45, 0, Math.PI * 2); ctx.stroke(); }
}
return true;
}
