import { polyArea, polyOverlap } from './geom2d.js';
import { halfOf } from './dividers.js';

const KEEP = 24;          // so viele verschwundene Räume bleiben gemerkt
const KEEP_OUTLINES = 5;
const SAME = 0.5;         // Übereinstimmung (gemeinsame durch gesamte Fläche), ab der ein Umriss als derselbe Raum gilt
const LOW_MAX = 60;       // cm: so weit darf die neue niedrige Wand neben der alten liegen

const clone = (o) => JSON.parse(JSON.stringify(o));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const r1 = (v) => Math.round(v * 10) / 10;
const xy = (outline) => outline.map(([x, y]) => ({ x, y }));
const area = (outline) => Math.abs(polyArea(xy(outline)));
const overlap = (a, b) => polyOverlap(xy(a), xy(b));
const iou = (a, b) => { const o = overlap(a, b); return o / (area(a) + area(b) - o || 1); };
const place = (e) => e.outlines.reduce((a, b) => (area(b) < area(a) ? b : a));
const bare = ({ id, wallIds, shape, ...rest }) => { void id; void wallIds; void shape; return clone(rest); };
const surface = (r) => { const { name, elecType, part, ...rest } = bare(r); void name; void elecType; void part; if (rest.slope) delete rest.slope.line; return rest; };
const plain = (r) => /^Raum \d+$/.test(r.name) && (r.floor?.mat || 'default') === 'default' && !r.floor?.z && !r.slope?.on && !r.ownCeiling && !r.noSockel && !r.open && !r.toPurlin && !r.gap && (r.ceilingMat || 'putz-weiss') === 'putz-weiss' && !r.elecType;

function lineGap(a, b) {
const ax = a[2] - a[0]; const ay = a[3] - a[1]; const la = Math.hypot(ax, ay); const lb = Math.hypot(b[2] - b[0], b[3] - b[1]);
if (!la || !lb || (ax * (b[2] - b[0]) + ay * (b[3] - b[1])) / (la * lb) < 0.985) return Infinity;
const t = (x, y) => ((x - a[0]) * ax + (y - a[1]) * ay) / la;
if (Math.min(la, t(b[2], b[3])) - Math.max(0, t(b[0], b[1])) < Math.min(la, lb) / 2) return Infinity;
const gap = Math.abs(((b[0] + b[2]) / 2 - a[0]) * ay - ((b[1] + b[3]) / 2 - a[1]) * ax) / la;
return gap <= LOW_MAX ? gap : Infinity;
}

function along(p, id, ref, off = 0) {
const w = p.walls[id]; let A = p.nodes[w.a]; let B = p.nodes[w.b];
if ((B.x - A.x) * (ref[2] - ref[0]) + (B.y - A.y) * (ref[3] - ref[1]) < 0) [A, B] = [B, A];
const l = Math.hypot(B.x - A.x, B.y - A.y) || 1; const nx = (-(B.y - A.y) / l) * off; const ny = ((B.x - A.x) / l) * off;
return [A.x + nx, A.y + ny, B.x + nx, B.y + ny];
}

function trackLow(r, edges, known = {}, p) {
const s = r.slope; const low = s?.low; if (!low?.length) return null;
const mine = (ids) => ids.some((id) => edges.some((e) => e.wid === id));
const ref = (id) => s.line || known[id];
if (!mine(low) && (s.line || (s.on && low.some((id) => r.wallIds?.includes(id))))) {
const id = low.find((q) => p.walls[q] && ref(q));
if (id) { s.line = along(p, id, ref(id), halfOf(p.walls[id])); return Object.fromEntries(low.filter((q) => p.walls[q] && ref(q)).map((q) => [q, along(p, q, ref(q)).map(r1)])); }
}
const at = {};
for (const id of low) {
const here = edges.find((e) => e.wid === id);
if (here) { at[id] = here.seg; continue; }
const near = known[id] && !p.walls[id] ? edges.filter((e) => !low.includes(e.wid) && !at[e.wid]).map((e) => ({ ...e, gap: lineGap(known[id], e.seg) })).filter((e) => e.gap < Infinity).sort((a, b) => a.gap - b.gap) : [];
if (near.length) for (const e of near) { if (e.gap < near[0].gap + 3) at[e.wid] = e.seg; } else at[id] = known[id] || null;   // noch keine da: alte Lage behalten
}
if (s.line && !mine(Object.keys(at))) {   // Wand am anderen Teil gelöscht: Linie bleibt, eine neue Wand an derselben Stelle führt sie weiter
const again = Object.keys(p.walls).map((id) => { const seg = along(p, id, s.line); return { id, seg: seg.map(r1), gap: lineGap(s.line, seg) }; }).filter((e) => e.gap <= 30).sort((a, b) => a.gap - b.gap)[0];
if (again) { s.low = [again.id]; s.line = along(p, again.id, s.line, halfOf(p.walls[again.id])); return { [again.id]: again.seg }; }
} else delete s.line;
if (!same(Object.keys(at), low)) s.low = Object.keys(at);
for (const id of Object.keys(at)) if (!at[id]) delete at[id];
return Object.keys(at).length ? at : null;
}

