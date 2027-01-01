import { lineIntersect, polyArea, pointInPoly, dist } from './geom2d.js';
import { wallLen } from './model.js';
import { assignRooms } from './roommemory.js';
import { Ceiling } from './ceiling.js';
import { houseRoof, roofCeiling } from './roof.js';
import { purlinSegments, notePurlins } from './pfetten.js';
import { dividerCorner, halfOf, linked } from './dividers.js';
import { skyAreas } from './skyarea.js';
import { syncKamine } from './kamin.js';
import { syncStuetzen } from './stuetze.js';
import { leibungen, syncBaenke } from './leibung.js';

const MIN_AREA = 5000;   // cm², darunter ist es kein Raum (0,5 m²)
const MIN_PART = 100;    // Teile neben einem Raumteiler dürfen kleiner sein, sonst fehlten dort Boden und Decke

export function detectFaces(p, skip = null) {
const walls = new Map(Object.entries(p.walls).filter(([id]) => !skip?.has(id)));
for (let changed = true; changed;) {
changed = false;
const deg = new Map();
for (const w of walls.values()) { deg.set(w.a, (deg.get(w.a) || 0) + 1); deg.set(w.b, (deg.get(w.b) || 0) + 1); }
for (const [id, w] of walls) if (deg.get(w.a) === 1 || deg.get(w.b) === 1) { walls.delete(id); changed = true; }
}
const out = new Map();   // Knoten -> Halbkanten, nach Winkel sortiert
const hes = [];
for (const w of walls.values()) {
for (const [a, b] of [[w.a, w.b], [w.b, w.a]]) {
const A = p.nodes[a];
const B = p.nodes[b];
const he = { wid: w.id, a, b, ang: Math.atan2(B.y - A.y, B.x - A.x), fwd: a === w.a, used: false };
hes.push(he);
if (!out.has(a)) out.set(a, []);
out.get(a).push(he);
}
}
for (const list of out.values()) list.sort((x, y) => x.ang - y.ang);
const next = (he) => {
const list = out.get(he.b);
const i = list.findIndex((o) => o.b === he.a && o.wid === he.wid);
return list[(i - 1 + list.length) % list.length];
};
const faces = []; faces.around = out;
for (const start of hes) {
if (start.used) continue;
const loop = [];
let he = start;
let guard = 0;
while (!he.used && guard++ < 5000) { he.used = true; loop.push(he); he = next(he); }
if (he !== start) continue;
const center = loop.map((h) => ({ x: p.nodes[h.a].x, y: p.nodes[h.a].y }));
const area = polyArea(center);
if (area > MIN_AREA || (area > MIN_PART && loop.some((h) => p.walls[h.wid].hidden))) faces.push({ loop, center, area });
}
return faces;
}

export function insetPolygon(p, loop, around, step = false) {
const lines = loop.map((h) => {
const A = p.nodes[h.a];
const B = p.nodes[h.b];
const l = dist(A, B) || 1;
const d = { x: (B.x - A.x) / l, y: (B.y - A.y) / l };
const n = { x: -d.y, y: d.x };
const t = halfOf(p.walls[h.wid]);
return { P: { x: A.x + n.x * t, y: A.y + n.y * t }, d, n, A, h };
});
const corners = lines.map((cur, i) => {
const prev = lines[(i - 1 + lines.length) % lines.length];
if (around && (p.walls[cur.h.wid].hidden || p.walls[prev.h.wid].hidden)) return dividerCorner(p, prev.h, cur.h, around.get(cur.h.a));
const q = lineIntersect(prev.P, prev.d, cur.P, cur.d); if (q) return [q];
const t = halfOf(p.walls[prev.h.wid]);   // step: gerade weiter mit anderer Dicke ergibt einen Absatz statt einer schrägen Kante
return step && Math.abs(t - halfOf(p.walls[cur.h.wid])) > 0.01 ? [{ x: cur.A.x + prev.n.x * t, y: cur.A.y + prev.n.y * t }, cur.P] : [cur.P];
});
return { pts: corners.flat(), edges: corners.map((c, i) => [c.at(-1), corners[(i + 1) % corners.length][0]]), lines };
}

export function defaultRoom(id, n) {
return {
id, name: `Raum ${n}`, height: 250, wallIds: [],
slope: { on: false, angle: 21, low: [], lowHeight: 160, capOn: true, capHeight: 250 },
floor: { mat: 'default', z: 0 }, ceilingMat: 'putz-weiss',
};
}

