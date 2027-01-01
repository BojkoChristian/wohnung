import { deriveAll } from './rooms.js';
import { wallFace, chainAt, measureSide } from './wallspan.js';
import { itemPolys } from './collision.js';
import { leuchteOf } from './furniture-leuchten.js';
import { isKamin } from './kamin.js';
import { isNiche, MIN_REST } from './nische.js';
import { clampOpenings, normalize } from './model.js';
import { fail, r1, box, wallGeo, wallPoint, itemBox, sideFaces, resolve, needRoom, dirOf, DIRS, DIR_DE } from './plan-ref.js';

const TOL = 3;      // cm: so nah an einer Wandfläche gilt „steht an der Wand“
const NEAR = 40;    // cm: Lichtbänder so nah an einer Fläche halten ihren Abstand
const r2 = (v) => Math.round(v * 100) / 100;

export function wandzug(p, ids) {
const out = new Set(ids); const todo = [...ids];
while (todo.length) {
const w = p.walls[todo.pop()]; const g = wallGeo(p, w);
for (const v of Object.values(p.walls)) {
if (out.has(v.id) || ![v.a, v.b].some((n) => n === w.a || n === w.b)) continue;
const h = wallGeo(p, v);
if (Math.abs(g.u.x * h.u.y - g.u.y * h.u.x) < 0.02) { out.add(v.id); todo.push(v.id); }
}
}
return [...out];
}

function inWall(g, it) {
const pts = itemPolys(it).flat();
const t = pts.map((q) => (q.x - g.A.x) * g.u.x + (q.y - g.A.y) * g.u.y); const n = pts.map((q) => (q.x - g.A.x) * g.n.x + (q.y - g.A.y) * g.n.y);
return { t0: Math.min(...t), t1: Math.max(...t), n0: Math.min(...n), n1: Math.max(...n), nc: (it.x - g.A.x) * g.n.x + (it.y - g.A.y) * g.n.y };
}

export function obenauf(p, ids) {
const set = new Set(ids); let more = true;
while (more) {
more = false;
for (const it of Object.values(p.items)) {
if (set.has(it.id) || leuchteOf(it)?.ort === 'decke' || !(it.y0 > 0)) continue;
for (const id of set) {
const o = p.items[id]; if (!o || o.walk) continue; const b = itemBox(o);
if (it.x > b.x0 && it.x < b.x1 && it.y > b.y0 && it.y < b.y1 && it.y0 >= (o.y0 || 0) + o.h * 0.5 - 2 && it.y0 <= (o.y0 || 0) + o.h + 15 && it.w * it.d < o.w * o.d) { set.add(it.id); more = true; break; }
}
}
}
return [...set];
}

