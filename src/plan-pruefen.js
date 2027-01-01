import { deriveAll, roomAt, wallZ } from './rooms.js';
import { obstaclesFor, itemPolys, itemSolid, istBauteil, mtv } from './collision.js';
import { itemBase } from './levels.js';
import { tueren, bogenVon } from './aufschlag.js';
import { leuchteOf } from './furniture-leuchten.js';
import { fitsWall } from './openings.js';
import { isNiche } from './nische.js';
import { openingType, OPENING_NAMES } from './model.js';
import { skyProblem, SKY_PROBLEMS, skyRoom, skyCorners, skyPose } from './skylights.js';
import { stripProblem, STRIP_PROBLEMS, stripRooms } from './lichtband.js';
import { r1, wallGeo } from './plan-ref.js';
import { bauVon } from './engine/moebel.js';
import { herstellen } from './engine/herstellen.js';
import { isKamin } from './kamin.js';
import { artVon } from './moebel-art.js';

const deep = (polys, other) => polys.reduce((m, a) => { const v = mtv(a, other); return v ? Math.max(m, Math.hypot(v.x, v.y)) : m; }, 0);

const netze = new WeakMap();   // Aufbau (bauVon) -> { zu, auf }: die Netze sind teuer, die Prüfung läuft vorher und nachher
function netzeVon(erg, offen) { const n = netze.get(erg) || {}; netze.set(erg, n); return (n[offen ? 'auf' : 'zu'] ||= herstellen(erg, { offen, ao: false }).netze.map((q) => q.pos)); }
function ueberDecke(d, it, rid, fuss, erg, offen) {
const a = ((it.rot || 0) * Math.PI) / 180; const c = Math.cos(a); const s = Math.sin(a); const { b, t } = erg.masse; let max = 0;
if (!rid) return max;
if (!offen || erg.bewegungen.every((q) => q.typ === 'schub' || q.achse === 'y')) {   // weit unter der Decke: die (teuren) Netze braucht es nicht
const um = offen ? Math.max(b, t) : 5; const tief = Math.min(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const x = i * (b / 2 + um); const z = j * (t / 2 + um); return d.rooms[rid].ceilingAt.fn(it.x + x * c - z * s, it.y + x * s + z * c); }));   // die Decke ist ein Minimum von Ebenen, am tiefsten also in einer Ecke
if (fuss + erg.masse.h + 10 < tief) return max;
}
for (const pos of netzeVon(erg, offen)) for (let i = 0; i < pos.length; i += 3) {
const x = pos[i] - b / 2; const z = pos[i + 2] - t / 2; const q = { x: it.x + x * c - z * s, y: it.y + x * s + z * c };
const u = fuss + pos[i + 1] - d.rooms[rid].ceilingAt.fn(q.x, q.y); if (u > max && roomAt(d, q) === rid) max = u;
}
return max;
}

function sweep(hinge, angle, len, obstacles) {
for (let k = 1; k <= 18; k++) {
const a = angle(k / 18); const u = { x: Math.cos(a), y: Math.sin(a) }; const n = { x: -u.y * 1.5, y: u.x * 1.5 };
const P = { x: hinge.x + u.x * 6, y: hinge.y + u.y * 6 }; const Q = { x: hinge.x + u.x * (len - 1), y: hinge.y + u.y * (len - 1) };
const blade = [{ x: P.x + n.x, y: P.y + n.y }, { x: Q.x + n.x, y: Q.y + n.y }, { x: Q.x - n.x, y: Q.y - n.y }, { x: P.x - n.x, y: P.y - n.y }];
const hit = obstacles.find((o) => deep([blade], o.poly) > 1.2);
if (hit) return { t: (k - 1) / 18, hit };
}
return { t: 1, hit: null };
}

