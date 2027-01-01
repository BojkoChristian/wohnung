import { dist } from './geom2d.js';
import { wallLen } from './model.js';
import { ceilingAt, floorZ, wallZ } from './rooms.js';
import { faceRoom } from './surfaces.js';
import { elecSummary } from './elec.js';
import { ceilingSteps } from './dividers.js';
import { skyGroups, skyGroupText } from './skylights.js';
import { stripSum, STRIP_NAME } from './lichtband.js';
import { clearance } from './roofplan.js';
import { sockelLength } from './sockel.js';
import { normSockel } from './ausbau.js';
import { mengenName } from './stuetze.js';
import { trichterFlaechen, bankWerk, bankName } from './leibung.js';

const N = 24;   // Stützstellen je Wandseite (Dachschrägen)

function wallSideArea(len, topAt, cap, openings, lo, dz) {
let tot = 0;
for (let i = 0; i < N; i++) {
const t = ((i + 0.5) / N) * len;
tot += Math.max(0, Math.min(topAt(t), cap) - lo) * (len / N);
}
let hole = 0;
for (const o of openings) {
const h0 = dz + (o.kind === 'door' || o.kind === 'open' ? 0 : o.sill);
const top = Math.min(o.kind === 'open' ? o.top : h0 + o.height, topAt(o.pos + o.width / 2));
hole += o.width * Math.max(0, Math.min(top, cap) - Math.max(h0, lo));
}
return Math.max(0, tot - hole);
}

export function computeQuantities(p, derived) {
const waste = (p.meta.waste ?? 10) / 100;
const rooms = [];
const floor = new Map();    // Material -> m²
const paint = new Map();    // Wandmaterial (ohne Fliese) -> m²
const tile = new Map();     // Fliese -> m²
const ceil = new Map();
for (const d of Object.values(derived.rooms)) {
const r = d.room;
let wallArea = 0; let tileArea = 0; let perim = 0;
const z = floorZ(r);
const count = (w, key, A, B) => {
const len = dist(A, B); const side = w.sides?.[key] || {}; const { base, open } = wallZ(derived, w);
const lo = Math.max(0, (w.z0 > 0 ? Math.max(base, open + w.z0) : base) - z); const hi = w.height > 0 ? open + w.height - z : Infinity;
const at = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }); const under = (rid, q) => ceilingAt(derived, rid, q.x, q.y) - z;
const topAt = (t) => Math.min(hi, under(r.id, at(A, B, t / (len || 1)))); let schraeg = 0; let schraegGefliest = 0;   // Leibungen der Trichter (cm²)
const full = wallLen(p, w) || 1; const k = len / full;
const ops = Object.values(p.openings).filter((o) => o.wallId === w.id && o.kind !== 'niche').map((o) => {   // Nischen sparen keine Wandfläche
const g = derived.leibungen?.[o.id];
if (g?.side === key) {   // Trichter: im Raum ist das Loch größer, dafür kommen die schrägen Leibungen dazu
const a = trichterFlaechen(g); const m = a.leibung + (bankWerk(g.bank) ? 0 : a.bank); schraeg += m; schraegGefliest += side.tileTo > 0 ? m * Math.min(1, Math.max(0, (side.tileTo - (open - z) - g.sill) / (g.hi - g.sill))) : 0;
o = { ...o, pos: g.pos - g.sl, width: g.W + g.sl + g.sr, height: g.hi - g.sill };
}
const other = derived.wallSides[w.id]?.[key === 'L' ? 'R' : 'L'];   // Durchgang: nur bis zur tieferen Decke offen
const top = o.kind === 'open' && other ? under(other, at(p.nodes[w.a], p.nodes[w.b], (o.pos + o.width / 2) / full)) : Infinity;
return { ...o, top, pos: key === 'L' ? o.pos * k : (full - o.pos - o.width) * k, width: Math.min(o.width, len) };
});
const total = wallSideArea(len, topAt, Infinity, ops, lo, open - z) / 1e4 + schraeg / 1e4;
const tiled = side.tileTo > 0 ? wallSideArea(len, topAt, side.tileTo, ops, lo, open - z) / 1e4 + schraegGefliest / 1e4 : 0;
wallArea += total; tileArea += tiled;
if (tiled > 0) tile.set(side.tile, (tile.get(side.tile) || 0) + tiled);
const rest = total - tiled;
if (rest > 0) paint.set(side.mat, (paint.get(side.mat) || 0) + rest);
};
d.loop.forEach((h, i) => {
const w = p.walls[h.wid];
if (w.hidden) {   // Raumteiler: keine Wand, nur die Stufe in der Decke zählt beim höheren Teil
const step = ceilingSteps(p, derived, w).filter((q) => q.side === (h.fwd ? 'L' : 'R')).reduce((s, q) => s + ((q.t1 - q.t0) * (q.hi[0] - q.lo[0] + q.hi[1] - q.lo[1])) / 2, 0) / 1e4;
const { mat } = w.sides?.[h.fwd ? 'L' : 'R'] || {}; if (step > 0) { wallArea += step; paint.set(mat, (paint.get(mat) || 0) + step); }
return;
}
perim += dist(...d.faces[i]); count(w, h.fwd ? 'L' : 'R', ...d.faces[i]);
});
for (const w of Object.values(p.walls)) if (!w.hidden) for (const key of ['L', 'R']) {   // Wände, die frei im Raum stehen oder in ihn hineinragen
if (derived.wallSides[w.id]?.[key] || faceRoom(p, derived, { wallId: w.id, side: key }) !== r.id) continue;
count(w, key, ...(key === 'L' ? [p.nodes[w.a], p.nodes[w.b]] : [p.nodes[w.b], p.nodes[w.a]]));
}
floor.set(r.floor.mat, (floor.get(r.floor.mat) || 0) + d.area);
ceil.set(r.ceilingMat, (ceil.get(r.ceilingMat) || 0) + d.area);
rooms.push({ id: r.id, name: r.name, area: d.area, perimeter: perim / 100, wallArea, tileArea, paintArea: wallArea - tileArea, height: d.follows ? Math.round(clearance(d).high) : r.height });
}
const items = new Map();
for (const it of Object.values(p.items)) {
const name = mengenName(it); items.set(name, (items.get(name) || 0) + 1);
if (it.walk && it.floor?.mat) floor.set(it.floor.mat, (floor.get(it.floor.mat) || 0) + (it.w * it.d) / 1e4);   // Podeste und Treppen belegen Boden
}
const openings = { door: 0, window: 0, open: 0 };
for (const o of Object.values(p.openings)) openings[o.kind] = (openings[o.kind] || 0) + 1;
const baenke = new Map(); let spots = 0;   // tiefe Fensterbänke aus Holz oder Stein, Spots in der Leibung
for (const g of Object.values(derived.leibungen || {})) { if (g.spot) spots++; if (bankWerk(g.bank)) { const k = `${bankName(g.bank)}, ${Math.round(g.W + g.sl + g.sr)} × ${Math.round(g.D)} cm`; baenke.set(k, (baenke.get(k) || 0) + 1); } }
return { rooms, floor, paint, tile, ceil, items, openings, baenke, spots, waste, skylights: Object.keys(p.skylights || {}).length, skyGroups: skyGroups(p, derived), strips: stripSum(p), sockel: sockelLength(p, derived).m };
}

