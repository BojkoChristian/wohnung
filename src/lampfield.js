import { isGlazed, wallLen } from './model.js';
import { itemLamps, lumenOf, kelvinOf, kelvinToRgb } from './lighting.js';
import { itemBase } from './levels.js';
import { elecPlace, isCeiling, isLamp } from './elec.js';
import { roomAt, ceilingAt, wallZ, wallTopAt } from './rooms.js';
import { stripLamps } from './lichtband.js';
import { gapLamps } from './spalt.js';
import { trichterLampen, ort, lage, rand, trichterFlaechen, bankWerk, BANK_VOR } from './leibung.js';

export const MAX_LAMPS = 64;     // Lichtquellen; mehr verkraftet auch ein großes Haus selten, die schwächsten entfallen
export const ROW = 1024;         // Winkelschritte je Leuchte
const CEIL_GAP = 8;              // cm: Lichtquelle eines Deckenauslasses unter der Decke

export function allLamps(p, derived) {
const out = [];
for (const it of Object.values(p.items || {})) {
if (!it.light || it.on === false) continue; const rid = roomAt(derived, it);
for (const s of itemLamps(it, itemBase(p, derived, it), it.kipp && rid ? derived.rooms[rid].ceilingAt.faceAt(it) : null)) out.push({ id: it.id, rid, ...s });
}
out.push(...stripLamps(p, derived), ...gapLamps(p, derived), ...trichterLampen(derived));
const round = { art: 'rund', dir: [0, -1, 0], strahl: 60, half: [0, 0] };
for (const e of Object.values(p.elec || {})) {
if (!isLamp(e) || e.on === false) continue;
const light = { id: e.id, lumen: lumenOf(e), kelvin: kelvinOf(e), ...round };
if (isCeiling(e)) { const rid = roomAt(derived, e); out.push({ ...light, rid, x: e.x, y: (rid ? ceilingAt(derived, rid, e.x, e.y) : 250) - CEIL_GAP, z: e.y }); continue; }
if (!p.walls[e.wallId]) continue;
const pl = elecPlace(p, e); const x = pl.x + pl.n.x * 10; const z = pl.y + pl.n.y * 10;
out.push({ ...light, rid: roomAt(derived, { x, y: z }), x, y: e.y + wallZ(derived, p.walls[e.wallId]).open, z });
}
return out.length > MAX_LAMPS ? out.sort((a, b) => b.lumen - a.lumen).slice(0, MAX_LAMPS) : out;
}

export function blockers(p, derived) {
const out = [];
for (const w of Object.values(p.walls)) {
if (w.hidden) continue;
const A = p.nodes[w.a]; const B = p.nodes[w.b]; const len = wallLen(p, w); if (len < 0.5) continue;
const ux = (B.x - A.x) / len; const uy = (B.y - A.y) / len; const { L, R } = derived.wallSides[w.id] || {}; const { open } = wallZ(derived, w);
const add = (t0, t1, free) => { if (t1 - t0 > 0.1) out.push({ ax: A.x + ux * t0, ay: A.y + uy * t0, bx: A.x + ux * t1, by: A.y + uy * t1, free }); };
const lintel = (x, y) => (L && R ? Math.min(ceilingAt(derived, L, x, y), ceilingAt(derived, R, x, y)) : Infinity);
const top = w.height > 0 ? open + w.height : null; const foot = w.z0 > 0 ? open + w.z0 : null;
const wall = top === null && foot === null ? null : (x, y, h) => (foot !== null && (h < foot || top === null) ? [-Infinity, foot] : [top, lintel(x, y)]);
let at = 0;
for (const o of Object.values(p.openings).filter((q) => q.wallId === w.id && q.kind !== 'niche').sort((a, b) => a.pos - b.pos)) {   // Nischen lassen kein Licht durch
const g = derived.leibungen?.[o.id]; if (g) { add(at, g.pos - g.sl, wall); out.push(...trichterBlocker(g, L && R)); at = Math.max(at, g.pos + g.W + g.sr); continue; }
const t0 = Math.max(at, o.pos); const t1 = Math.min(len, o.pos + o.width); if (t1 <= t0) continue;
let free = null;   // Türen gelten als geschlossen, durch Außenfenster fällt das Licht ins Freie
if (o.kind === 'open') free = (x, y) => [-Infinity, Math.min(lintel(x, y), top ?? Infinity)];
else if (isGlazed(o) && L && R) { const sill = open + (o.kind === 'door' ? 0 : o.sill); const m = (t0 + t1) / 2; const head = Math.min(sill + o.height, wallTopAt(p, derived, w, m) - 3); free = () => [sill, head]; }
add(at, t0 - (free ? 1.5 : 0), wall); add(t0, t1, free); at = t1 + (free ? 1.5 : 0);   // Kanten offener Durchgänge etwas zurücknehmen: ihre Laibung bekommt Licht
}
add(at, len, wall);
}
return out;
}