function takeOver(e, now, nowLow) {
if (!now || !e.base) return;
const cur = surface(now);
const merge = (to, a, b) => { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (k !== 'slope' && !same(a[k], b[k])) { if (k === 'floor' && to.floor && a.floor && b.floor) merge(to.floor, a.floor, b.floor); else if (b[k] === undefined) delete to[k]; else to[k] = clone(b[k]); } };
merge(e.room, e.base, cur);
const { low: l0 = [], ...s0 } = e.base.slope || {}; const { low: l1 = [], ...s1 } = cur.slope || {};
const kept = same(s0, s1) && (l1.some((id) => l0.includes(id)) || same(l0, l1));
if (e.room.part) {
if (kept) return;
e.room.slope = clone(now.slope); e.low = clone(nowLow || {}); const seg = Object.values(e.low)[0]; if (s1.on && seg && !e.room.slope.line) e.room.slope.line = seg;
return;
}
if (!s1.on || kept) return;
const o = place(e); const edges = o.map((a, i) => [...a, ...o[(i + 1) % o.length]]);
if (Object.values(nowLow || {}).some((seg) => edges.some((q) => lineGap(seg, q) < 3))) { e.room.slope = clone(cur.slope); e.low = clone(nowLow); }
}

function match(old, mem, F) {
const out = F.map(() => null); const taken = new Set();
const give = (i, id) => { if (out[i] || taken.has(id)) return; out[i] = id; taken.add(id); };
const open = () => F.map((f, i) => ({ f, i })).filter(({ i }) => !out[i]);
const greedy = (c) => { c.sort((a, b) => b.s - a.s || (b.t || 0) - (a.t || 0)); for (const q of c) give(q.i, q.id); };
const walls = (r) => r.wallIds || [];
const share = (f, r) => { let n = 0; for (const id of f.ids) if (walls(r).includes(id)) n++; return n / (f.ids.length + walls(r).length - n || 1); };
const left = () => old.filter((r) => !taken.has(r.id));

const depth = (r, rs) => { let n = 0; const seen = new Set([r.id]); for (let q = r.part; q && !seen.has(q); q = old.find((o) => o.id === q)?.part) { seen.add(q); if (rs.some((o) => o.id === q)) n++; } return n; };
const largest = (rs) => { for (const r of rs) { const parts = r.shape ? open().filter(({ f }) => overlap(f.pts, r.shape.outline) >= area(f.pts) * 0.9) : []; if (parts.length > 1) give(parts.sort((a, b) => area(b.f.pts) - area(a.f.pts))[0].i, r.id); } };

const key = (ids) => [...ids].sort().join('|'); const byKey = new Map(old.map((r) => [key(walls(r)), r.id]));
F.forEach((f, i) => { const id = byKey.get(key(f.ids)); if (id) give(i, id); });
if (F.every((f, i) => out[i]) && taken.size === old.length) return out;

for (const { f, i } of open()) {
let s = left().filter((r) => r.shape && walls(r).some((w) => f.ids.includes(w)) && overlap(r.shape.outline, f.pts) >= area(r.shape.outline) / 2);
for (let n = -1; n !== s.length;) { n = s.length; const cur = s; s = cur.filter((r) => walls(r).every((w) => f.ids.includes(w) || cur.some((o) => o !== r && walls(o).includes(w)))); }
if (s.length < 2) continue;
s.sort((a, b) => depth(a, s) - depth(b, s) || plain(a) - plain(b) || area(b.shape.outline) - area(a.shape.outline));
give(i, s[0].id); for (const r of s) taken.add(r.id);
}
const holds = (id) => mem.some((e) => e.into === id);
const byWalls = (min, rs) => greedy(open().flatMap(({ f, i }) => rs.map((r) => ({ i, id: r.id, s: share(f, r), r, f })).filter((c) => c.s > 0 && c.s >= min && (c.s >= 0.5 || !c.r.shape || overlap(c.r.shape.outline, c.f.pts) > 0))));
largest(left().filter((r) => !holds(r.id)));
byWalls(0.5, left().filter((r) => !holds(r.id)));
const byShape = (es, fs) => greedy(es.flatMap((e, t) => e.outlines.flatMap((o) => fs.map(({ f, i }) => ({ i, id: e.id, s: iou(o, f.pts), t })))).filter((c) => c.s >= SAME));
for (const r of left()) {
if (!r.shape || !holds(r.id)) continue;
const parts = open().filter(({ f }) => overlap(f.pts, r.shape.outline) >= area(f.pts) / 2);
if (parts.length > 1) byShape(mem.filter((e) => e.id === r.id || (e.into === r.id && e.room)), parts);
}
largest(left());
byWalls(0, left());
byShape(left().filter((r) => r.shape).map((r) => ({ id: r.id, outlines: [r.shape.outline] })), open());
const gone = () => mem.filter((e) => e.room && !taken.has(e.id));
byShape(gone(), open());
for (const { f, i } of open()) {
const s = gone().map((e) => ({ e, a: area(place(e)), o: overlap(place(e), f.pts) })).filter((q) => q.o >= q.a * 0.8);
if (s.reduce((n, q) => n + q.o, 0) < 0.6 * area(f.pts)) continue;
s.sort((a, b) => plain(a.e.room) - plain(b.e.room) || b.a - a.a); give(i, s[0].e.id);
}
return out;
}