export function problems(p, derived = deriveAll(p), { nur = null } = {}) {
const d = derived; const out = [];
const rname = (rid) => (rid ? p.rooms[rid]?.name : null);
const name = (it) => `${it.id} „${it.name}“`;
const roomOf = (it) => roomAt(d, it);
const add = (key, ids, rooms, text, amount = 0) => { if (!out.some((q) => q.key === key)) out.push({ key, ids, rooms: [...new Set(rooms.filter(Boolean))], text, amount }); };
const items = Object.values(p.items);
const wallRooms = (wid) => Object.values(d.wallSides[wid] || {});
const where = (rooms) => (rooms.filter(Boolean).length ? ` (${[...new Set(rooms.filter(Boolean))].map(rname).join(' | ')})` : '');

for (const it of nur ? [p.items[nur]] : items) {
const polys = itemPolys(it); const rid = roomOf(it);
for (const ob of obstaclesFor(p, it)) {
const depth = deep(polys, ob.poly); if (depth <= 1) continue;
if (ob.wall) add(`wand:${it.id}:${ob.wall.id}`, [it.id, ob.wall.id], [rid, ...wallRooms(ob.wall.id)], `${name(it)} steckt ${r1(depth)} cm in Wand ${ob.wall.id}${where([rid])}`, depth);
else if (ob.item) { const [a, b] = [it, ob.item].sort((x, y) => (x.id < y.id ? -1 : 1)); add(`stoss:${a.id}:${b.id}`, [a.id, b.id], [rid], `${name(a)} und ${name(b)} überschneiden sich um ${r1(depth)} cm${where([rid])}`, depth); }
else if (ob.purlin) add(`pfette:${it.id}`, [it.id], [rid], `${name(it)} stößt an eine Pfette${where([rid])}`, depth);
}
if (!it.walk && !it.cab && !istBauteil(it) && it.h > 3 && leuchteOf(it)?.ort !== 'decke') {
const top = itemBase(p, d, it) + (it.y0 || 0) + it.h;
const erg = bauVon(it);   // Bauplan: die wirkliche Form zählt (schräge Oberkante), auch geöffnet
const over = erg ? 0 : Math.max(0, ...[...polys.flat(), it].map((c) => { const r = roomAt(d, c); return r && r === rid ? top - d.rooms[r].ceilingAt.fn(c.x, c.y) : 0; }));
if (over > 1.5) add(`decke:${it.id}`, [it.id], [rid], `${name(it)} ragt ${r1(over)} cm durch die Decke${where([rid])}`, over);
if (erg) for (const offen of erg.bewegungen.length ? [false, true] : [false]) {
const u = ueberDecke(d, it, rid, itemBase(p, d, it) + (it.y0 || 0), erg, offen);
if (u > 1) { add(`decke:${it.id}${offen ? ':offen' : ''}`, [it.id], [rid], `${name(it)} ${offen ? 'stößt beim Öffnen an die Decke' : 'ragt durch die Decke'} (${r1(u)} cm)${where([rid])}`, u); break; }
}
}
}

for (const it of nur ? [] : items.filter(isKamin)) {
const poly = itemPolys(it)[0]; const R = d.roof; const rid = roomOf(it);
if (R?.roof.purlins.on) {
const v = poly.map((c) => c.x * R.v.x + c.y * R.v.y);
for (const q of R.purlins) if (Math.min(...v) < q.c + R.roof.purlins.width / 2 - 0.5 && Math.max(...v) > q.c - R.roof.purlins.width / 2 + 0.5) add(`pfette:${it.id}:${q.i}`, [it.id], [rid], `${name(it)} geht durch eine Pfette${where([rid])}`);
}
for (const s of Object.values(p.skylights || {})) { const sr = d.rooms[skyRoom(d, s)]; if (sr && mtv(poly, skyCorners(s, skyPose(sr, s)))) add(`kamin:${it.id}:${s.id}`, [it.id, s.id], [rid], `${name(it)} geht durch Dachfenster ${s.id}`); }
}

const solids = items.filter((it) => itemSolid(it)).map((it) => ({ it, z: itemSolid(it), polys: itemPolys(it) }));
const zaehlt = nur ? solids.filter((s) => s.it.id === nur) : solids;   // was etwas anderem im Weg steht
const solidPolys = (z0, z1, skip) => (skip === nur ? solids : zaehlt).filter((s) => s.it.id !== skip && s.z.z0 < z1 - 0.5 && s.z.z1 > z0 + 0.5).flatMap((s) => s.polys.map((poly) => ({ poly, item: s.it })));
const wallPolys = (skip) => Object.values(p.walls).filter((w) => !w.hidden && !(w.height > 0) && !(w.z0 > 100) && !skip.includes(w.id)).map((w) => { const g = wallGeo(p, w); const at = (t, s) => ({ x: g.A.x + g.u.x * t + g.n.x * g.half * s, y: g.A.y + g.u.y * t + g.n.y * g.half * s }); return { wall: w, poly: [at(-g.half, 1), at(g.len + g.half, 1), at(g.len + g.half, -1), at(-g.half, -1)] }; });
const blocker = (hit) => (hit.item ? name(hit.item) : `Wand ${hit.wall.id}`);

for (const o of Object.values(p.openings)) {
const w = p.walls[o.wallId]; if (!w || isNiche(o)) continue; const g = wallGeo(p, w); const rooms = wallRooms(w.id);
const label = `${OPENING_NAMES[openingType(o)]} ${o.id}${where(rooms)}`;
if (!nur && !fitsWall(p, d, o)) add(`passt:${o.id}`, [o.id, w.id], rooms, `${label} passt in der Höhe nicht in die Wand`);
const sill = o.kind === 'window' ? o.sill || 0 : 0;
const sw = o.swing >= 0 ? 1 : -1; const leaf = o.kind === 'door' && !o.slide;
for (const s of zaehlt) {
if (((o.kind === 'window' || o.slide) && artVon(s.it) === 'vorhang') || (o.kind === 'window' && artVon(s.it) === 'aufsatz') || s.it.bank?.id === o.id || s.z.z1 <= sill + 20 || s.z.z0 >= sill + (o.height || 201) - 5) continue;
const pts = s.polys.flat(); const t = pts.map((c) => (c.x - g.A.x) * g.u.x + (c.y - g.A.y) * g.u.y);
const cover = Math.min(Math.max(...t), o.pos + o.width) - Math.max(Math.min(...t), o.pos);
if (cover <= (o.kind === 'open' ? Math.max(10, o.width - 60) : 10)) continue;   // breiter Durchgang: erst, wenn keine 60 cm bleiben
const n = pts.map((c) => (c.x - g.A.x) * g.n.x + (c.y - g.A.y) * g.n.y);
for (const side of leaf ? [-sw] : [1, -1]) {
const near = Math.min(...n.map((v) => v * side)) - g.half;
if (near > -1 && near < 5) add(`davor:${s.it.id}:${o.id}`, [s.it.id, o.id], rooms, `${name(s.it)} ${o.kind === 'window' ? 'verdeckt' : 'verstellt'} ${label}`);
}
}
if (!leaf) continue;
const t = o.hinge ? o.pos + o.width : o.pos; const c = { x: g.u.x * (o.hinge ? -1 : 1), y: g.u.y * (o.hinge ? -1 : 1) }; const n = { x: g.n.x * sw, y: g.n.y * sw };
const hinge = { x: g.A.x + g.u.x * t + n.x * g.half, y: g.A.y + g.u.y * t + n.y * g.half };
const a0 = Math.atan2(c.y, c.x); const turn = Math.sign(c.x * n.y - c.y * n.x) || 1;
const own = Object.values(p.walls).filter((v) => { const h = wallGeo(p, v); return Math.abs(g.u.x * h.u.y - g.u.y * h.u.x) < 0.02; }).map((v) => v.id);
const floor = wallZ(d, w).open;
const obstacles = [...solidPolys(0, o.height || 201, undefined).filter((ob) => !ob.item.walk && itemBase(p, d, ob.item) >= floor - 1), ...(nur ? [] : wallPolys(own))];
const res = sweep(hinge, (k) => a0 + turn * k * (Math.PI / 2), o.width, obstacles);
if (res.hit && res.t < 0.93) add(`tuer:${o.id}`, [o.id, ...(res.hit.item ? [res.hit.item.id] : [res.hit.wall.id])], rooms, `${label} geht nur ${Math.round(res.t * 90)}° auf: ${blocker(res.hit)}`, 90 - res.t * 90);
}

for (const it of items) {
const leaves = tueren(it); if (!leaves.length) continue;
const a = ((it.rot || 0) * Math.PI) / 180; const co = Math.cos(a); const si = Math.sin(a); const z = itemSolid(it); if (!z) continue;
const obstacles = [...solidPolys(z.z0, z.z1, it.id), ...(nur && nur !== it.id ? [] : wallPolys([]))];
leaves.forEach((l, k) => {
const b = bogenVon(l, it.w, it.d); const hinge = { x: it.x + b.x * co - b.y * si, y: it.y + b.x * si + b.y * co };
const res = sweep(hinge, (q) => b.a0 + (b.a1 - b.a0) * q + a, b.R, obstacles);
if (res.hit && res.t < 0.85) add(`klappe:${it.id}:${k}`, [it.id, ...(res.hit.item ? [res.hit.item.id] : [res.hit.wall.id])], [roomOf(it)], `Tür ${k + 1} von ${name(it)} geht nur ${Math.round(res.t * b.winkel)}° auf: ${blocker(res.hit)}`, b.winkel * (1 - res.t));
});
}

if (nur) return out;
for (const s of Object.values(p.skylights || {})) { const bad = skyProblem(p, d, s); if (bad) add(`dach:${s.id}`, [s.id], [skyRoom(d, s)], `Dachfenster ${s.id}: ${SKY_PROBLEMS[bad]}`); }
for (const s of Object.values(p.strips || {})) { const bad = stripProblem(p, d, s); if (bad) add(`band:${s.id}`, [s.id], stripRooms(p, d, s), `Lichtband ${s.id}: ${STRIP_PROBLEMS[bad]}`); }
return out;
}

export const onlyFor = (list, { room = null, ids = null } = {}) => list.filter((q) => (!room || q.rooms.includes(room)) && (!ids || q.ids.some((id) => ids.includes(id))));
export function newProblems(before, after) {
const was = new Map(before.map((q) => [q.key, q.amount]));
return after.filter((q) => !was.has(q.key) || q.amount > was.get(q.key) + 1);
}

