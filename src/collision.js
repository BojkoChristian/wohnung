import { tueren } from './aufschlag.js';
import { lowPurlins } from './pfetten.js';
import { clamp, dot, sub, pointInPoly } from './geom2d.js';
import { leuchteOf } from './furniture-leuchten.js';
import { wallSpot, overTable } from './leuchten.js';
import { nischenTeile, nischenRueck } from './nische.js';
import { leibungTeile, aufBank } from './leibung.js';
import { bauVon } from './engine/moebel.js';
import { isKamin, kamine, kaminSeiten, kaminAnWand } from './kamin.js';
import { isStuetze, rasten } from './stuetze.js';

export const DOCK = 10;          // cm: so nah an einer Wand rastet ein Möbel an
const EPS = 0.01;

const rad = (d) => (d * Math.PI) / 180;

export function itemPoly(it) {
const c = Math.cos(rad(it.rot || 0)); const s = Math.sin(rad(it.rot || 0));
const hw = it.w / 2; const hd = it.d / 2;
return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([lx, ly]) => ({ x: it.x + lx * c - ly * s, y: it.y + lx * s + ly * c }));
}

export function itemPolys(it, walk = false) {
const part = (x0, x1, y0, y1) => {   // Anteile von -0,5 bis 0,5
const c = Math.cos(rad(it.rot || 0)); const s = Math.sin(rad(it.rot || 0)); const lx = ((x0 + x1) / 2) * it.w; const ly = ((y0 + y1) / 2) * it.d;
return itemPoly({ x: it.x + lx * c - ly * s, y: it.y + lx * s + ly * c, w: (x1 - x0) * it.w, d: (y1 - y0) * it.d, rot: it.rot });
};
if (it.lform) return [part(-0.5, 0.5, -0.5, -0.5 + it.lform.back), part(0.5 - it.lform.leg, 0.5, -0.5, 0.5)];
const frei = it.bau?.aussparung && bauVon(it)?.aussparung;
if (frei) {   // Bauplan mit Aussparung (Säule im Schrank): die Grundfläche rundherum
const [x0, y0, x1, y1] = frei.map((v, i) => v / (i % 2 ? it.d : it.w) - 0.5);
return [[-0.5, x0, -0.5, 0.5], [x1, 0.5, -0.5, 0.5], [x0, x1, -0.5, y0], [x0, x1, y1, 0.5]].filter(([a, b, c, d]) => (b - a) * it.w > 0.1 && (d - c) * it.d > 0.1).map((q) => part(...q));
}
const fuss = leuchteOf(it)?.fuss; if (fuss) return [part(...fuss)];   // Bogenleuchte: nur der Fuß steht im Weg
if (walk && it.gang) return [part(-0.5, 0.5, -0.5, it.gang / it.d - 0.5)];   // nur der Teil an der Rückwand
if (walk && it.leaves && !it.bau) {   // Schranktüren eines Bauplan-Möbels sind kein Durchgang
const auf = tueren(it).map((l) => [l.at, l.at + l.len].sort((a, b) => a - b)).sort((a, b) => a[0] - b[0]); const fest = []; let x = -0.5;
for (const [a, b] of auf) { fest.push([x, a]); x = Math.max(x, b); }
return [...fest, [x, 0.5]].filter(([a, b]) => (b - a) * it.w > 8).map(([a, b]) => part(a, b, -0.5, 0.5));
}
return [itemPoly(it)];
}

export const istBauteil = (it) => !!it?.bau?.bauteil;
export const istEinbau = (it) => it?.bau?.bauteil === 'einbau';
export const istFest = (it) => !!(it && (it.fix ?? istBauteil(it)));

const isLoose = (it) => { const s = leuchteOf(it); return !!s && s.ort !== 'boden'; };