export function moveWalls(p, changes) {
const d = deriveAll(p); const notes = [];
const before = { walls: Object.keys(p.walls).sort().join(), nodes: Object.keys(p.nodes).length, rooms: Object.keys(d.rooms).length };
const faces = [];   // je geänderter Wand: Verschiebung beider Flächen entlang der Normale
const nodeMove = new Map();
for (const [wid, c] of changes) {
const w = p.walls[wid]; const g = wallGeo(p, w); const v = c.v || { x: 0, y: 0 }; const thick = c.thick ?? w.thick;
const half = w.hidden ? 0 : thick / 2; const dn = v.x * g.n.x + v.y * g.n.y;
if (Math.abs(v.x * g.u.x + v.y * g.u.y) > 0.01) fail(`Wand ${wid} lässt sich nur quer zu ihrer Richtung verschieben`);
const niches = Object.values(p.openings).filter((o) => o.wallId === wid && isNiche(o)).map((o) => ({ o, depth: o.depth, now: Math.min(o.depth, Math.max(5, thick - MIN_REST)) }));
faces.push({ wid, w, g, thick, niches, L: dn + (half - g.half), R: dn - (half - g.half), mean: dn });
if (Math.hypot(v.x, v.y) > 0.005) for (const n of [w.a, w.b]) {
const old = nodeMove.get(n); if (old && Math.hypot(old.x - v.x, old.y - v.y) > 0.01) fail(`Die Wände an ${n} würden verschieden weit rücken (ungleiche Dicken?): einzeln ändern oder ohne keep`);
nodeMove.set(n, v);
}
}
for (const w of Object.values(p.walls)) {
const a = nodeMove.get(w.a); const b = nodeMove.get(w.b); if (!a && !b) continue;
const g = wallGeo(p, w); const x = g.B.x + (b?.x || 0) - g.A.x - (a?.x || 0); const y = g.B.y + (b?.y || 0) - g.A.y - (a?.y || 0); const len = Math.hypot(x, y);
if (len < 5 || x * g.u.x + y * g.u.y <= 0) fail(`Zu weit: Wand ${w.id} (${r1(g.len)} cm) wäre dann weg`);
if (Math.abs(x * g.u.y - y * g.u.x) / len > 0.002) notes.push(`Wand ${w.id} wird dabei schräg`);
}

const move = new Map();   // Möbel -> { x, y }
const resize = new Map(); // Möbel mit ziehbarer Länge zwischen zwei Wänden
const span = [];
const add = (it, x, y) => {
const m = move.get(it.id) || { x: 0, y: 0 };
for (const [k, v] of [['x', x], ['y', y]]) if (Math.abs(v) > Math.abs(m[k])) m[k] = v;
move.set(it.id, m);
};
for (const it of Object.values(p.items)) {
for (const f of faces) {
const { g, w } = f; if (w.hidden && !it.onWall) continue;
if (w.height > 0 && (it.y0 || 0) >= w.height && !it.onWall) continue;
const q = inWall(g, it);
if (Math.min(q.t1, g.len + g.half) - Math.max(q.t0, -g.half) <= 1 || q.n0 > g.half + TOL || q.n1 < -g.half - TOL) continue;
let delta = Math.abs(q.nc) < g.half - 0.5 ? f.mean : q.nc > 0 ? f.L : f.R;
if (isKamin(it)) delta = Math.abs(q.n1 - g.half) < TOL ? f.L : Math.abs(q.n0 + g.half) < TOL ? f.R : q.nc > 0 ? f.L : f.R;   // bleibt an der Seite, mit der er bündig ist
const niche = f.niches.find(({ o }) => (it.y0 || 0) < (o.sill || 0) + o.height - 1 && (it.y0 || 0) + it.h > (o.sill || 0) + 1 && q.t0 >= o.pos - 1 && q.t1 <= o.pos + o.width + 1 && (o.side === 'R' ? q.n0 < -g.half + 0.5 && q.nc < 0 : q.n1 > g.half - 0.5 && q.nc > 0));
if (niche) { const s = niche.o.side === 'R' ? -1 : 1; delta = (s > 0 ? f.L : f.R) + s * (niche.depth - niche.now); }
if (Math.abs(delta) < 0.005) continue;
const s = q.nc > 0 ? 1 : -1; const far = s > 0 ? q.n1 : q.n0;
const other = !isKamin(it) && Math.abs(q.nc) >= g.half && Object.values(p.walls).find((v) => {
if (v.id === w.id || v.hidden || changes.has(v.id)) return false;
const h = wallGeo(p, v); if (Math.abs(g.u.x * h.u.y - g.u.y * h.u.x) > 0.02) return false;
const at = (h.A.x - g.A.x) * g.n.x + (h.A.y - g.A.y) * g.n.y; if (Math.abs(far - (at - s * h.half)) > TOL) return false;
const ends = [h.A, h.B].map((P) => (P.x - g.A.x) * g.u.x + (P.y - g.A.y) * g.u.y);
return Math.min(q.t1, Math.max(...ends)) - Math.max(q.t0, Math.min(...ends)) > 1;
});
if (other) {
const rad = ((it.rot || 0) * Math.PI) / 180; const along = Math.abs(Math.cos(rad) * g.n.x + Math.sin(rad) * g.n.y);
if ((it.laenge || it.onWall) && along > 0.99) resize.set(it.id, { x: (g.n.x * delta) / 2, y: (g.n.y * delta) / 2, w: -s * delta });
else span.push(`„${it.name}“ (${it.id}) steht zwischen ${w.id} und ${other.id}: bleibt, bitte ansehen`);
continue;
}
add(it, g.n.x * delta, g.n.y * delta);
}
}
for (const [id, m] of resize) { move.delete(id); notes.push(`„${p.items[id].name}“ (${id}) reicht von Wand zu Wand: jetzt ${r1(p.items[id].w + m.w)} statt ${r1(p.items[id].w)} cm lang`); }
for (const id of obenauf(p, [...move.keys()])) if (!move.has(id)) {
const it = p.items[id]; const under = [...move.keys()].find((k) => { const b = itemBox(p.items[k]); return it.x > b.x0 && it.x < b.x1 && it.y > b.y0 && it.y < b.y1; });
if (under) move.set(id, move.get(under));
}
notes.push(...new Set(span));

const strips = [];
for (const s of Object.values(p.strips || {})) for (const q of s.pts) {
for (const f of faces) {
const { g, w } = f; if (w.hidden) continue;
const t = (q.x - g.A.x) * g.u.x + (q.y - g.A.y) * g.u.y; const n = (q.x - g.A.x) * g.n.x + (q.y - g.A.y) * g.n.y; const gap = Math.abs(n) - g.half;
if (t < -g.half || t > g.len + g.half || gap < 0 || gap > NEAR) continue;
const delta = n > 0 ? f.L : f.R; if (Math.abs(delta) < 0.005) continue;
strips.push({ q, x: g.n.x * delta, y: g.n.y * delta, id: s.id }); break;
}
}

const touched = new Set(faces.flatMap((f) => [f.w.a, f.w.b]));
const held = [];
for (const w of Object.values(p.walls)) {
if (!touched.has(w.a) && !touched.has(w.b)) continue;
const list = [...Object.values(p.openings).filter((o) => o.wallId === w.id).map((o) => ({ o, width: o.width, side: measureSide(d, w.id) })), ...Object.values(p.elec || {}).filter((e) => e.wallId === w.id && e.pos != null).map((o) => ({ o, width: 0, side: o.side || 'L' }))];
for (const e of list) { const f = wallFace(p, w.id, e.side); const lo = e.o.pos - f.lo; const hi = f.hi - e.o.pos - e.width; const g = wallGeo(p, w); held.push({ ...e, wid: w.id, from: Math.abs(lo - hi) < 0.5 ? 'stay' : lo < hi ? 'lo' : 'hi', dist: Math.min(lo, hi), world: wallPoint(g, e.o.pos) }); }
}

const origin = new Map(Object.values(p.openings).map((o) => [o.id, o.pos]));
for (const [n, v] of nodeMove) { p.nodes[n].x = r2(p.nodes[n].x + v.x); p.nodes[n].y = r2(p.nodes[n].y + v.y); }
for (const f of faces) {
f.w.thick = f.thick;
for (const { o, depth, now } of f.niches) if (now < depth) { o.depth = now; notes.push(`Nische ${o.id}: nur noch ${r1(now)} cm tief`); }
}
for (const [id, m] of move) { const it = p.items[id]; it.x = r2(it.x + m.x); it.y = r2(it.y + m.y); }
for (const [id, m] of resize) { const it = p.items[id]; it.x = r2(it.x + m.x); it.y = r2(it.y + m.y); it.w = r2(Math.max(5, it.w + m.w)); }
for (const s of strips) { s.q.x = r2(s.q.x + s.x); s.q.y = r2(s.q.y + s.y); }
for (const h of held) {
const f = wallFace(p, h.wid, h.side); const g = wallGeo(p, p.walls[h.wid]);   // gleich weit von beiden Ecken: bleibt, wo es ist
const pos = r2(h.from === 'stay' ? (h.world.x - g.A.x) * g.u.x + (h.world.y - g.A.y) * g.u.y : h.from === 'lo' ? f.lo + h.dist : f.hi - h.dist - h.width);
if (Math.abs(pos - h.o.pos) < 0.02) continue;
const at = chainAt(f, pos, h.width);
if (at.id !== h.wid && h.width) { h.o.wallId = at.id; if (!at.same) { h.o.hinge = h.o.hinge ? 0 : 1; h.o.swing = -(h.o.swing || 1); if (h.o.side) h.o.side = h.o.side === 'R' ? 'L' : 'R'; } }
h.o.pos = at.id !== h.wid && h.width ? at.pos : pos;
}
const sizes = Object.values(p.openings).map((o) => [o, o.width, o.pos]);
const was = new Map(sizes.map(([o]) => [o.id, origin.get(o.id) ?? o.pos]));
clampOpenings(p);
for (const [o, width, pos] of sizes) if (p.openings[o.id] !== o) notes.push(`Öffnung ${o.id} passt nicht mehr und ist weg`); else if (o.width < width - 0.1 || (Math.abs(o.pos - pos) > 0.1 && Math.abs(o.pos - was.get(o.id)) > 0.1)) notes.push(`Öffnung ${o.id} passt nicht mehr ganz: jetzt ${r1(o.width)} cm ab ${r1(o.pos)}`);

normalize(p);
if (Object.keys(p.walls).sort().join() !== before.walls || Object.keys(p.nodes).length !== before.nodes) fail('Dabei würden Wände geteilt oder verschmolzen: kleiner verschieben');
if (Object.keys(deriveAll(JSON.parse(JSON.stringify(p))).rooms).length !== before.rooms) fail('Dabei würden Räume verschwinden oder neue entstehen (Wände kreuzen sich): kleiner verschieben');
return { walls: [...changes.keys()], moved: [...new Set([...move.keys(), ...resize.keys(), ...strips.map((s) => s.id)])], notes: [...new Set(notes)] };
}

