import { roomAt } from './rooms.js';
import { itemPolys, mtv, wallPoly } from './collision.js';
import { tueren } from './aufschlag.js';
import { artVon } from './moebel-art.js';
import { RICHTWERTE } from './plan-wege.js';
import { leuchteOf } from './furniture-leuchten.js';

const rad = (v) => (v * Math.PI) / 180;
const DUSCHARMATUR = /duschset|duscharmatur|duschkopf|duschstange|duschsäule|duschsystem|kopfbrause|regenbrause|regendusche/i;
const DUSCHWAND = /duschwand|duschabtrennung/i;
const rahmen = (it) => { const c = Math.cos(rad(it.rot || 0)); const s = Math.sin(rad(it.rot || 0)); return { hin: (x, y) => ({ x: it.x + x * c - y * s, y: it.y + x * s + y * c }), her: (q) => { const x = q.x - it.x; const y = q.y - it.y; return { x: x * c + y * s, y: -x * s + y * c }; } }; };
function strahl(polys, bis) {
let best = bis;
for (const q of polys) for (let i = 0; i < q.length; i++) { const a = q[i]; const b = q[(i + 1) % q.length]; if ((a.x > 0) === (b.x > 0)) continue; const y = a.y + ((b.y - a.y) * -a.x) / (b.x - a.x); if (y > 0.5 && y < best) best = y; }
return best;
}

function duschflaeche(p, d, it) {
const W = RICHTWERTE.dusche; const F = rahmen(it); const y0 = -it.d / 2;
const waende = [...Object.values(p.walls).filter((w) => !w.hidden && !(w.height > 0 && w.height < 100) && !((w.z0 || 0) > 100)).map((w) => wallPoly(p, w)), ...Object.values(p.items).filter((o) => DUSCHWAND.test(o.name)).flatMap((o) => itemPolys(o))].map((q) => q.map(F.her));
const lose = [...Object.values(p.walls).filter((w) => !w.hidden && !d.wallSides[w.id]).map((w) => wallPoly(p, w)), ...Object.values(p.items).filter((o) => DUSCHWAND.test(o.name)).flatMap((o) => itemPolys(o))].map((q) => q.map(F.her));   // frei stehend: hat ein Ende
const um = (x, y, rot) => waende.map((q) => q.map((c) => { const u = c.x - x; const v = c.y - y; return rot === 0 ? { x: u, y: v } : rot > 0 ? { x: v, y: u } : { x: v, y: -u }; }));
const seite = (s) => Math.min(...[15, 45].map((v) => strahl(um(0, y0 + v, s), 1e4))); const [l, r] = [-1, 1].map(seite); const x0 = l <= W.nah ? -l : -W.breite / 2; const x1 = r <= W.nah ? r : W.breite / 2;
let tief = Math.min(...[x0 + 10, 0, x1 - 10].map((x) => strahl(um(x, y0 + 3, 0), W.tief))) + 3; tief = Math.min(tief, W.tief); const offen = tief >= W.tief;
if (tief >= W.tief) for (const [x, da] of [[x0, l <= W.nah], [x1, r <= W.nah]]) if (da) for (const q of lose) {   // Duschwand reicht etwas weiter: bis zu ihrem Ende
const nah = q.some((c) => Math.abs(c.x - x) < 3); const ende = Math.max(...q.map((c) => c.y)) - y0; if (nah && ende > tief && ende <= W.tief + 45) tief = ende;
}
const kasten = (a, b) => [[x0, a], [x1, a], [x1, b], [x0, b]].map(([x, y]) => F.hin(x, y));
return { poly: kasten(y0, y0 + tief), eingang: offen ? kasten(y0 + tief, y0 + tief + W.eingang) : null };
}
function hinterDuschwand(p, it) {
const F = rahmen(it); const waende = Object.values(p.walls).filter((w) => !w.hidden && !(w.height > 0 && w.height < 100)).map((w) => wallPoly(p, w).map(F.her));
const weit = [1, -1].map((s) => [s, strahl(waende.map((q) => q.map((c) => ({ x: c.x, y: s * c.y }))), 1e4)]).sort((a, b) => a[1] - b[1])[0]; if (weit[1] > RICHTWERTE.dusche.tief + 10) return null;
const [s, t] = weit; return [[-it.w / 2, 0], [it.w / 2, 0], [it.w / 2, s * t], [-it.w / 2, s * t]].map(([x, y]) => F.hin(x, y));
}