export function itemSolid(it) {
const z0 = it.y0 || 0; const z1 = z0 + (it.h || 0);
if (it.walk) return null;              // Podeste und Treppen sind begehbar (levels.js)
if (istEinbau(it)) return null;        // steckt in Wand und Podest, darüber steht alles wie sonst
if (it.h <= 3) return null;           // Teppich o. Ä.
if (isLoose(it)) return null;
if (it.light && z0 >= 180) return null; // Decken- und hohe Wandleuchten
return { z0, z1 };
}

const schwebtUeber = (w, z1) => (w.z0 || 0) >= z1 - 0.5;
function gehtInSchwebende(p, w, nid, z1) {
const N = p.nodes[nid]; const F = p.nodes[w.a === nid ? w.b : w.a]; const l = Math.hypot(F.x - N.x, F.y - N.y) || 1;
return Object.values(p.walls).some((q) => {
if (q === w || q.hidden || (q.a !== nid && q.b !== nid) || !schwebtUeber(q, z1)) return false;
const G = p.nodes[q.a === nid ? q.b : q.a]; return !!G && ((F.x - N.x) * (G.x - N.x) + (F.y - N.y) * (G.y - N.y)) / (l * (Math.hypot(G.x - N.x, G.y - N.y) || 1)) < -0.99;
});
}

function wandEnden(p, w, z1 = 0) {
const h = (w.thick || p.meta?.thick || 12) / 2;
return [w.a, w.b].map((nid) => (z1 && gehtInSchwebende(p, w, nid, z1) ? 0 : h));
}

export function wallPoly(p, w, z1 = 0) {
const A = p.nodes[w.a]; const B = p.nodes[w.b];
const len = Math.hypot(B.x - A.x, B.y - A.y) || 1;
const ux = (B.x - A.x) / len; const uy = (B.y - A.y) / len;
const h = (w.thick || p.meta?.thick || 12) / 2;
const [ha, hb] = wandEnden(p, w, z1);
const a = { x: A.x - ux * ha, y: A.y - uy * ha }; const b = { x: B.x + ux * hb, y: B.y + uy * hb };
return [{ x: a.x - uy * h, y: a.y + ux * h }, { x: b.x - uy * h, y: b.y + ux * h }, { x: b.x + uy * h, y: b.y - ux * h }, { x: a.x + uy * h, y: a.y - ux * h }];
}

const axes = (poly) => poly.map((a, i) => { const b = poly[(i + 1) % poly.length]; const e = sub(b, a); const l = Math.hypot(e.x, e.y) || 1; return { x: -e.y / l, y: e.x / l }; });
const proj = (poly, ax) => { let lo = Infinity; let hi = -Infinity; for (const q of poly) { const v = dot(q, ax); if (v < lo) lo = v; if (v > hi) hi = v; } return [lo, hi]; };

export function mtv(A, B) {
let best = null;
for (const ax of [...axes(A), ...axes(B)]) {
const [a0, a1] = proj(A, ax); const [b0, b1] = proj(B, ax);
const o = Math.min(a1, b1) - Math.max(a0, b0);
if (o <= EPS) return null;
if (!best || o < best.o) {
const ca = (a0 + a1) / 2; const cb = (b0 + b1) / 2;
best = { o, x: ax.x * (ca < cb ? -1 : 1), y: ax.y * (ca < cb ? -1 : 1) };
}
}
return { x: best.x * best.o, y: best.y * best.o };
}

const wallTop = (p) => p.meta?.height || 250;