function trichterBlocker(g, zimmer) {
const L = g.pos; const R = g.pos + g.W; const l = L - g.sl; const r = R + g.sr; const weg = 2.5; const tor = 1.5; const kante = -(bankWerk(g.bank) ? BANK_VOR : 0) - 0.4;   // Vorderkante der Fensterbank, sie wirft den Schatten des Spots
const s = (t0, n0, t1, n1, free) => { const a = ort(g, t0, n0); const b = ort(g, t1, n1); return { ax: a.x, ay: a.y, bx: b.x, by: b.y, free }; };
const an = Math.min(6, g.D / 2); const [la, ra] = rand(g, an);   // erst ein Stück hinter der Wandfläche, sonst nähme streifendes Licht der Wand daneben etwas weg
return [s(la - weg, an, L - weg, g.D + weg), s(ra + weg, an, R + weg, g.D + weg), s(L - weg, g.D + weg, R + weg, g.D + weg, zimmer ? () => [g.oz + g.sill, g.oz + g.head] : undefined),
{ ...s(l - weg, tor, r + weg, tor, () => [g.oz + g.sill - 0.5, g.oz + g.hi + 0.5]), tor: true },
{ ...s(l - weg, kante, r + weg, kante, () => [g.oz + g.sill, g.oz + g.hi + 3]), tor: true, fuer: (x, y) => lage(g, { x, y }).n > 0 }];
}
export function trichterGlow(g, raum, lamps, color = (k) => lampColor(k)) {
const a = trichterFlaechen(g); const m2 = (a.leibung + a.bank + a.loch) / 1e4;
return raum.map((v, k) => 0.85 * v + lamps.filter((l) => l.trichter?.id === g.id).reduce((s, l) => s + (l.lumen * REFLECT * NISCHE * color(l.kelvin)[k]) / m2, 0));
}
const NISCHE = 0.35;   // so viel davon bleibt sichtbar: Die helle Fensterbank zeigt schon das direkte Licht

export function wallRow(list, x, y, h, out = new Float32Array(ROW * 8)) {
const near = new Float32Array(ROW);   // 1 / Abstand der nächsten dichten Wand
const part = [];                      // Durchlässe: [Winkelschritt, 1 / Abstand, größte, kleinste Steigung]
const f = ROW / (2 * Math.PI);
for (const s of list) {
if (s.fuer && !s.fuer(x, y)) continue;   // gilt nur für bestimmte Leuchten
const ax = s.ax - x; const ay = s.ay - y; const ex = s.bx - s.ax; const ey = s.by - s.ay; const c = ax * ey - ay * ex; if (Math.abs(c) < 1e-6) continue;
let a0 = Math.atan2(ay, ax); let da = Math.atan2(s.by - y, s.bx - x) - a0; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
if (da < 0) { a0 += da; da = -da; }
const i0 = Math.ceil((a0 + Math.PI) * f - 0.5 - 1e-6); const i1 = Math.floor((a0 + da + Math.PI) * f - 0.5 + 1e-6);
for (let k = i0; k <= i1; k++) {
const i = ((k % ROW) + ROW) % ROW; const phi = (i + 0.5) / f - Math.PI; const ux = Math.cos(phi); const uy = Math.sin(phi);
const inv = ((ux * ey - uy * ex) / c) * 100; if (inv <= 0) continue;
if (!s.free) { if (inv > near[i]) near[i] = inv; continue; }
const d = 100 / inv; const [lo, hi] = s.free(x + ux * d, y + uy * d, h);
part.push([i, inv, ...[hi, lo].map((v) => Math.min(STEEP, Math.max(-STEEP, ((v - h) / 100) * inv))), s.tor]);
}
}
for (let i = 0; i < ROW; i++) out.set([near[i], 0, STEEP, -STEEP], i * 4);
for (let i = 0; i < ROW; i++) out.set([0, 0, STEEP, -STEEP], (ROW + i) * 4);
const nische = new Set();   // Winkel, in denen die zweite Zeile einer Fensternische gehört
for (const [i, inv, hi, lo, tor] of part.sort((a, b) => b[1] - a[1])) {   // die nächste zuerst
if (inv <= near[i]) continue;   // hinter einer dichten Wand
if (!out[i * 4 + 1]) { out.set([near[i], inv, hi, lo], i * 4); continue; }
const o = (ROW + i) * 4; if (out[o + 1] && (tor || nische.has(i))) continue;   // Fensternische und weitere Durchlässe nicht mischen: Die Grenze gälte sonst schon ab dem zweiten, z. B. für die Wand ringsum
if (tor) nische.add(i);
out[o + 1] = Math.max(out[o + 1], inv); out[o + 2] = Math.min(out[o + 2], hi); out[o + 3] = Math.max(out[o + 3], lo);
}
return out;
}
export const STEEP = 100;

