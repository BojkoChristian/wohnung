import { raumBlicke } from '../../tools/blicke.mjs';
import { floorZ } from '../rooms.js';
import { itemPolys, itemSolid } from '../collision.js';
import { pointInPoly } from '../geom2d.js';

function weite(P, a, kanten) {
const dx = Math.cos(a); const dy = Math.sin(a); let min = 700;
for (const [A, B] of kanten) {
const ex = B.x - A.x; const ey = B.y - A.y; const det = ex * dy - ey * dx;
if (Math.abs(det) < 1e-9) continue;
const t = (ex * (A.y - P.y) - ey * (A.x - P.x)) / det; const s = (dx * (A.y - P.y) - dy * (A.x - P.x)) / det;
if (t > 1 && t < min && s >= 0 && s <= 1) min = t;
}
return min;
}
const ring = (poly) => poly.map((a, i) => [a, poly[(i + 1) % poly.length]]);

function sanitaerBlick(p, q, breite) {
const ziele = Object.values(p.items).filter((it) => /wanne|waschtisch/i.test(it.bau?.name || '') && it.w * it.d > 5000 && pointInPoly(it, q.inner));
if (ziele.length < 2) return null;
const z = floorZ(q.room); const xs = q.inner.map((v) => v.x); const ys = q.inner.map((v) => v.y);
const waende = [...ring(q.inner), ...Object.values(p.walls).filter((w) => !w.hidden && (w.height || 999) > 130).map((w) => [p.nodes[w.a], p.nodes[w.b]])];
const voll = Object.values(p.items).filter((it) => { const s = itemSolid(it); return s && s.z1 > 100 && s.z0 < 180; }).flatMap((it) => itemPolys(it));
let best = null;
for (let x = Math.min(...xs) + 30; x < Math.max(...xs); x += 15) for (let y = Math.min(...ys) + 30; y < Math.max(...ys); y += 15) {
const P = { x, y };
if (!pointInPoly(P, q.inner) || voll.some((poly) => pointInPoly(P, poly)) || [0, 1, 2, 3, 4, 5, 6, 7].some((k) => weite(P, (k * Math.PI) / 4, waende) < 25)) continue;
const zu = ziele.map((it) => ({ a: Math.atan2(it.y - y, it.x - x), l: Math.hypot(it.x - x, it.y - y) }));
const ab = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const mitte = zu[0].a + zu.reduce((s, t) => s + ab(t.a, zu[0].a), 0) / zu.length;
const drin = zu.filter((t) => Math.abs(ab(t.a, mitte)) < breite * 0.45 && weite(P, t.a, waende) > t.l - 20).length;
const wert = drin * 1000 + Math.min(300, ...zu.map((t) => t.l));
if (!best || wert > best.wert) best = { wert, x, y, eye: Math.max(100, Math.min(160, q.ceilingAt.fn(x, y) - z - 15)), a: mitte };
}
return best && { x: best.x, y: best.y, eye: best.eye, yaw: Math.atan2(-Math.cos(best.a), -Math.sin(best.a)), pitch: -0.28 };
}

export function startBlick(p, d, rid, breite) {
const q = d.rooms[rid]; const z = floorZ(q.room);
const bad = sanitaerBlick(p, q, breite); if (bad) return bad;
const tueren = Object.values(p.openings).filter((o) => q.room.wallIds.includes(o.wallId) && (o.kind === 'door' || o.kind === 'open'));
const orte = [...raumBlicke(p, d, rid, ['ecken']), ...tueren.flatMap((o) => raumBlicke({ ...p, openings: { [o.id]: o } }, d, rid, ['tuer']))];
const hoch = Object.values(p.items).filter((it) => { const s = itemSolid(it); return s && s.z1 > 130 && s.z0 < 180; }).flatMap((it) => itemPolys(it).flatMap(ring));
const zwischen = Object.values(p.walls).filter((w) => !w.hidden && (w.height || 999) > 130).map((w) => [p.nodes[w.a], p.nodes[w.b]]).filter(([A, B]) => pointInPoly({ x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 }, q.inner));   // Wandstücke, die im Raum stehen
const kanten = [...ring(q.inner), ...zwischen, ...hoch];
const moebel = Object.values(p.items).filter((it) => !it.light && pointInPoly(it, q.inner) && it.w * it.d > 1500);
let best = null;
for (const o of orte) {
const P = { x: o.cam[0], y: o.cam[2] }; const eye = o.cam[1] - z;
const kopf = q.ceilingAt.fn(P.x, P.y) - z;   // unter der Schräge sieht man fast nur Dach
for (let g = 0; g < 360; g += 6) {
const a = (g * Math.PI) / 180; let wert = 0;
for (let i = -4; i <= 4; i++) { const w = weite(P, a + (i / 8) * breite, kanten); wert += Math.min(w, 600) ** 2 * (w < 90 ? 0.2 : 1); }
for (const it of moebel) {   // Einrichtung im Bild zählt: ein Raum soll nicht nur Wand und Boden zeigen
const dx = it.x - P.x; const dy = it.y - P.y; const l = Math.hypot(dx, dy);
const w = Math.atan2(dy, dx) - a;
if (l > 80 && Math.abs(Math.atan2(Math.sin(w), Math.cos(w))) < breite / 2 && weite(P, Math.atan2(dy, dx), kanten) > l - Math.max(it.w, it.d) / 2 - 15) wert += Math.min(1.5, (it.w * it.d) / 8000) * 150000;
}
wert *= kopf < 190 ? 0.6 : 1;
if (!best || wert > best.wert) best = { wert, x: P.x, y: P.y, eye: Math.min(eye, 155), a };
}
}
return { x: best.x, y: best.y, eye: best.eye, yaw: Math.atan2(-Math.cos(best.a), -Math.sin(best.a)), pitch: -0.22 };
}