export function obstaclesFor(p, it, skipId) {
const z = itemSolid(it); const out = [];
if (istBauteil(it)) return out;   // Teil des Baus steht, wo es steht (Kamin in der Wand, Säule im Schrank); die anderen weichen ihm aus
if (isLoose(it)) { const z1 = (it.y0 || 0) + (it.h || 0); return Object.values(p.walls).filter((w) => !w.hidden && !(w.height > 0 && w.height <= (it.y0 || 0)) && !schwebtUeber(w, z1) && p.nodes[w.a] && p.nodes[w.b]).map((w) => ({ poly: wallPoly(p, w, z1), wall: w })); }   // nur nicht in die Wand
if (!z) return out;
if (z0Below(z, wallTop(p))) for (const w of Object.values(p.walls)) if (!w.hidden && !(it.onWall && w.height > 0) && !schwebtUeber(w, z.z1) && p.nodes[w.a] && p.nodes[w.b]) for (const poly of leibungTeile(p, w, it, z, wandEnden(p, w, z.z1)) || nischenTeile(p, w, it, z, wandEnden(p, w, z.z1)) || [wallPoly(p, w, z.z1)]) out.push({ poly, wall: w });   // onWall: steht über einer niedrigen Wand; in eine Nische darf es hinein
for (const o of Object.values(p.items)) {
if (o.id === skipId || o.id === it.id) continue;
const oz = itemSolid(o);
if (oz && oz.z0 < z.z1 - 0.5 && z.z0 < oz.z1 - 0.5) for (const poly of itemPolys(o)) out.push({ poly, item: o });
}
for (const q of lowPurlins(p)) if (z.z1 > q.clear + 0.5) out.push({ poly: q.poly, purlin: true });   // Pfette mit weniger als 2 m darunter
return out;
}
const z0Below = (z, top) => z.z0 < top - 5;

export function resolveItem(p, it) {
if (leuchteOf(it)?.ort === 'wand') return { x: it.x, y: it.y };   // hängt schon an ihrer Wand
const obs = obstaclesFor(p, it); const fuss = !!leuchteOf(it)?.fuss;
const body = (o, ob) => (fuss && ob.wall ? [itemPoly(o)] : itemPolys(o));   // Bogenleuchte: über das Sofa ja, durch die Wand nein
const cur = { ...it };
for (let pass = 0; pass < 12; pass++) {
let moved = false;
for (const ob of obs) for (let k = 0; k < body(cur, ob).length; k++) {
const m = mtv(body(cur, ob)[k], ob.poly);
if (m) { cur.x += m.x; cur.y += m.y; moved = true; }
}
if (!moved) return { x: cur.x, y: cur.y };
}
return obs.some((ob) => body(cur, ob).some((q) => mtv(q, ob.poly))) ? null : { x: cur.x, y: cur.y };
}

