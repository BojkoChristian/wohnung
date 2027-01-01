import { itemPoly, wallPoly, mtv, DOCK } from './collision.js';
import { itemBase } from './levels.js';
import { roomAt } from './rooms.js';
import { normRoof, roofFrame, roofFaces, roofHeightAt } from './daylight.js';
import { roofBase } from './roof.js';
import { optionenVon } from './engine/bauplan.js';
import { pointInPoly } from './geom2d.js';

export const isKamin = (it) => it?.bau?.bauteil === 'kamin';
export const kamine = (p) => Object.values(p.items || {}).filter(isKamin);
const EINZUG = 0.25;   // cm: liegt eine Seite in einer Wandfläche, endet der Schacht knapp dahinter, dort zeigt sich die Wand selbst
const r1 = (v) => Math.round(v * 10) / 10;
export const wandPolys = (p) => Object.values(p.walls).filter((w) => !w.hidden && !(w.height > 0) && !(w.z0 > 0) && p.nodes[w.a] && p.nodes[w.b]).map((w) => ({ w, poly: wallPoly(p, w) }));
const anliegt = (p, it, w) => !!mtv(itemPoly(it), wallPoly(p, { ...w, thick: w.thick + 2 }));

export function kaminSeiten(it) {
const q = itemPoly(it);
return q.map((A, i) => {
const B = q[(i + 1) % 4]; const len = Math.hypot(B.x - A.x, B.y - A.y) || 1; const u = { x: (B.x - A.x) / len, y: (B.y - A.y) / len };
return { A, B, len, u, n: { x: u.y, y: -u.x } };
});
}
const auf = (s, t, off = 0) => ({ x: s.A.x + s.u.x * t + s.n.x * off, y: s.A.y + s.u.y * t + s.n.y * off });

function dach(p, derived) {
const R = derived.roof;
if (R) {
const unter = (q) => R.shape.fn(q.x, q.y);
return { first: Math.max(...R.faces.flat().map(unter)) + R.t, unter, oben: (q) => unter(q) + R.t };
}
const roof = normRoof(p.roof); const fr = roofFrame(p, roof); if (!fr || !Object.keys(derived.rooms).length) return null;
const H = roofBase(p, derived.rooms); const faces = roofFaces(fr, roof); const c = Math.cos((fr.theta * Math.PI) / 180); const s = Math.sin((fr.theta * Math.PI) / 180);
const oben = (q) => H + (roofHeightAt(faces, (q.x - fr.cx) * c + (q.y - fr.cy) * s, -(q.x - fr.cx) * s + (q.y - fr.cy) * c) ?? 0);
return { first: H + Math.max(...faces.top.flat().map((q) => q.h)), unter: (q) => oben(q) - (faces.flat ? roof.thick : 0), oben };
}

function buendig(walls, s) {
const inWand = (q) => walls.some(({ poly }) => pointInPoly(q, poly));
return [1, s.len / 2, s.len - 1].every((t) => inWand(auf(s, t, -0.4)) && !inWand(auf(s, t, 0.4)));
}

export function syncKamine(p, derived) {
const list = kamine(p); if (!list.length) return;
const D = dach(p, derived); const walls = wandPolys(p);
for (const it of list) {
if (!D) continue;
const base = itemBase(p, derived, it); const ecken = itemPoly(it);
const h = r1(D.first + optionenVon(it.bau, it.opt).ueber - base);
const o = ecken.map((q) => D.oben(q) - base); const u = ecken.map((q) => D.unter(q) - base);
const [zh, zr, zv, zl] = kaminSeiten(it).map((s) => (buendig(walls, s) ? EINZUG : 0));
const lage = { innen: r1(Math.min(Math.max(...u) + 0.5, Math.min(...o) - 0.5)), d00: r1(o[0]), d10: r1(o[1]), d11: r1(o[2]), d01: r1(o[3]), zh, zr, zv, zl };
if (it.y0) it.y0 = 0;
if (it.h !== h) it.h = h;
if (JSON.stringify(it.lage) !== JSON.stringify(lage)) it.lage = lage;
}
}

export function kaminAnsicht(p, derived, it, mitDach) {
if (mitDach) return it;
const base = itemBase(p, derived, it);
const hs = [it, ...itemPoly({ ...it, w: it.w + 2, d: it.d + 2 })].map((q) => { const rid = roomAt(derived, q); return rid ? derived.rooms[rid].ceilingAt.fn(q.x, q.y) : null; }).filter((v) => v !== null);
if (!hs.length) return it;
const h = r1(Math.min(it.h, Math.max(...hs) - base));
return { ...it, h, lage: { ...it.lage, innen: h, d00: h, d10: h, d11: h, d01: h } };
}

export function kaminWand(p, it) {
let best = null;
for (const { w } of wandPolys(p)) {
if (!anliegt(p, it, w)) continue;
const A = p.nodes[w.a]; const B = p.nodes[w.b]; const len = Math.hypot(B.x - A.x, B.y - A.y) || 1; const n = { x: -(B.y - A.y) / len, y: (B.x - A.x) / len };
const off = itemPoly(it).map((q) => (q.x - A.x) * n.x + (q.y - A.y) * n.y);
for (const [side, d] of [['L', Math.max(...off) - w.thick / 2], ['R', -Math.min(...off) - w.thick / 2]]) if (!best || d > best.d) best = { d, side: w.sides?.[side] };
}
return best?.side || null;
}