export function reach(row, x, y, far = 1600) {
const b = [x, y, x, y];
for (let i = 0; i < ROW; i++) {
const d = Math.min(far, row[i * 4] ? 100 / row[i * 4] : far) + 15; const phi = ((i + 0.5) / ROW) * 2 * Math.PI - Math.PI; const px = x + Math.cos(phi) * d; const py = y + Math.sin(phi) * d;
b[0] = Math.min(b[0], px); b[1] = Math.min(b[1], py); b[2] = Math.max(b[2], px); b[3] = Math.max(b[3], py);
}
return b;
}

export const EDGE_STEP = 0.8;    // Winkelschritte: so weit links und rechts vom Punkt wird geprüft (weicher Rand)
export const SOFT_EDGE = 0.006;  // Steigung: so weich endet das Licht über und unter Durchlässen, etwa ein Winkelschritt
export const SOFT_WALL = 0.005;  // Anteil des Abstands, über den das Licht hinter einer Wandachse ausläuft: kleiner als jede halbe Wand, größer als die Rundung der Textur
export const SAME_WALL = 0.1;    // Unterschied der Abstände, bis zu dem zwei benachbarte Winkel dieselbe Wand sehen
export const LIFT = 0.035;       // m: so weit vor der Fläche wird geprüft, der hintere Flügel eines Schiebefensters liegt 3 cm hinter der Achse …
export const LIFT_FAR = 0.006;   // … und je Meter Abstand mehr: EDGE_STEP Winkelschritte sind 0.005

export function sight(row, dx, dy, dz, nx = 0, nz = 0) {
const past = ([, y, hi, lo], inv, tan) => (inv >= y ? 1 : Math.max(clamp01(1 + (inv / y - 1) / SOFT_WALL), clamp01(1 + (hi - tan) / SOFT_EDGE) * clamp01(1 + (tan - lo) / SOFT_EDGE)));
const at = (x, z, step) => { const k = (Math.atan2(z, x) / (2 * Math.PI) + 0.5) * ROW + step - 0.5; const i = Math.floor(k); return { f: k - i, q: [i, i + 1].map((v) => (v + ROW) % ROW) }; };
const texel = (i, line) => Array.from(row.slice((line * ROW + i) * 4, (line * ROW + i) * 4 + 4)); const mix = (a, b, f) => a.map((v, k) => v + (b[k] - v) * f);
const lift = LIFT * 100 + LIFT_FAR * Math.hypot(dx, dz); const x = dx + nx * lift; const z = dz + nz * lift; const inv = 100 / Math.max(1, Math.hypot(x, z)); const tan = (dy / 100) * inv;
let sum = 0;
for (const step of [-EDGE_STEP, EDGE_STEP]) {
const g = at(x, z, step); const [wall] = mix([row[g.q[0] * 4]], [row[g.q[1] * 4]], g.f);
let light = 0.5 * clamp01(1 + (inv / Math.max(wall, 1e-4) - 1) / SOFT_WALL);   // dichte Wand
for (const line of [0, 1]) {
const [a, b] = g.q.map((i) => texel(i, line)); const top = Math.max(a[1], b[1]);
light *= Math.abs(a[1] - b[1]) < SAME_WALL * top ? past(mix(a, b, g.f), inv, tan) : past(a, inv, tan) * (1 - g.f) + past(b, inv, tan) * g.f;
}
sum += light;
}
return sum;
}
const clamp01 = (v) => Math.min(1, Math.max(0, v));
export const reaches = (...args) => sight(...args) >= 0.5;