export const STUFE = 60;        // cm: Wände bis zu dieser Höhe sind Kanten, auf denen Bauteile mit `onWall` stehen
const RASTEN = 12;              // cm: so nah rasten die Enden ein
export function kanteFor(p, it, reach = 30) {
let best = null;
for (const w of Object.values(p.walls)) {
const A = p.nodes[w.a]; const B = p.nodes[w.b]; if (!A || !B || !(w.hidden || (w.height > 0 && w.height <= STUFE))) continue;
const len = Math.hypot(B.x - A.x, B.y - A.y) || 1; const ux = (B.x - A.x) / len; const uy = (B.y - A.y) / len;
const t = (it.x - A.x) * ux + (it.y - A.y) * uy; const off = -(it.x - A.x) * uy + (it.y - A.y) * ux; const th = w.hidden ? 0 : (w.thick || 12) / 2;
if (t < -it.w / 4 || t > len + it.w / 4 || Math.abs(off) > reach + it.d / 2) continue;
const m = Math.abs(off) + Math.max(0, -t, t - len); if (!best || m < best.m) best = { m, w, A, ux, uy, len, th, t, off };
}
return best;
}
export function rastpunkte(p, it, k) {
const out = []; const band = Math.max(it.d / 2, k.th) + 2;
const add = (poly, weit = 0) => { const T = poly.map((q) => (q.x - k.A.x) * k.ux + (q.y - k.A.y) * k.uy); const O = poly.map((q) => -(q.x - k.A.x) * k.uy + (q.y - k.A.y) * k.ux); if (Math.min(...O) < band + weit && Math.max(...O) > -band - weit) out.push(Math.min(...T), Math.max(...T)); };
for (const w of Object.values(p.walls)) if (!w.hidden && !(w.height > 0 && w.height <= STUFE) && p.nodes[w.a] && p.nodes[w.b]) add(wallPoly(p, w));
for (const o of Object.values(p.items)) if (o.id !== it.id && (o.onWall || o.walk === 'stair')) add(itemPoly(o), o.walk ? 40 : 0);
return out;
}
export function anKante(p, it) {
const k = kanteFor(p, it); if (!k) return null;
const ang = (Math.atan2(k.uy, k.ux) * 180) / Math.PI; const rot = (((Math.round(((it.rot || 0) - ang) / 180) * 180 + ang) % 360) + 360) % 360;
const off = it.d <= 2 * k.th + 6 ? 0 : (k.off < 0 ? -1 : 1) * (it.d / 2 - k.th); let best = null;
for (const r of rastpunkte(p, it, k)) for (const s of [-1, 1]) { const dt = r - (k.t + (s * it.w) / 2); if (Math.abs(dt) <= RASTEN && (!best || Math.abs(dt) < Math.abs(best))) best = dt; }
const t = k.t + (best || 0);
return { x: k.A.x + k.ux * t - k.uy * off, y: k.A.y + k.uy * t + k.ux * off, rot, wallId: k.w.id };
}
export function laengeZiehen(p, it, end, P, { frei = false, min = 20 } = {}) {
const c = Math.cos(rad(it.rot || 0)); const s = Math.sin(rad(it.rot || 0)); const F = { x: it.x - (end * it.w * c) / 2, y: it.y - (end * it.w * s) / 2 };
let w = end * ((P.x - F.x) * c + (P.y - F.y) * s); if (!frei) w = Math.round(w / 5) * 5; const k = !frei && kanteFor(p, it);
if (k) { const f = (F.x - k.A.x) * k.ux + (F.y - k.A.y) * k.uy; const dir = end * (c * k.ux + s * k.uy) > 0 ? 1 : -1; const roh = end * ((P.x - F.x) * c + (P.y - F.y) * s); let b = null; for (const r of rastpunkte(p, it, k)) { const q = (r - f) * dir; if (q >= min && Math.abs(q - roh) <= RASTEN && (b === null || Math.abs(q - roh) < Math.abs(b - roh))) b = q; } if (b !== null) w = b; }
w = Math.max(min, w); const q = { ...it, w, x: F.x + (end * w * c) / 2, y: F.y + (end * w * s) / 2 };
const eng = (i) => obstaclesFor(p, i).reduce((m, ob) => itemPolys(i).reduce((n, a) => { const v = mtv(a, ob.poly); return v ? Math.max(n, Math.hypot(v.x, v.y)) : n; }, m), 0);
if (w > it.w && eng(q) > Math.max(0.5, eng(it))) return null;
return { x: q.x, y: q.y, w };
}

