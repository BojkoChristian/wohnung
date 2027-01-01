import { normRoof } from './daylight.js';
import { pointInPoly } from './geom2d.js';
import { deriveAll, floorZ } from './rooms.js';
import { roofBase } from './roof.js';
import { clearAt } from './openings.js';
import { purlinCap } from './pfetten.js';
import { OPENING_NAMES, openingType } from './model.js';

const rad = (d) => (d * Math.PI) / 180;
const clone = (o) => JSON.parse(JSON.stringify(o));
const r1 = (v) => Math.round(v * 10) / 10;
const cm = (v) => Math.round(v).toLocaleString('de-DE');

export function suggestRoof(project) {
const p = clone(project); const roof = normRoof(p.roof); p.roof = { ...roof, follow: false };
const own = Object.values(deriveAll(p).rooms).filter((d) => d.ceilingAt.planes.length === 1 && d.room.slope.angle > 0);
const base = { pitch: roof.pitch, wallHeight: Math.round(roofBase(p, deriveAll(p).rooms)) };
if (!own.length || roof.type === 'flach') return base;
const angles = new Map(); for (const d of own) angles.set(d.room.slope.angle, (angles.get(d.room.slope.angle) || 0) + d.area);
const pitch = [...angles].sort((a, b) => b[1] - a[1])[0][0]; const list = own.filter((d) => d.room.slope.angle === pitch).sort((a, b) => b.area - a.area);
const eavesFor = (axis) => { p.roof = { ...roof, follow: true, pitch, wallHeight: 0, axis }; return deriveAll(p).roof.eaves; };
const eaveOf = (eaves, n) => eaves.find((q) => q.m.x * n.x + q.m.y * n.y > 0.99);
const { n } = list[0].ceilingAt.planes[0]; let eaves = eavesFor(roof.axis); let axis;
if (!eaveOf(eaves, n)) {
const low = Math.round((Math.atan2(-n.x, n.y) * 180) / Math.PI / 90) * 90; const want = ((low % 360) + 360) % (roof.type === 'pult' ? 360 : 180);
const next = eavesFor(want); if (eaveOf(next, n)) { eaves = next; axis = want; }
}
const heights = [];
for (const d of list) { const q = d.ceilingAt.planes[0]; const e = eaveOf(eaves, q.n); if (e) heights.push(q.base + (e.e - (e.m.x * q.P.x + e.m.y * q.P.y)) * Math.tan(rad(pitch))); }
const near = (h) => heights.filter((o) => Math.abs(o - h) <= 0.5).length; const about = (h) => heights.filter((o) => Math.abs(o - h) <= 3).length;
const wallHeight = heights.sort((a, b) => about(b) - about(a) || near(b) - near(a))[0];
return { pitch, wallHeight: wallHeight === undefined ? base.wallHeight : r1(Math.max(20, wallHeight)), ...(axis === undefined ? {} : { axis }) };
}

export function setRoof(q, patch) {
const old = normRoof(q.roof); const roof = { ...old, ...patch };
if (patch.purlins || (patch.axis !== undefined && patch.axis !== old.axis)) {   // einzelne Angaben ändern nur diese
const purlins = { ...old.purlins, ...patch.purlins };
if (purlins.count !== old.purlins.count || (patch.axis !== undefined && patch.axis !== old.axis)) delete purlins.walls;   // Pfetten zählen oder liegen dann anders: Wandwahl gilt nicht mehr
patch = { ...patch, purlins: roof.purlins = purlins };
}
if (roof.follow && roof.type !== 'flach' && roof.wallHeight === null) { q.roof = roof; Object.assign(roof, suggestRoof(q), patch); }
q.roof = normRoof(roof);
}

export const CEILING_MODES = [['open', 'Offen bis zum Dach', 'Offen'], ['cap', 'Eingezogene Decke', 'Eingezogen'], ['own', 'Eigene Decke (Gaube, Anbau)', 'Eigene']];
export const ceilingMode = (room) => (room.ownCeiling ? 'own' : room.open ? 'open' : 'cap');
export function setCeilingMode(room, mode) {
delete room.ownCeiling; delete room.open;
if (mode === 'own') room.ownCeiling = true; else if (mode === 'open') room.open = true;
}