const matName = (lib, p, id) => lib.def(p, id)?.name || id;

export function buildLines(p, derived, lib) {
const q = computeQuantities(p, derived);
const L = [];
const add = (key, group, label, qty, unit, note = '') => { if (qty > 0) L.push({ key, group, label, qty, unit, note, price: p.prices?.[key] ?? 0 }); };
for (const [id, a] of q.floor) add(`floor:${id}`, 'Boden', matName(lib, p, id), a, 'm²');
add('sockel', 'Boden', 'Sockelleisten', q.sockel, 'm', `${normSockel(p.sockel).h} cm hoch, an der Wand gemessen, ohne Verschnitt`);
for (const [id, a] of q.tile) {
const def = lib.def(p, id);
const area = a * (1 + q.waste);
add(`tile:${id}`, 'Fliesen', matName(lib, p, id), area, 'm²', `${a.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m² + ${Math.round(q.waste * 100)} % Verschnitt${def.w && def.h ? `, ca. ${Math.ceil((area * 1e4) / (def.w * def.h))} Stück (${def.w}×${def.h} cm)` : ''}`);
}
for (const [id, a] of q.paint) add(`wall:${id}`, 'Wandflächen', matName(lib, p, id), a, 'm²');
for (const [id, a] of q.ceil) add(`ceil:${id}`, 'Decke', matName(lib, p, id), a, 'm²');
add('opening:door', 'Öffnungen', 'Türen', q.openings.door, 'Stk.');
add('opening:window', 'Öffnungen', 'Fenster', q.openings.window, 'Stk.');
for (const [name, n] of q.baenke) add(`sill:${name}`, 'Öffnungen', `Fensterbank ${name}`, n, 'Stk.', 'Trichterform, im Raum an der breiten Seite gemessen');
add('opening:sky', 'Öffnungen', 'Dach- und Deckenfenster', q.skylights, 'Stk.', skyGroupText(q.skyGroups));
for (const [name, n] of q.items) add(`item:${name}`, 'Möbel & Ausstattung', name, n, 'Stk.');
for (const { kind, name, count } of elecSummary(p)) add(`elec:${kind}`, 'Elektro', name, count, 'Stk.');
add('reveal-spot', 'Elektro', 'Einbauspot in der Fensterleibung', q.spots, 'Stk.');
add('strip', 'Elektro', STRIP_NAME, q.strips.m, 'm', `${q.strips.count} Stück, Profil außen gemessen, zusammen ca. ${Math.round(q.strips.watt)} W`);
return { q, lines: L, total: L.reduce((s, l) => s + l.qty * l.price, 0) };
}

export function toCsv(p, res) {
const f = (n) => String(Math.round(n * 100) / 100).replace('.', ',');
const rows = [['Gruppe', 'Position', 'Menge', 'Einheit', 'Preis je Einheit (EUR)', 'Summe (EUR)', 'Hinweis']];
for (const l of res.lines) rows.push([l.group, l.label, f(l.qty), l.unit, f(l.price), f(l.qty * l.price), l.note]);
rows.push(['', 'Gesamt', '', '', '', f(res.total), '']);
rows.push([]);
rows.push(['Raum', 'Fläche m²', 'Umfang m', 'Wandfläche m²', 'davon Fliesen m²', 'Raumhöhe cm']);
for (const r of res.q.rooms) rows.push([r.name, f(r.area), f(r.perimeter), f(r.wallArea), f(r.tileArea), f(r.height)]);
return rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');
}