export function kaminAnWand(p, it, range = DOCK) {
let best = null;
for (const { w } of wandPolys(p)) {
const A = p.nodes[w.a]; const B = p.nodes[w.b]; const len = Math.hypot(B.x - A.x, B.y - A.y) || 1; const ux = (B.x - A.x) / len; const uy = (B.y - A.y) / len;
const t = (it.x - A.x) * ux + (it.y - A.y) * uy; const off = -(it.x - A.x) * uy + (it.y - A.y) * ux;
if (t < -w.thick / 2 || t > len + w.thick / 2) continue;
const ang = (Math.atan2(uy, ux) * 180) / Math.PI; const rot = (((Math.round(((it.rot || 0) - ang) / 90) * 90 + ang) % 360) + 360) % 360;
const quer = Math.abs(Math.round((rot - ang) / 90)) % 2 ? it.w : it.d;
for (const s of [-1, 1]) for (const k of [-1, 1]) {
const d = s * (w.thick / 2 + (k * quer) / 2) - off;
if (Math.abs(d) <= range && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, rot, w, x: it.x - uy * d, y: it.y + ux * d };
}
}
return best && { x: best.x, y: best.y, rot: best.rot, wallId: best.w.id };
}

export function mitWand(p, wid, dx, dy) {
const w = p.walls[wid]; if (!w || w.hidden) return;
const A = p.nodes[w.a]; const B = p.nodes[w.b]; const len = Math.hypot(B.x - A.x, B.y - A.y) || 1; const n = { x: -(B.y - A.y) / len, y: (B.x - A.x) / len };
const d = dx * n.x + dy * n.y;
for (const it of kamine(p)) if (anliegt(p, it, w)) { it.x += n.x * d; it.y += n.y * d; }
}

function imVieleck(A, B, poly) {
let t0 = 0; let t1 = 1; const dx = B.x - A.x; const dy = B.y - A.y;
const s = Math.sign(poly.reduce((v, a, i) => { const b = poly[(i + 1) % poly.length]; return v + a.x * b.y - b.x * a.y; }, 0));
for (let i = 0; i < poly.length; i++) {
const a = poly[i]; const b = poly[(i + 1) % poly.length];
const f0 = s * ((b.x - a.x) * (A.y - a.y) - (b.y - a.y) * (A.x - a.x)); const df = s * ((b.x - a.x) * dy - (b.y - a.y) * dx);
if (Math.abs(df) < 1e-9) { if (f0 < 0) return null; continue; }
const t = -f0 / df; if (df > 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
}
return t1 - t0 > 1e-6 ? [t0, t1] : null;
}

export function freieSeiten(p, it) {
const walls = wandPolys(p); const out = []; const inWand = (q) => walls.some(({ poly }) => pointInPoly(q, poly));
for (const s of kaminSeiten(it)) {
let parts = [[0, s.len]];
for (const { poly } of walls) for (const off of [-0.6, 0.6]) {   // knapp innen: bündig mit der Wandfläche; knapp außen: steht an der Wand
const hit = imVieleck(auf(s, 0, off), auf(s, s.len, off), poly); if (!hit) continue;
const [a, b] = hit.map((t) => t * s.len);
parts = parts.flatMap(([x, y]) => (b <= x || a >= y ? [[x, y]] : [[x, a], [b, y]].filter(([m, n]) => n - m > 0.6)));
}
const ecke = (t) => ![-0.3, 0.3].some((off) => inWand(auf(s, t, off)));   // geht es dahinter in eine Wand, ist es eine Innenecke
for (const [a, b] of parts) out.push({ A: auf(s, a), B: auf(s, b), u: s.u, n: s.n, eckeA: ecke(a - 0.6), eckeB: ecke(b + 0.6) });
}
return out;
}

export function kaminZuege(it) {
const o = optionenVon(it.bau, it.opt); const n = o.zuege; const r = Math.min(o.durchmesser, it.w / n - 8, it.d - 8) / 2;
return Array.from({ length: n }, (_, i) => ({ x: (it.w * (2 * i + 1)) / (2 * n) - it.w / 2, y: 0, r: Math.max(2, r) }));
}

export function drawKamin(ctx, it, s, sel = false) {
const w = it.w * s; const h = it.d * s;
ctx.fillStyle = '#a9a39a'; ctx.strokeStyle = sel ? '#3b6ef6' : '#2e3440'; ctx.lineWidth = sel ? 2.5 : Math.max(1, 1.5 * s);
ctx.fillRect(-w / 2, -h / 2, w, h); ctx.strokeRect(-w / 2, -h / 2, w, h);
ctx.fillStyle = '#fff'; ctx.strokeStyle = '#2e3440'; ctx.lineWidth = Math.max(1, 1.2 * s);
for (const z of kaminZuege(it)) { ctx.beginPath(); ctx.arc(z.x * s, z.y * s, z.r * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
}