export const purlinCeiling = (derived, room) => (room.toPurlin && ceilingMode(room) === 'cap' && derived.roof ? purlinCap(derived.roof, room) : null);
export const ceilingChoice = (derived, room) => (purlinCeiling(derived, room) !== null ? 'purlin' : ceilingMode(room));
export function setCeilingChoice(room, choice) {
setCeilingMode(room, choice === 'purlin' ? 'cap' : choice);
if (choice === 'purlin') room.toPurlin = true; else if (choice === 'cap') { delete room.toPurlin; delete room.purlinUnder; }
}

export function clearance(d) {
if (d.clearance) return d.clearance;
const z = floorZ(d.room); const h = (P) => d.ceilingAt.fn(P.x, P.y) - z; const pts = [];
d.inner.forEach((A, i) => { const B = d.inner[(i + 1) % d.inner.length]; const l = Math.hypot(B.x - A.x, B.y - A.y); pts.push(A, ...d.ceilingAt.breaks(A, B).map((t) => ({ x: A.x + ((B.x - A.x) * t) / l, y: A.y + ((B.y - A.y) * t) / l }))); });
const xs = d.inner.map((q) => q.x); const ys = d.inner.map((q) => q.y); const x0 = Math.min(...xs); const y0 = Math.min(...ys); const N = 40;
const dx = (Math.max(...xs) - x0) / N; const dy = (Math.max(...ys) - y0) / N; let n = 0; let ok = 0;
if (d.ceilingAt.sloped) for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const P = { x: x0 + (i + 0.5) * dx, y: y0 + (j + 0.5) * dy }; if (!pointInPoly(P, d.inner)) continue; n++; if (h(P) >= 150) ok++; pts.push(P); }
const hs = pts.map(h); const low = Math.min(...hs);
d.clearance = { low, high: Math.max(...hs), share150: n ? ok / n : low >= 150 ? 1 : 0 };
return d.clearance;
}
export const clearText = ({ low, high }) => (high - low < 1 ? `${cm(high)} cm` : `${cm(low)} bis ${cm(high)} cm`);

export function lowRooms(p, derived) {
const out = []; if (!derived.roof) return out;
for (const d of Object.values(derived.rooms)) {
if (!d.follows) continue;
const c = clearance(d); const z = floorZ(d.room); const why = [];
if (c.share150 < 0.5) why.push('mehr als die Hälfte der Fläche unter 1,50 m');
else if (c.high < 200) why.push(`überall unter 2 m (höchstens ${cm(c.high)} cm)`);
else if (z >= 20 && c.low < 150 && c.low + z >= 150) why.push(`an der niedrigsten Stelle nur ${cm(c.low)} cm, weil der Boden ${cm(z)} cm höher liegt`);
const o = Object.values(p.openings).find((q) => q.kind !== 'open' && q.kind !== 'niche' && d.room.wallIds.includes(q.wallId) && !(p.walls[q.wallId].height > 0) && (d.room.open || purlinCeiling(derived, d.room) !== null || q.sill + q.height + 3 <= d.room.height) && q.sill + q.height > clearAt(p, derived, p.walls[q.wallId], q.pos, q.pos + q.width).hi + 1);
if (o) why.push(`${OPENING_NAMES[openingType(o)]} mit ${cm(o.sill + o.height)} cm Oberkante passt nicht unter das Dach`);
if (why.length) out.push({ id: d.room.id, name: d.room.name, low: c.low, high: c.high, text: `${why[0][0].toUpperCase()}${why.join('; ').slice(1)}.` });
}
return out;
}

export function lostCap(d) {
const s = d.room.slope; if (!d.follows || d.room.open || d.room.toPurlin || !s?.on || !s.capOn || s.capHeight >= d.room.height) return null;
return clearance(d).high > s.capHeight + 0.5 ? s.capHeight : null;
}
