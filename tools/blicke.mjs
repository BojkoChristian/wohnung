import { roomAt, floorZ } from '../src/rooms.js';
import { itemPolys, itemSolid } from '../src/collision.js';
import { pointInPoly } from '../src/geom2d.js';
import { openingType } from '../src/model.js';
import { box, mid, wallGeo, openingBox, resolve } from '../src/plan-ref.js';
import { backing } from '../src/plan-setzen.js';

const ECKEN = { nw: [0, 0, 'NW → SO'], no: [1, 0, 'NO → SW'], so: [1, 1, 'SO → NW'], sw: [0, 1, 'SW → NO'] };
export const BLICKE = ['tuer', 'ecken', 'nw', 'no', 'so', 'sw', 'oben', 'plan'];

function frei(p, q, P, toward, eye) {
let c = { ...P };
const belegt = (c) => !pointInPoly(c, q.inner) || Object.values(p.items).some((it) => { const z = itemSolid(it); return z && z.z1 > eye - 12 && z.z0 < eye + 12 && itemPolys(it).some((poly) => pointInPoly(c, poly)); });
for (let k = 0; k < 14 && belegt(c); k++) c = { x: c.x + (toward.x - c.x) * 0.12, y: c.y + (toward.y - c.y) * 0.12 };
return c;
}
const lichte = (q, c) => q.ceilingAt.fn(c.x, c.y) - floorZ(q.room);

export function raumBlicke(p, d, rid, welche) {
const q = d.rooms[rid]; const b = box(q.inner); const z = floorZ(q.room); const out = [];
let c = mid(b); if (!pointInPoly(c, q.inner)) c = { x: q.inner.reduce((s, v) => s + v.x, 0) / q.inner.length, y: q.inner.reduce((s, v) => s + v.y, 0) / q.inner.length };
const klein = Math.min(b.x1 - b.x0, b.y1 - b.y0) < 200;
const innen = (name, P, to, fov = klein ? 80 : 68) => {
const at = frei(p, q, P, c, 160); const eye = Math.max(100, Math.min(165, lichte(q, at) - 15));
out.push({ name, cam: [at.x, z + eye, at.y], to: [to.x, z + 85, to.y], fov, decke: true });
};
for (const w of welche.flatMap((v) => (v === 'ecken' ? Object.keys(ECKEN) : [v]))) {
if (w === 'tuer') {
const tueren = Object.values(p.openings).filter((o) => q.room.wallIds.includes(o.wallId) && (o.kind === 'door' || o.kind === 'open'));
const o = tueren.find((t) => openingType(t) === 'door') || tueren[0]; if (!o) continue;
const g = wallGeo(p, p.walls[o.wallId]); const m = mid(openingBox(p, o));
const s = pointInPoly({ x: m.x + g.n.x * (g.half + 8), y: m.y + g.n.y * (g.half + 8) }, q.inner) ? 1 : -1;
const P = { x: m.x + g.n.x * s * (g.half + 12), y: m.y + g.n.y * s * (g.half + 12) };
innen(`von der ${o.kind === 'open' ? 'Öffnung' : 'Tür'} ${o.id}`, P, { x: c.x + g.n.x * s * 40, y: c.y + g.n.y * s * 40 });
} else if (ECKEN[w]) {
const [i, j, text] = ECKEN[w]; const ecke = { x: i ? b.x1 : b.x0, y: j ? b.y1 : b.y0 };
const v = q.inner.reduce((a, k) => (Math.hypot(k.x - ecke.x, k.y - ecke.y) < Math.hypot(a.x - ecke.x, a.y - ecke.y) ? k : a));
const P = { x: v.x + Math.sign(c.x - v.x) * 25, y: v.y + Math.sign(c.y - v.y) * 25 };
innen(`Ecke ${text}`, P, { x: c.x + (c.x - P.x) * 0.2, y: c.y + (c.y - P.y) * 0.2 });
} else if (w === 'oben') {
const hoch = Math.max((b.x1 - b.x0) / 1.4, b.y1 - b.y0, 200) * 1.75 + 250;
out.push({ name: 'von oben', cam: [c.x, z + hoch, c.y + hoch * 0.07], to: [c.x, z, c.y], fov: 36, decke: false });
} else if (w === 'plan') out.push({ name: 'Plan', plan: { x0: b.x0 - 30, y0: b.y0 - 30, x1: b.x1 + 30, y1: b.y1 + 30 } });
}
return out;
}

export function dingBlick(p, d, ref, room = null) {
const hit = resolve(p, d, ref, { types: ['item', 'opening', 'sky'], room }); const m = mid(hit.rect);
const it = hit.type === 'item' ? p.items[hit.id] : null;
const o = hit.type === 'opening' ? p.openings[hit.id] : null;
const rid = room || (it ? roomAt(d, it) : hit.room) || (o && Object.values(d.wallSides[o.wallId] || {})[0]) || roomAt(d, m) || Object.keys(d.rooms)[0];
const q = d.rooms[rid]; const z = floorZ(q.room);
let dir = { x: 0, y: 0 };
if (it) for (const a of backing(p, it)) { dir.x += a.n.x; dir.y += a.n.y; }
if (o) { const g = wallGeo(p, p.walls[o.wallId]); const s = pointInPoly({ x: m.x + g.n.x * (g.half + 8), y: m.y + g.n.y * (g.half + 8) }, q.inner) ? 1 : -1; dir = { x: g.n.x * s, y: g.n.y * s }; }
const center = mid(box(q.inner));
if (!dir.x && !dir.y) dir = { x: center.x - m.x, y: center.y - m.y };
if (Math.hypot(dir.x, dir.y) < 1) dir = { x: 0, y: 1 };
const l = Math.hypot(dir.x, dir.y); dir = { x: dir.x / l, y: dir.y / l };
const w = hit.rect.x1 - hit.rect.x0; const t = hit.rect.y1 - hit.rect.y0;
const h = it ? it.h : o ? o.height || 210 : 20; const y0 = it ? it.y0 || 0 : o ? o.sill || 0 : lichte(q, m);
let dist = Math.max(170, Math.max(w, t, h) * 1.5 + Math.min(w, t) / 2);
const turn = 0.35; const sx = dir.x * Math.cos(turn) - dir.y * Math.sin(turn); const sy = dir.x * Math.sin(turn) + dir.y * Math.cos(turn);
let P = { x: m.x + sx * dist, y: m.y + sy * dist };
while (!pointInPoly(P, q.inner) && dist > 40) { dist -= 10; P = { x: m.x + sx * dist, y: m.y + sy * dist }; }
const eye = Math.max(90, Math.min(y0 + h + 60, 170, lichte(q, P) - 15));
return [{ name: `${it ? it.name : hit.id}`, cam: [P.x, z + eye, P.y], to: [m.x, z + y0 + h / 2, m.y], fov: dist < 140 ? 80 : 60, decke: true }];
}