export function dockItem(p, it, range = DOCK) {
if (!itemSolid(it)) return null;
if (isKamin(it)) return kaminAnWand(p, it, range);
if (istBauteil(it)) return null;   // fixierte Säule: bleibt, wo sie gemessen ist; freie rasten in placeItem ein
if (it.onWall) { const k = anKante(p, it); const r = k && resolveItem(p, { ...it, ...k }); if (r) return { ...k, x: r.x, y: r.y }; }
const z = itemSolid(it);
if (!z0Below(z, wallTop(p))) return null;
let best = null;
for (const w of Object.values(p.walls)) {
const A = p.nodes[w.a]; const B = p.nodes[w.b];
if (!A || !B || w.hidden || (it.onWall && w.height > 0) || schwebtUeber(w, z.z1)) continue;   // unter einer schwebenden Wand hindurch: nichts zum Andocken
const len = Math.hypot(B.x - A.x, B.y - A.y) || 1;
const ux = (B.x - A.x) / len; const uy = (B.y - A.y) / len;
const half = (w.thick || p.meta?.thick || 12) / 2;
const wallAng = (Math.atan2(uy, ux) * 180) / Math.PI;
const rot = (((Math.round(((it.rot || 0) - wallAng) / 90) * 90 + wallAng) % 360) + 360) % 360;
const q = { ...it, rot };
const t = (it.x - A.x) * ux + (it.y - A.y) * uy;
if (t < -it.w || t > len + it.w) continue;
if ((t < 0 && gehtInSchwebende(p, w, w.a, z.z1)) || (t > len && gehtInSchwebende(p, w, w.b, z.z1))) continue;   // das Möbel steht neben der schwebenden Fortsetzung, nicht neben dieser Wand
const off = -(it.x - A.x) * uy + (it.y - A.y) * ux;      // Seite der Wand: >0 links
const side = off >= 0 ? 1 : -1;
const nx = -uy * side; const ny = ux * side;
const c = Math.cos(rad(rot)); const s = Math.sin(rad(rot));
const ext = Math.abs(nx * c + ny * s) * (it.w / 2) + Math.abs(-nx * s + ny * c) * (it.d / 2);
const gap = Math.abs(off) - (half - nischenRueck(p, w, q, side, z)) - ext;   // in einer Nische bis an deren Rückwand
if (gap > range || gap < -ext) continue;               // zu weit weg oder Mitte hinter der Wandmitte
if (!best || gap < best.gap) best = { gap, w, nx, ny, rot };
}
for (const k of kamine(p)) for (const s of kaminSeiten(k)) {   // an einen Kamin wie an eine Wand
const ang = (Math.atan2(s.u.y, s.u.x) * 180) / Math.PI; const rot = (((Math.round(((it.rot || 0) - ang) / 90) * 90 + ang) % 360) + 360) % 360;
const c = Math.cos(rad(rot)); const sn = Math.sin(rad(rot));
const halb = (v) => Math.abs(v.x * c + v.y * sn) * (it.w / 2) + Math.abs(-v.x * sn + v.y * c) * (it.d / 2);
const t = (it.x - s.A.x) * s.u.x + (it.y - s.A.y) * s.u.y; const off = (it.x - s.A.x) * s.n.x + (it.y - s.A.y) * s.n.y;
const gap = off - halb(s.n);
if (t + halb(s.u) < 1 || t - halb(s.u) > s.len - 1 || gap > range || off < 0) continue;
if (!best || gap < best.gap) best = { gap, w: null, nx: s.n.x, ny: s.n.y, rot };
}
if (!best) return null;
const moved = { ...it, rot: best.rot, x: it.x - best.nx * best.gap, y: it.y - best.ny * best.gap };
const r = resolveItem(p, moved);
if (!r) return null;
return { x: r.x, y: r.y, rot: best.rot, wallId: best.w?.id };
}

const stehtFrei = (p, it) => { const z0 = it.y0; const z1 = z0 + it.h; return !Object.values(p.items).some((o) => { if (o.id === it.id || o.walk) return false; const a = o.y0 || 0; return a < z1 - 0.5 && z0 < a + o.h - 0.5 && itemPolys(o).some((q) => mtv(itemPoly(it), q)); }); };

export function placeItem(p, it, { dock = true } = {}) {
if (isStuetze(it) && !istFest(it)) return rasten(p, it, { frei: !dock });   // unter Pfette, an Wand und Ecke
const bank = aufBank(p, it, { art: leuchteOf(it)?.ort, frei: (q) => stehtFrei(p, q) }); if (bank) return bank;   // tiefe Fensterbank: Höhe von selbst
if (it.bank) { const r = placeItem(p, { ...it, bank: undefined, y0: 0 }, { dock }); return r && { ...r, y0: 0, bank: undefined }; }   // herunter von der Fensterbank
let cur = { ...it };
if (dock && leuchteOf(it)?.ort === 'wand') { const s = wallSpot(p, it); return s && { x: s.x, y: s.y, rot: s.rot }; }
if (dock) { const t = overTable(p, it); if (t) return t; }
if (dock) { const d = dockItem(p, cur); if (d) cur = { ...cur, x: d.x, y: d.y, rot: d.rot }; }
const r = resolveItem(p, cur);
return r ? { x: r.x, y: r.y, rot: cur.rot } : null;
}