export function deriveAll(p) {
const faces = detectFaces(p);
const list = assignRooms(p, faces, (id, n) => ({ ...defaultRoom(id, n), height: p.meta.height }));
const rooms = {};
faces.forEach((f, fi) => {
const { pts, edges, lines } = insetPolygon(p, f.loop, faces.around);
const ok = polyArea(pts) > 0; const inner = ok ? pts : f.center;
rooms[list[fi].id] = { room: list[fi], loop: f.loop, center: f.center, inner, faces: ok ? edges : f.center.map((q, i) => [q, f.center[(i + 1) % f.center.length]]), lines, area: polyArea(inner) / 1e4, areaCenter: f.area / 1e4 };
});
const wallSides = {};
for (const d of Object.values(rooms)) {
for (const h of d.loop) {
wallSides[h.wid] = wallSides[h.wid] || {};
wallSides[h.wid][h.fwd ? 'L' : 'R'] = d.room.id;
}
}
const derived = { rooms, wallSides, roof: houseRoof(p, rooms, wallSides) };
for (const d of Object.values(rooms)) { d.follows = !!derived.roof && !d.room.ownCeiling; d.ceilingAt = new Ceiling(...(d.follows ? roofCeiling(derived.roof, d.room) : ceilingPlanes(d))); }
derived.purlins = purlinSegments(derived); notePurlins(p, derived);
derived.freeWalls = {};   // Wände, die frei im Raum stehen oder in ihn hineinragen: Raum, nach dessen Boden und Decke sie sich richten
for (const w of Object.values(p.walls)) if (!wallSides[w.id]) { const A = p.nodes[w.a]; const B = p.nodes[w.b]; const rid = roomAt(derived, { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 }); if (rid) derived.freeWalls[w.id] = rid; }
joinRooms(p, derived);
syncKamine(p, derived); syncStuetzen(p, derived);
derived.leibungen = leibungen(p, derived); syncBaenke(p, derived);
return derived;
}

function joinRooms(p, derived) {
const open = linked(p, derived, () => true);
for (const d of Object.values(derived.rooms)) d.open = open.get(d.room.id);
skyAreas(p, derived);
}

function ceilingPlanes(d) {
const r = d.room; const s = r.slope; const z = floorZ(r); const line = s?.on && slopeLine(d, s);
if (!line) return [[], z + r.height];
const tan = Math.tan((s.angle * Math.PI) / 180); const base = z + s.lowHeight;
return [[{ P: line.P, n: line.n, tan, base }], s.capOn && tan > 0 ? Math.max(base, z + s.capHeight) : Infinity];
}
function slopeLine(d, s) {
const low = (s.low || []).find((id) => d.room.wallIds.includes(id));
if (low) return d.lines.find((l) => l.h.wid === low);
if (!s.line) return null;
const [x0, y0, x1, y1] = s.line; const l = Math.hypot(x1 - x0, y1 - y0); if (!l) return null;
return { P: { x: x0, y: y0 }, n: { x: -(y1 - y0) / l, y: (x1 - x0) / l } };
}

export const floorZ = (r) => (Number.isFinite(r?.floor?.z) ? r.floor.z : 0);

export function roomFloorAt(derived, P) {
const rid = roomAt(derived, P);
return rid ? floorZ(derived.rooms[rid].room) : 0;
}

function roomsAt(derived, w) {
const { L, R } = derived.wallSides[w.id] || {}; const free = derived.freeWalls?.[w.id];
return [...new Set([L, R, L || R ? null : free])].filter((rid) => derived.rooms[rid]);
}

export function wallZ(derived, w) {
const zs = roomsAt(derived, w).map((rid) => floorZ(derived.rooms[rid].room));
return { base: Math.min(0, ...zs), open: zs.length ? Math.max(...zs) : 0 };
}

export const ceilingAt = (derived, rid, x, y) => {
const d = derived.rooms[rid];
return d ? d.ceilingAt.fn(x, y) : 250;
};

export function roomAt(derived, P) {
for (const d of Object.values(derived.rooms)) if (pointInPoly(P, d.center)) return d.room.id;
return (P.bank && derived.leibungen?.[P.bank.id]?.rid) || null;   // Möbel auf einer tiefen Fensterbank: gehört zum Raum davor
}

export function wallTopAt(p, derived, w, t) {
const A = p.nodes[w.a];
const B = p.nodes[w.b];
const len = wallLen(p, w) || 1;
const x = A.x + ((B.x - A.x) * t) / len;
const y = A.y + ((B.y - A.y) * t) / len;
const hs = roomsAt(derived, w).map((rid) => ceilingAt(derived, rid, x, y));
return hs.length ? Math.max(...hs) : p.meta.height;
}

export function wallTopFace(derived, w, x, y) {
const ds = roomsAt(derived, w).map((rid) => derived.rooms[rid]);
return ds.length ? Math.max(...ds.map((d) => { const h = d.ceilingAt.fn(x, y); return d.follows ? Math.min(h, derived.roof.shape.fn(x, y)) : h; })) : null;
}

export function topBreaks(p, derived, w) {
const A = p.nodes[w.a];
const B = p.nodes[w.b];
const len = wallLen(p, w);
const set = new Set([0, len]);
const sides = derived.wallSides[w.id] || {};
for (const rid of roomsAt(derived, w)) for (const t of derived.rooms[rid].ceilingAt.breaks(A, B)) set.add(t);
let ts = [...set].sort((a, b) => a - b);
if (sides.L && sides.R) {
const extra = [];
for (let i = 0; i < ts.length - 1; i++) {
const f = (t) => ceilingAt(derived, sides.L, ...at(A, B, len, t)) - ceilingAt(derived, sides.R, ...at(A, B, len, t));
const f0 = f(ts[i]);
const f1 = f(ts[i + 1]);
if (f0 * f1 < 0) extra.push(ts[i] + (ts[i + 1] - ts[i]) * (f0 / (f0 - f1)));
}
ts = [...ts, ...extra].sort((a, b) => a - b);
}
return ts;
}
const at = (A, B, len, t) => [A.x + ((B.x - A.x) * t) / len, A.y + ((B.y - A.y) * t) / len];