function roomSizes(derived) {
const group = {}; const size = {};
for (const [id, d] of Object.entries(derived.rooms)) {
const g = [...(d.open || [id])].sort()[0]; group[id] = g; let round = 0; d.inner.forEach((q, i) => { const n = d.inner[(i + 1) % d.inner.length]; round += Math.hypot(n.x - q.x, n.y - q.y) / 100; });
size[g] = (size[g] || 0) + 2 * d.area + round * 2.5;
}
return { group, size };
}

export function eyeGain(derived, lamps, { from, power }) {
const { group, size } = roomSizes(derived); const sum = {}; const one = {};
for (const l of lamps) {
const g = group[l.rid]; if (!g) continue;
const e = (l.lumen * (l.flood ?? (l.art === 'rund' ? 1 : 0.33))) / size[g];   // gebündeltes Licht trifft Tisch und Boden, nicht die hellen Wände
sum[g] = (sum[g] || 0) + e; const own = `${g}|${l.id}`; one[own] = (one[own] || 0) + e; one[g] = Math.max(one[g] || 0, one[own]);
}
return lamps.map((l) => {
const g = group[l.rid]; const e = sum[g] || 0; const share = (one[g] || 0) / (e || 1);   // Anteil der hellsten Leuchte, Teillichter mit derselben id zählen zusammen
const limit = from * (0.4 + 1.6 * share);
const dial = l.dial ?? 1; const x = e / limit; if (x <= 1) return dial;
const own = power + (0.5 - power) * share ** 2;   // Allein im Raum soll „Helligkeit“ deutlich wirken, ab dem Dreifachen (langes Lichtband) bremst es wie bei vielen
return (dial * Math.min(x, 3) ** own * Math.max(1, x / 3) ** power) / x;
});
}

const REFLECT = 0.45;   // wie viel vom Licht im Raum als Streulicht bleibt
export function roomGlow(p, derived, lamps, color = (k) => lampColor(k)) {
const { group, size } = roomSizes(derived); const glow = Object.fromEntries(Object.keys(size).map((g) => [g, [0, 0, 0]]));
for (const l of lamps) { const g = group[l.rid]; if (!g) continue; const c = color(l.kelvin); for (let k = 0; k < 3; k++) glow[g][k] += (l.lumen * REFLECT * c[k]) / size[g]; }
const gaps = [];   // [Raum, Raum, offene Fläche in m²]
for (const w of Object.values(p.walls)) {
const { L, R } = derived.wallSides[w.id] || {}; if (!L || !R || w.hidden || group[L] === group[R]) continue;
let m2 = w.height > 0 ? (wallLen(p, w) * Math.max(0, wallTopAt(p, derived, w, wallLen(p, w) / 2) - wallZ(derived, w).open - w.height)) / 1e4 : 0;
for (const o of Object.values(p.openings)) if (o.wallId === w.id && (o.kind === 'open' || isGlazed(o))) m2 += (o.width * Math.min(o.height || 220, 250)) / 1e4;
if (m2 > 0) gaps.push([group[L], group[R], m2]);
}
const add = {};
for (const [a, b, m2] of gaps) for (const [from, to] of [[a, b], [b, a]]) { add[to] = add[to] || [0, 0, 0]; for (let k = 0; k < 3; k++) add[to][k] += Math.min(1, (m2 * 1.5) / size[to]) * glow[from][k]; }
for (const [g, v] of Object.entries(add)) for (let k = 0; k < 3; k++) glow[g][k] += v[k];
return Object.fromEntries(Object.keys(derived.rooms).map((id) => [id, glow[group[id]]]));
}

export function lampColor(kelvin) {
const [r, , b] = kelvinToRgb(kelvin).map((v) => (v / 255) ** 2.2); const keep = 0.48 * Math.min(1, Math.max(0.2, (5200 - kelvin) / 2400)); const blue = 1 - keep * (1 - Math.min(1, b / r));   // neutralweiß (4000 K) wirkt fast weiß
return b > r ? [r / b, (r / b) ** 0.5, 1] : [1, blue ** 0.4, blue];
}