export function wallIds(p, d, ref) {
if (Array.isArray(ref)) return [...new Set(ref.flatMap((r) => wallIds(p, d, r)))];
if (['innen', 'inner'].includes(ref)) return Object.values(p.walls).filter((w) => !w.hidden && d.wallSides[w.id]?.L && d.wallSides[w.id]?.R).map((w) => w.id);
return resolve(p, d, ref, { types: ['wall', 'side'] }).ids;
}

export function planMoveWall(p, i) {
const d = deriveAll(p);
let ids = wallIds(p, d, i.wall ?? i.wall_id ?? fail('wall fehlt'));
if (typeof i.wall === 'string' && /[.:]/.test(i.wall)) ids = ids.filter((id) => !p.walls[id].hidden || ids.length === 1);
const thick = i.thickness === undefined ? null : Number(i.thickness);
if (thick !== null && !(thick >= 5 && thick <= 100)) fail('thickness muss zwischen 5 und 100 liegen');
const keep = i.keep && i.keep !== 'axis' ? dirOf(i.keep) || fail('keep: axis, north, south, east oder west') : null;
const moving = i.by !== undefined || i.to !== undefined;
if (!moving && thick === null) fail('by, to oder thickness angeben');
let shift = null;
if (moving) {
const g = wallGeo(p, p.walls[ids[0]]); const axis = Math.abs(g.u.x) < 0.01 ? 'x' : Math.abs(g.u.y) < 0.01 ? 'y' : fail('Schräge Wände kann der Befehl nicht verschieben');
if (i.to !== undefined) { const v = Number(i.to) - g.A[axis]; shift = { x: axis === 'x' ? v : 0, y: axis === 'y' ? v : 0 }; } else {
const by = Number(i.by); if (!Number.isFinite(by)) fail('by ist keine Zahl');
const dir = dirOf(i.direction) || fail(`direction fehlt: ${axis === 'x' ? 'east oder west' : 'north oder south'}`);
if (!DIRS[dir][axis]) fail(`Die Wand läuft ${axis === 'x' ? 'von Norden nach Süden: direction east oder west' : 'von Westen nach Osten: direction north oder south'}`);
shift = { x: DIRS[dir].x * by, y: DIRS[dir].y * by };
}
}
const changes = new Map(ids.map((id) => [id, { thick: thick ?? p.walls[id].thick, v: shift }]));
if (keep) for (const [id, c] of changes) { const grow = (c.thick - p.walls[id].thick) / 2; c.v = { x: (c.v?.x || 0) - DIRS[keep].x * grow, y: (c.v?.y || 0) - DIRS[keep].y * grow }; }
for (const [id, c] of [...changes]) if (c.v && Math.hypot(c.v.x, c.v.y) > 0.005) for (const other of wandzug(p, [id])) if (!changes.has(other)) changes.set(other, { thick: p.walls[other].thick, v: c.v });
return moveWalls(p, changes);
}