function inherit(fresh, f, from, outlineOf, rooms) {
const a = area(f.pts);
const host = [...from.keys()].map((id) => ({ id, o: outlineOf(id) })).filter((q) => q.o).map((q) => ({ ...q, s: overlap(q.o, f.pts) / a })).filter((q) => q.s >= SAME)
.sort((x, y) => (Math.abs(x.s - y.s) > 0.05 ? y.s - x.s : area(x.o) - area(y.o)))[0];
if (!host) return fresh;
const r = clone(from.get(host.id)); r.id = fresh.id; r.part = host.id;
if (/^Raum \d+$/.test(r.name)) r.name = fresh.name;
else { const base = r.name.replace(/ \d+$/, ''); const used = new Set(rooms.map((q) => q.name)); let k = 2; while (used.has(`${base} ${k}`)) k++; r.name = `${base} ${k}`; }
if (!r.slope?.on && r.slope) r.slope = { ...r.slope, low: [] };
return r;
}

export function assignRooms(p, faces, create) {
const F = faces.map((f) => ({
ids: [...new Set(f.loop.map((h) => h.wid))], pts: f.center.map((q) => [r1(q.x), r1(q.y)]),
edges: f.loop.map((h) => ({ wid: h.wid, seg: [p.nodes[h.a].x, p.nodes[h.a].y, p.nodes[h.b].x, p.nodes[h.b].y].map(r1) })),
}));
const before = p.rooms; const old = Object.values(before); const memory = p.roomMemory || [];
const ids = match(old, memory, F);
const was = Object.fromEntries(old.map((r) => [r.id, r.shape?.outline]));
const still = ids.every(Boolean) && ids.length === old.length && ids.every((id, i) => before[id] && same(was[id], F[i].pts));

const mem = new Map(memory.map((e) => [e.id, { ...e }]));
const outline = (id, o) => { const e = mem.get(id) || { id, outlines: [] }; if (!e.outlines.some((q) => same(q, o))) e.outlines = [...e.outlines, clone(o)]; if (e.outlines.length > KEEP_OUTLINES) e.outlines.splice(1, 1); return e; };
for (const r of old) {   // verschwunden: merken, neueste zuletzt
if (ids.includes(r.id) || !r.shape) continue;
const e = outline(r.id, r.shape.outline); mem.delete(r.id);
mem.set(r.id, { id: r.id, room: bare(r), ...(r.shape.low ? { low: clone(r.shape.low) } : {}), outlines: e.outlines });
}
const rooms = {}; let n = old.length;
const now = (id) => { const r = rooms[id] || before[id]; return r ? [r, r.shape?.low] : [mem.get(id)?.room, mem.get(id)?.low]; };
const revive = (e) => {
takeOver(e, ...now(e.into)); const { room, low } = e; mem.set(e.id, { id: e.id, outlines: e.outlines });
return { id: e.id, ...clone(room), shape: { low } };
};
const list = []; const from = new Map();   // from: Räume, wie sie vor dieser Änderung waren (für das Erben beim Teilen)
const split = ids.includes(null); const place0 = (id) => was[id] || (memory.find((e) => e.id === id && e.room) ? place(memory.find((e) => e.id === id)) : null);
const settle = (r, i) => {
const f = F[i]; const low = trackLow(r, f.edges, r.shape?.low, p);
r.wallIds = f.ids; r.shape = { outline: f.pts, ...(low ? { low } : {}) };
rooms[r.id] = r; list[i] = r;
};
F.forEach((f, i) => {
const id = ids[i]; const r = before[id] || (mem.get(id)?.room && revive(mem.get(id))); if (!r) return;
if (split) from.set(r.id, clone(r));
settle(r, i);
});
F.forEach((f, i) => {
if (list[i]) return;
let id; do { n++; id = `r${n}`; } while (before[id] || rooms[id] || mem.has(id));
settle(inherit(create(id, n), f, from, place0, Object.values(rooms)), i);
});
p.rooms = Object.fromEntries(list.map((r) => [r.id, r]));
const adopt = () => { for (const r of list) for (let k = 0; r.part && !rooms[r.part] && k < 50; k++) { const e = mem.get(r.part); if (e?.into && e.into !== r.id) r.part = e.into; else { if (!e?.room || e.into) delete r.part; break; } } return list; };
if (still || !mem.size) return adopt();

for (const e of mem.values()) {   // in welchem Raum liegt jeder Verschwundene jetzt?
if (!e.room) continue;
const o = place(e); const host = list.filter((r) => overlap(o, r.shape.outline) >= area(o) / 2).sort((a, b) => area(a.shape.outline) - area(b.shape.outline))[0];
if (host?.id === e.into || (!host && !rooms[e.into] && mem.get(e.into)?.room)) continue;   // unverändert, oder der gemeinsame Raum ist selbst gerade offen
if (e.into) takeOver(e, ...now(e.into));
delete e.into; delete e.base;
if (!host) continue;
e.into = host.id; e.base = surface(host);
if (was[host.id] && !same(was[host.id], host.shape.outline)) mem.set(host.id, outline(host.id, was[host.id]));
}
const bareSlope = (r) => ({ ...r, slope: { ...r.slope, low: 0, line: 0 } });
const copy = (e) => e.room.part && e.into && e.base && same(bareSlope(surface(e.room)), bareSlope(e.base)) && e.room.elecType === now(e.into)[0]?.elecType && (/^Raum \d+$/.test(e.room.name) || e.room.name.replace(/ \d+$/, '') === now(e.into)[0]?.name.replace(/ \d+$/, ''));
for (const e of [...mem.values()]) if (e.room && copy(e)) mem.delete(e.id);
const gone = [...mem.values()].filter((e) => e.room); const over = gone.length - KEEP;
if (over > 0) for (const e of [...gone.filter((q) => plain(q.room)), ...gone.filter((q) => !plain(q.room))].slice(0, over)) mem.delete(e.id);
for (const e of mem.values()) if (!e.room && ![...mem.values()].some((q) => q.into === e.id)) mem.delete(e.id);
for (const e of mem.values()) if (e.into && !rooms[e.into] && !mem.get(e.into)?.room) { delete e.into; delete e.base; }
p.roomMemory = [...mem.values()];
return adopt();
}