function nearestOnPoly(poly, P) {
let best = null;
for (let i = 0; i < poly.length; i++) {
const a = poly[i]; const b = poly[(i + 1) % poly.length];
const e = sub(b, a); const l2 = dot(e, e) || 1;
const t = clamp(dot(sub(P, a), e) / l2, 0, 1);
const Q = { x: a.x + e.x * t, y: a.y + e.y * t };
const d = Math.hypot(P.x - Q.x, P.y - Q.y);
if (!best || d < best.d) best = { Q, d };
}
return { ...best, inside: pointInPoly(P, poly) };
}
const pushOutCircle = (poly, P, r) => {
const n = nearestOnPoly(poly, P);
if (n.inside) { const dx = n.Q.x - P.x; const dy = n.Q.y - P.y; const l = Math.hypot(dx, dy) || 1; return { x: P.x + (dx / l) * (n.d + r), y: P.y + (dy / l) * (n.d + r) }; }
if (n.d >= r) return null;
const dx = P.x - n.Q.x; const dy = P.y - n.Q.y; const l = Math.hypot(dx, dy) || 1;
return { x: n.Q.x + (dx / l) * r, y: n.Q.y + (dy / l) * r };
};

export function collideCircle(p, P, r = 22, zLo = 20, zHi = 160) {
if (!p) return P;
let cur = { x: P.x, y: P.y };
for (let pass = 0; pass < 3; pass++) {
let moved = false;
if (zLo < wallTop(p)) {
for (const w of Object.values(p.walls)) {
const A = p.nodes[w.a]; const B = p.nodes[w.b];
if (!A || !B || w.hidden) continue;
if ((w.z0 || 0) >= zHi || (w.height > 0 && w.height <= zLo)) continue;     // schwebende oder sehr niedrige Wand: man geht darunter/darüber
const len = Math.hypot(B.x - A.x, B.y - A.y) || 1;
const ux = (B.x - A.x) / len; const uy = (B.y - A.y) / len;
const t = (cur.x - A.x) * ux + (cur.y - A.y) * uy;
const off = -(cur.x - A.x) * uy + (cur.y - A.y) * ux;
const tc = clamp(t, 0, len);
const d = Math.hypot(t - tc, off);
const R = (w.thick || 12) / 2 + r;
if (d >= R) continue;
const passable = Object.values(p.openings).some((o) => o.wallId === w.id && (o.kind === 'open' || (o.kind === 'door' && zHi < (o.height || 201))) && t > o.pos - 8 && t < o.pos + o.width + 8 && Math.abs(off) < R + 1);
if (passable) continue;
const nx = d < 1e-6 ? -uy : (-uy * off + ux * (t - tc)) / d; const ny = d < 1e-6 ? ux : (ux * off + uy * (t - tc)) / d;
cur = { x: cur.x + nx * (R - d), y: cur.y + ny * (R - d) }; moved = true;
}
}
for (const q of lowPurlins(p)) if (q.clear > zLo && q.clear < zHi + 20) { const n = pushOutCircle(q.poly, cur, r); if (n) { cur = n; moved = true; } }   // niedrige Pfette: Kopf
for (const it of Object.values(p.items || {})) {
const z = itemSolid(it);
if (!z || z.z1 <= zLo || z.z0 >= zHi) continue;
for (const poly of itemPolys(it, true)) { const n = pushOutCircle(poly, cur, r); if (n) { cur = n; moved = true; } }
}
if (!moved) break;
}
return cur;
}