export const innerSize = (d, rid) => { const b = box(d.rooms[rid].inner); return { width: r2(b.x1 - b.x0), depth: r2(b.y1 - b.y0) }; };

export function planResize(p, i) {
const results = [];
for (const [key, sides, moveKey] of [['width', ['west', 'east'], 'move'], ['depth', ['north', 'south'], 'move_depth']]) {
if (i[key] === undefined) continue;
const d = deriveAll(p); const rid = needRoom(p, d, i.room);
const now = innerSize(d, rid)[key]; const rel = typeof i[key] === 'string' && /^\s*[+-]/.test(i[key]); const want = rel ? now + Number(i[key]) : Number(i[key]);
if (!(want >= 30 && want <= 5000)) fail(`${key}: Zahl in cm oder „+10“`);
if (Math.abs(want - now) < 0.05) continue;
const info = sides.map((dir) => {
const fs = sideFaces(d, rid, dir); const extreme = DIRS[dir].x + DIRS[dir].y > 0 ? Math.max(...fs.map((f) => f.at)) : Math.min(...fs.map((f) => f.at));
const ids = [...new Set(fs.filter((f) => Math.abs(f.at - extreme) < 0.6).map((f) => f.wid))];
const zug = wandzug(p, ids); const outer = zug.some((id) => !p.walls[id].hidden && !(d.wallSides[id]?.L && d.wallSides[id]?.R) && ids.includes(id));
const neighbours = [...new Set(zug.flatMap((id) => Object.values(d.wallSides[id] || {})).filter((r) => r !== rid))].map((r) => p.rooms[r].name);
return { dir, ids, outer, text: `${DIR_DE[dir]} (${ids.join(', ')}; ${outer ? 'Außenwand' : `grenzt an ${neighbours.join(', ')}`})` };
});
const asked = i[moveKey] ?? (key === 'depth' && i.width === undefined ? i.move : undefined);
let side = asked && info.find((s) => s.dir === dirOf(asked));
if (asked && !side) fail(`${moveKey}: ${sides.join(' oder ')}`);
if (!side) { const inner = info.filter((s) => !s.outer && s.ids.length); side = inner.length === 1 ? inner[0] : fail(`Welche Wand soll sich bewegen? ${moveKey}: ${info.map((s) => s.text).join(' oder ')}`); }
if (!side.ids.length) fail(`Im ${DIR_DE[side.dir]} ist keine Wand`);
const v = { x: DIRS[side.dir].x * (want - now), y: DIRS[side.dir].y * (want - now) };
const res = moveWalls(p, new Map(wandzug(p, side.ids).map((id) => [id, { thick: p.walls[id].thick, v }])));
const got = innerSize(deriveAll(JSON.parse(JSON.stringify(p))), rid)[key];
if (Math.abs(got - want) > 0.2) fail(`Das ergäbe ${r1(got)} statt ${r1(want)} cm (Raum ist nicht rechteckig): Wand mit move_wall verschieben`);
results.push({ ...res, side: side.dir });
}
if (!results.length) fail('width oder depth angeben (anders als jetzt)');
return { walls: results.flatMap((r) => r.walls), moved: [...new Set(results.flatMap((r) => r.moved))], notes: results.flatMap((r) => r.notes) };
}