export function schutzflaechen(p, d) {
const out = []; const items = Object.values(p.items); const armaturen = items.filter((it) => DUSCHARMATUR.test(it.name) && artVon(it) !== 'dusche');
for (const it of armaturen) {
const rid = roomAt(d, it); if (!rid) continue; const { poly, eingang } = duschflaeche(p, d, it);
if (items.some((o) => artVon(o) === 'wanne' && itemPolys(o).some((q) => { const m = mtv(q, poly); return m && Math.hypot(m.x, m.y) > 25; }))) continue;   // Brause über der Badewanne
out.push({ art: 'dusche', poly, eingang, item: it, rid });
}
for (const it of items) {
const rid = roomAt(d, it); if (!rid) continue; const art = artVon(it);
if (art === 'dusche') out.push({ art: 'dusche', poly: itemPolys(it)[0], item: it, rid });
else if (DUSCHWAND.test(it.name) && !out.some((z) => z.art === 'dusche' && itemPolys({ ...it, w: it.w + 6, d: it.d + 6 }).some((q) => mtv(q, z.poly)))) { const poly = hinterDuschwand(p, it); if (poly) out.push({ art: 'dusche', poly, item: it, rid }); }
if (art === 'ofen') {
const W = RICHTWERTE.feuer; const F = rahmen(it); const l = tueren(it)[0]; const [a, b] = l ? [l.at, l.at + l.len].sort((x, y) => x - y).map((v) => v * it.w) : [-it.w / 4, it.w / 4];
const vor = (t) => [[a - W.seite, it.d / 2], [b + W.seite, it.d / 2], [b + W.seite, it.d / 2 + t], [a - W.seite, it.d / 2 + t]].map(([x, y]) => F.hin(x, y));
out.push({ art: 'feuer', poly: vor(W.moebel), teppich: vor(W.teppich), item: it, rid });
}
}
return out;
}

const immer = (it) => ['teil', 'bauteil', 'treppe', 'podest', 'dusche', 'ofen'].includes(artVon(it)) || leuchteOf(it)?.ort === 'decke' || (it.y0 || 0) >= 190;
export function verboten(z, it) {
if (immer(it)) return null;
if (z.art === 'dusche') return z.poly;
if (/bodenplatte|glasplatte|funkenschutz|steinplatte|heizk/i.test(it.name)) return null;   // brennt nicht
return artVon(it) === 'teppich' ? z.teppich : z.poly;
}

export function schutzHinweise(p, d, { nur = null } = {}) {
const out = []; const nenne = (it) => `${it.id} „${it.name}“`;
for (const z of schutzflaechen(p, d)) for (const it of Object.values(p.items)) {
if (it.id === z.item.id || (nur && it.id !== nur && z.item.id !== nur)) continue; const poly = verboten(z, it); if (!poly || roomAt(d, it) !== z.rid) continue;
if (z.art === 'dusche' && ['aufsatz', 'haken'].includes(artVon(it))) continue;   // Ablage, Haken: von Hand gesetzt in Ordnung
const tief = Math.max(0, ...itemPolys(it).map((q) => { const m = mtv(q, poly); return m ? Math.hypot(m.x, m.y) : 0; })); if (tief < (z.art === 'dusche' ? 5 : 2)) continue;
const ort = ` (${p.rooms[z.rid].name})`;
if (z.art === 'dusche') { out.push({ key: `dusche:${z.item.id}:${it.id}`, ids: [it.id, z.item.id], rooms: [z.rid], amount: tief, text: `Eng: ${nenne(it)} ${(it.y0 || 0) > 20 ? 'hängt' : 'steht'} in der Dusche${ort}` }); continue; }
const W = RICHTWERTE.feuer; const soll = poly === z.teppich ? W.teppich : W.moebel; const F = rahmen(z.item); const weg = Math.max(0, Math.min(...itemPolys(it).flat().map((q) => F.her(q).y - z.item.d / 2)));
out.push({ key: `feuer:${z.item.id}:${it.id}`, ids: [it.id, z.item.id], rooms: [z.rid], amount: soll - weg, text: `Eng: ${nenne(it)} ist zu nah am Feuer, nur ${Math.round(weg)} cm vor der Tür von ${nenne(z.item)} (mindestens ${soll})${ort}` });
}
return out;
}
