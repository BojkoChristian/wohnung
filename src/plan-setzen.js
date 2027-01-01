import { roomAt } from './rooms.js';
import { bauVorlage } from './engine/moebel.js';
import { openingDefaults, addItem, ITEM_PRESETS } from './model.js';
import { itemPolys } from './collision.js';
import { leuchteOf } from './furniture-leuchten.js';
import { measureSide } from './wallspan.js';
import { isNiche, nischenSeite } from './nische.js';
import { bankStelle, lage, ort, rand } from './leibung.js';
import { fail, r1, box, mid, wallGeo, openingBox, skyBox, resolve, resolveAll, nenntMehrere, findRoom, needRoom, mainFace, dirOf, DIRS } from './plan-ref.js';
import { vorlageFuer } from './plan-katalog.js';
import { suchePlatz, suchtPlatz } from './plan-platz.js';
import { obenauf, wandzug } from './plan-wand.js';
import { stuetzeSetzen } from './plan-stuetze.js';

const TOL = 3;
const r2 = (v) => Math.round(v * 100) / 100;
const deg = (v) => (v * 180) / Math.PI;
const rot360 = (v) => ((Math.round(v * 100) / 100 % 360) + 360) % 360;
const FACING = { south: 0, west: 90, north: 180, east: 270 };
const halfExt = (w, d, rot, k) => { const a = (rot * Math.PI) / 180; return k === 'x' ? (Math.abs(Math.cos(a)) * w + Math.abs(Math.sin(a)) * d) / 2 : (Math.abs(Math.sin(a)) * w + Math.abs(Math.cos(a)) * d) / 2; };
const lohi = (b, k) => (k === 'x' ? [b.x0, b.x1] : [b.y0, b.y1]);
const other = (k) => (k === 'x' ? 'y' : 'x');
const SIDE_KEYS = { x: ['west', 'east'], y: ['north', 'south'] };
const isRow = (s) => s && typeof s === 'object' && (s.spread !== undefined || s.spacing !== undefined);

function between(a, b, k) {
const [a0, a1] = lohi(a, k); const [b0, b1] = lohi(b, k);
return a1 <= b0 ? [a1, b0] : b1 <= a0 ? [b1, a0] : [(a0 + a1) / 2, (b0 + b1) / 2].sort((x, y) => x - y);
}
function cutRoom(d, rid, k, v) {
const pts = d.rooms[rid].inner; const q = other(k); const whole = lohi(box(pts), k); if (v === undefined) return whole;
const at = pts.flatMap((a, i) => { const b = pts[(i + 1) % pts.length]; return (a[q] - v) * (b[q] - v) < 0 ? [a[k] + ((b[k] - a[k]) * (v - a[q])) / (b[q] - a[q])] : []; }).sort((x, y) => x - y);
let best = null; for (let i = 0; i + 1 < at.length; i += 2) if (!best || at[i + 1] - at[i] > best[1] - best[0]) best = [at[i], at[i + 1]];
return best || whole;
}

function coords(ctx, spec, k, { half = 0, cur, cross, count = 1, room } = {}) {
if (spec === undefined || spec === null) return undefined;
const { p, derived } = ctx.store;
const rect = (ref) => { if (typeof ref === 'number') return { x0: ref, x1: ref, y0: ref, y1: ref }; return resolve(p, derived, ref, { room, along: cross ?? null }).rect; };
const center = (ref) => { const [a, b] = lohi(rect(ref), k); return (a + b) / 2; };
if (typeof spec === 'number') return Array(count).fill(spec);
if (typeof spec === 'string') return Array(count).fill(center(spec));
const off = Number(spec.offset) || 0; const gap = Number(spec.gap) || 0; let out;
const keys = Object.keys(spec).filter((x) => !['offset', 'gap'].includes(x));
for (const key of keys) if (!['between', 'center', 'spread', 'spacing'].includes(key)) {
const m = key.match(/^(?:(west|east|north|south)_of|flush_(west|east|north|south))$/);
if (!m) fail(`${k}: „${key}“ kenne ich nicht (center, between, spread, spacing, ${SIDE_KEYS[k].map((s) => `${s}_of, flush_${s}`).join(', ')})`);
if (!SIDE_KEYS[k].includes(m[1] || m[2])) fail(`${k}: „${key}“ gehört zur anderen Achse`);
const [lo, hi] = lohi(rect(spec[key]), k); const low = (m[1] || m[2]) === SIDE_KEYS[k][0];
out = Array(count).fill(m[1] ? (low ? lo - gap - half : hi + gap + half) : (low ? lo + gap + half : hi - gap - half));
}
if (spec.between) {
if (!Array.isArray(spec.between) || spec.between.length !== 2) fail(`${k}: between braucht zwei Bezüge`);
const [a, b] = between(rect(spec.between[0]), rect(spec.between[1]), k); out = Array(count).fill((a + b) / 2);
} else if (spec.spread !== undefined) {
let range;
if (Array.isArray(spec.spread)) range = between(rect(spec.spread[0]), rect(spec.spread[1]), k);
else { const hit = resolve(p, derived, spec.spread, { room }); range = hit.type === 'room' ? cutRoom(derived, hit.id, k, cross) : lohi(hit.rect, k); }
const [a, b] = [range[0] + gap, range[1] - gap]; out = Array.from({ length: count }, (_, n) => a + ((b - a) * (n + 0.5)) / count);
} else if (spec.spacing !== undefined) {
const c = spec.center !== undefined ? center(spec.center) : cur ?? fail(`${k}: spacing braucht center`);
out = Array.from({ length: count }, (_, n) => c + (n - (count - 1) / 2) * Number(spec.spacing));
} else if (spec.center !== undefined) out = Array(count).fill(center(spec.center));
if (!out) { if (!keys.length && cur !== undefined) out = Array(count).fill(cur); else fail(`${k}: kein Bezug angegeben`); }
return out.map((v) => v + off);
}

export function backing(p, it) {
const pts = itemPolys(it).flat(); const out = []; const a = ((it.rot || 0) * Math.PI) / 180;
for (const w of Object.values(p.walls)) {
if (w.hidden) continue; const g = wallGeo(p, w);
const k = Math.abs(g.u.x) < 0.01 ? 'x' : Math.abs(g.u.y) < 0.01 ? 'y' : null; if (!k) continue;
const t = pts.map((q) => (q.x - g.A.x) * g.u.x + (q.y - g.A.y) * g.u.y); const touch = Math.min(Math.max(...t), g.len) - Math.max(Math.min(...t), 0); if (touch <= 1) continue;
const s = it[k] >= g.A[k] ? 1 : -1; const c = g.A[k] + s * g.half; const edge = Math.min(...pts.map((q) => (q[k] - c) * s));
if (Math.abs(edge) > TOL) continue;
const n = k === 'x' ? { x: s, y: 0 } : { x: 0, y: s };
const local = { x: -n.x * Math.cos(a) - n.y * Math.sin(a), y: n.x * Math.sin(a) - n.y * Math.cos(a) };
out.push({ n, k, c, wid: w.id, touch, local: { x: Math.round(local.x), y: Math.round(local.y) } });
}
return out.sort((x, y) => (y.local.y === -1 ? 1 : 0) - (x.local.y === -1 ? 1 : 0) || y.touch - x.touch);
}
function wallTarget(ctx, ref, { room, from } = {}) {
const { p, derived } = ctx.store; const hit = resolve(p, derived, ref, { types: ['wall', 'side'], room });
if (hit.type === 'side') {
const v = DIRS[hit.dir]; const k = v.x ? 'x' : 'y'; const main = mainFace(hit.faces);
return { k, s: -(v.x || v.y), face: (along) => mainFace(hit.faces, along).at, alongMid: (main.lo + main.hi) / 2, wid: main.wids[0], wids: [...new Set(hit.faces.map((f) => f.wid))], rid: hit.id };
}
const w = p.walls[hit.id]; const g = wallGeo(p, w); const k = Math.abs(g.u.x) < 0.01 ? 'x' : Math.abs(g.u.y) < 0.01 ? 'y' : fail('An schräge Wände kann der Befehl nicht setzen');
const sides = derived.wallSides[w.id] || {};
const want = room ? findRoom(p, derived, room) : null;
let side = want && sides.L === want ? 'L' : want && sides.R === want ? 'R' : !sides.L && sides.R ? 'R' : !sides.R && sides.L ? 'L' : null;
if (!side && from) side = (from.x - g.A.x) * g.n.x + (from.y - g.A.y) * g.n.y >= 0 ? 'L' : 'R';
side ||= measureSide(derived, w.id);
const s = Math.sign((side === 'L' ? 1 : -1) * g.n[k]); const q = other(k);
return { k, s, face: () => g.A[k] + s * g.half, alongMid: (g.A[q] + g.B[q]) / 2, wid: w.id, rid: sides[side] };
}
const rotFor = (n, local) => rot360(deg(Math.atan2(-n.y, -n.x) - Math.atan2(local.y, local.x)));
const BACK = { x: 0, y: -1 };

export const rueckenAnWand = (p, it) => backing(p, it).find((b) => b.local.y)?.local.y || 0;

function platzSuchen(ctx, i, { tpl, key, ids, room, note }) {
const { store } = ctx; const { spot, wall, gap, room: _, count: anzahl, item, ...rest } = i; const nr = Number(spot ?? 1); if (!(Number.isInteger(nr) && nr >= 1 && nr <= 4)) fail('spot: 1 bis 4'); const n = ids ? ids.length : Number(anzahl ?? 1); if (!(n >= 1 && n <= 24)) fail('count muss zwischen 1 und 24 liegen'); if (n > 1 && nr > 1) fail('spot geht nur mit einem Möbel');
const out = { items: [], notes: note ? [note] : [] };
for (let k = 0; k < n; k++) {
const p = store.p; let it = ids ? p.items[ids[k]] : null; const w = wall !== undefined ? wallTarget(ctx, wall, { room, from: it }) : null; const rid = room || w?.rid || (it && roomAt(store.derived, it)) || fail('room fehlt: In welchem Raum?');
if (!it) { const q = { seq: 0, items: {} }; it = q.items[addItem(q, key, 0, 0)]; it.id = 'neu'; for (const [a, b] of [['width', 'w'], ['depth', 'd'], ['height', 'h'], ['elevation', 'y0']]) if (i[a] !== undefined) it[b] = Number(i[a]); if (i.full_height !== undefined && it.cab) it.cab.full = !!i.full_height; }
const rot = i.rot !== undefined ? rot360(Number(i.rot)) : i.facing !== undefined ? FACING[dirOf(i.facing)] ?? fail('facing: north, south, east oder west') : null;
const { stellen, absage } = suchePlatz(p, store.derived, it, { rid, wand: w ? w.wids || [w.wid] : null, gap: Number(gap) || 0, rot, fest: { w: i.width !== undefined, h: i.height !== undefined, y0: i.elevation !== undefined }, nurDazu: n > 1, ohne: ids ? obenauf(p, [it.id]) : [] });
if (!stellen.length) fail(k ? `${k} von ${n} hätten Platz. ${absage}` : absage); const s = stellen[nr - 1] || fail(`Es gibt nur ${stellen.length} passende Stelle${stellen.length > 1 ? 'n' : ''}`);
const r = placeItems(ctx, { ...rest, ...(ids ? { item: it.id } : tpl), x: r2(s.x), y: r2(s.y), rot: s.rot, ...(s.y0 !== undefined && i.elevation === undefined ? { elevation: r2(s.y0) } : {}), ...(s.w && !ids ? { width: r2(s.w) } : {}), ...(s.h && !ids ? { height: r2(s.h) } : {}) });
if (ids && (s.w || s.h)) ctx.mutate((q) => { Object.assign(q.items[it.id], s.w ? { w: r2(s.w) } : {}, s.h ? { h: r2(s.h) } : {}); });
const g = r.items[0]; out.items.push({ ...g, where: s.text });
if (n === 1) { const andere = stellen.map((q, j) => ({ spot: j + 1, where: q.text })).filter((q) => q.spot !== nr); out.spots = andere; out.notes.unshift(`„${g.name}“ (${g.item_id}) ${s.auf || !(store.p.items[g.item_id].y0 > 20) ? (store.p.items[g.item_id].h <= 3 ? 'liegt' : s.w ? 'hängt' : 'steht') : 'hängt'} ${s.text}${s.davor ? `, davor ${s.davor >= 200 ? 'über 2 m' : `${Math.round(s.davor)} cm`} frei` : ''}.${andere.length ? ` Andere Stellen: ${andere.map((q) => `${q.spot}) ${q.where}`).join(' · ')}. Wechseln: {"place":{"item":"${g.item_id}","spot":${andere[0].spot}}}` : ''}`); }
}
if (n > 1) out.notes.unshift(...[...new Set(out.items.map((q) => q.where))].map((w) => `${out.items.filter((q) => q.where === w).map((q) => q.item_id).join(', ')}: ${w}`));
return out;
}
const NEW_KEYS = ['name', 'width', 'depth', 'height', 'color', 'surfaces', 'on', 'lumen', 'kelvin', 'tilt', 'front', 'full_height', 'max_height', 'options'];
function placeItems(ctx, i) {
const { store } = ctx; const list = () => store.p;
const room = i.room ? needRoom(store.p, store.derived, i.room) : undefined;
const fresh = i.preset !== undefined || i.bauplan !== undefined;
if (fresh && i.item !== undefined) fail('item oder preset, nicht beides');
if (i.preset !== undefined && i.bauplan !== undefined) fail('preset oder bauplan, nicht beides');
const wahl = i.preset !== undefined ? vorlageFuer(i.preset, ctx.own()) : null; if (wahl && wahl.key !== i.preset) i = { ...i, preset: wahl.key };   // Suchwort oder alte Vorlage
const tpl = i.bauplan !== undefined ? bauVorlage(i.bauplan) : wahl?.preset || null;
const items = fresh ? [] : resolveAll(store.p, store.derived, i.item ?? fail('item, preset, opening, kind oder skylight angeben'), { types: ['item'], room: i.spot === undefined ? room : null }).map((q) => list().items[q.id]);
const st = fresh || items.length === 1 ? stuetzeSetzen(ctx, i, { preset: i.preset, item: items[0] }) : null;   // Stütze unter die Pfette
if (st) { const r = placeItems(ctx, st.i); return { ...r, note: [wahl?.note, st.note].filter(Boolean).join('; ') }; }
const frei = ['x', 'y', 'under', 'over'].every((k) => i[k] === undefined) && !Array.isArray(i.count);
if (i.spot !== undefined && !frei) fail('spot sucht selbst: ohne x, y, under und over');
if (!fresh && frei && i.spot === undefined && (i.wall !== undefined || room) && !['elevation', 'rot', 'facing'].some((k) => i[k] !== undefined && i.wall === undefined)) {
const ziel = room || wallTarget(ctx, i.wall, { from: items[0] }).rid; const fremd = items.filter((it) => roomAt(store.derived, it) !== ziel).map((it) => it.id);
if (fremd.length) return platzSuchen(ctx, i, { ids: fremd, room: ziel });
if (i.wall === undefined) return { items: items.map((it) => ({ item_id: it.id, name: it.name, x: r1(it.x), y: r1(it.y), rot: r1(it.rot || 0), room: store.p.rooms[ziel].name })), notes: items.map((it) => `„${it.name}“ (${it.id}) steht schon in ${store.p.rooms[ziel].name}. Andere Stelle: {"place":{"item":"${it.id}","spot":2}}, genaue Lage mit x und y.`) };
}
if (frei && (i.spot !== undefined || (fresh && (i.wall === undefined ? room : Number(i.count ?? 1) === 1) && suchtPlatz(tpl) && !(i.wall !== undefined && leuchteOf(tpl)?.ort === 'decke')))) return platzSuchen(ctx, i, { tpl: i.bauplan !== undefined ? { bauplan: i.bauplan } : { preset: i.preset }, key: ITEM_PRESETS[i.preset] ? i.preset : tpl, ids: fresh ? null : items.map((q) => q.id), room, note: wahl?.note });
const grid = Array.isArray(i.count) ? i.count.map(Number) : null;
const count = fresh ? (grid ? grid[0] * grid[1] : Number(i.count ?? 1)) : items.length;
if (!(count >= 1 && count <= 100)) fail('count muss zwischen 1 und 100 liegen');

const rel = i.under !== undefined ? 'under' : i.over !== undefined ? 'over' : null;
const relHit = rel ? resolve(store.p, store.derived, i[rel], { types: ['item', 'opening', 'sky'], room }) : null;
const first = items[0] || null;
let wall = i.wall !== undefined ? wallTarget(ctx, i.wall, { room, from: first }) : null;
if (!wall && relHit?.type === 'opening') wall = wallTarget(ctx, relHit.wallId, { room: room || (first && roomAt(store.derived, first)) || undefined, from: first });
if (!wall && relHit?.type === 'item') { const b = backing(store.p, list().items[relHit.id])[0]; if (b) wall = { k: b.k, s: b.n.x + b.n.y, face: () => b.c, alongMid: list().items[relHit.id][other(b.k)], wid: b.wid, rid: relHit.room }; }
const normal = wall ? (wall.k === 'x' ? { x: wall.s, y: 0 } : { x: 0, y: wall.s }) : null;

const rotOf = (it) => {
if (i.rot !== undefined) return rot360(Number(i.rot));
if (i.facing !== undefined) return FACING[dirOf(i.facing)] ?? fail('facing: north, south, east oder west');
if (wall) {
const at = it ? backing(store.p, it) : [];   // steht es schon an einer Wand dieser Richtung, bleibt dieselbe Seite daran
return rotFor(normal, (at.find((b) => b.n.x === normal.x && b.n.y === normal.y) || at[0])?.local || BACK);
}
return it ? it.rot || 0 : 0;
};
const sizes = fresh ? Array(count).fill({ w: Number(i.width ?? tpl.w), d: Number(i.depth ?? tpl.d) }) : items.map((it) => ({ w: it.w, d: it.d }));
const rots = (fresh ? Array(count).fill(null) : items).map(rotOf);
const home = () => {
const rid = room || wall?.rid || relHit?.room;
const b = rid && store.derived.rooms[rid] ? box(store.derived.rooms[rid].inner) : relHit?.rect;
return b ? mid(b) : null;
};

const pos = Array.from({ length: count }, (_, n) => (fresh ? {} : { x: items[n].x, y: items[n].y }));
const set = (k, values, order) => { for (let n = 0; n < count; n++) pos[order ? order[n] : n][k] = values[n]; };
const specs = { x: i.x, y: i.y };
if (relHit) { const c = mid(relHit.rect); for (const k of ['x', 'y']) if (specs[k] === undefined && (!wall || k !== wall.k)) specs[k] = c[k]; }
if (wall && specs[wall.k] !== undefined) fail(`${wall.k} ergibt sich aus der Wand: nur ${other(wall.k)} angeben (oder gap)`);
if (count > 1 && fresh && !isRow(specs.x) && !isRow(specs.y) && !grid) { const k = wall ? other(wall.k) : null; if (k && specs[k] === undefined) specs[k] = { spread: i.wall }; else fail('count braucht eine Reihe: x oder y mit {spread} oder {spacing}'); }
if (grid && !(isRow(specs.x) && isRow(specs.y))) fail('count [nx, ny] braucht Reihen auf x und y');
const order = ['x', 'y'].sort((a, b) => (isRow(specs[a]) ? 1 : 0) - (isRow(specs[b]) ? 1 : 0));
if (wall) order.sort((a) => (a === wall.k ? 1 : -1));
for (const k of order) {
if (wall && k === wall.k) continue;
const q = other(k); const half = halfExt(sizes[0].w, sizes[0].d, rots[0], k);
let cross = pos[0]?.[q]; if (wall && q === wall.k) cross = wall.face() + wall.s * (Number(i.gap) || 0);
if (cross === undefined && !isRow(specs[q])) cross = coords(ctx, specs[q], q, { half: halfExt(sizes[0].w, sizes[0].d, rots[0], q), room })?.[0] ?? home()?.[q];
const n = grid ? grid[k === 'x' ? 0 : 1] : count;
let values = coords(ctx, specs[k], k, { half, cur: fresh ? home()?.[k] : first[k], cross, count: n, room });
if (!values) {
if (!fresh) continue;
const c = wall ? wall.alongMid : home()?.[k] ?? fail(`${k} fehlt (oder room, wall, under, over)`);
values = Array(n).fill(c);
}
if (grid) { for (let a = 0; a < count; a++) pos[a][k] = values[k === 'x' ? a % grid[0] : Math.floor(a / grid[0])]; } else if (!fresh && isRow(specs[k])) set(k, values, [...items.keys()].sort((a, b) => items[a][k] - items[b][k])); else set(k, values);
}
if (wall) for (let n = 0; n < count; n++) pos[n][wall.k] = wall.face(pos[n][other(wall.k)]) + wall.s * ((Number(i.gap) || 0) + halfExt(sizes[n].w, sizes[n].d, rots[n], wall.k));
for (const q of pos) if (![q.x, q.y].every(Number.isFinite)) fail('Lage unvollständig: x und y angeben (oder wall, under, over, room)');

let elevation = i.elevation !== undefined ? Number(i.elevation) : undefined;
if (elevation === undefined && rel === 'over') {
const gz = Number(i.z_gap) || 0;
if (relHit.type === 'item') { const o = list().items[relHit.id]; const top = (o.y0 || 0) + o.h; elevation = i.z_gap !== undefined ? top + gz : Math.max(first?.y0 || 0, top); }
if (relHit.type === 'opening') { const o = list().openings[relHit.id]; elevation = (o.sill || 0) + o.height + gz; }
}
if (elevation !== undefined && !Number.isFinite(elevation)) fail('elevation ist keine Zahl');

const carried = new Map();   // id -> Index des Ziels, dem es folgt
if (!fresh) {
items.forEach((it, n) => { for (const id of obenauf(store.p, [it.id])) if (!items.some((t) => t.id === id)) carried.set(id, n); });
for (const { id } of resolveAll(store.p, store.derived, i.with ?? [], { types: ['item'], room: room || roomAt(store.derived, first) })) for (const q of obenauf(store.p, [id])) if (!items.some((t) => t.id === q)) carried.set(q, 0);
} else if (i.with !== undefined) fail('with gilt nur beim Verschieben vorhandener Möbel');

const ids = [];
if (fresh) {
for (let n = 0; n < count; n++) {
const input = { ...(i.bauplan !== undefined ? { bauplan: i.bauplan } : { preset: i.preset }), x: pos[n].x, y: pos[n].y, rot: rots[n], ...(elevation !== undefined ? { elevation } : {}) };
for (const key of NEW_KEYS) if (i[key] !== undefined) input[key] = i[key];
ids.push(ctx.handlers[i.bauplan !== undefined ? 'add_custom_item' : 'add_item'](input, { exact: true }).item_id);
}
} else ids.push(...items.map((it) => it.id));
const old = items.map((it) => ({ x: it.x, y: it.y, rot: it.rot || 0 }));
ctx.mutate((q) => {
ids.forEach((id, n) => {
const it = q.items[id]; it.x = r2(pos[n].x); it.y = r2(pos[n].y); it.rot = rots[n];
if (!fresh && elevation !== undefined) { it.y0 = r2(elevation); if (leuchteOf(it)?.fest) it.hang = it.y0; }
});
for (const [id, n] of carried) {
const it = q.items[id]; const from = old[n]; const turn = rots[n] - from.rot; const a = (turn * Math.PI) / 180;
const dx = it.x - from.x; const dy = it.y - from.y;
it.x = r2(pos[n].x + dx * Math.cos(a) - dy * Math.sin(a)); it.y = r2(pos[n].y + dx * Math.sin(a) + dy * Math.cos(a));
if (turn) it.rot = rot360((it.rot || 0) + turn);
if (elevation !== undefined && it.y0 > 0) it.y0 = r2(it.y0 + elevation - (items[n].y0 || 0));
}
});
return {
items: ids.map((id) => { const it = store.p.items[id]; const rid = roomAt(store.derived, it); return { item_id: id, name: it.name, x: r1(it.x), y: r1(it.y), rot: r1(it.rot), elevation: it.y0 ? r1(it.y0) : undefined, room: rid ? store.p.rooms[rid].name : undefined }; }),
...(carried.size ? { moved_with: [...carried.keys()] } : {}), ...(wahl?.note ? { note: wahl.note } : {}),
};
}

const axisOf = (p, wid) => { const g = wallGeo(p, p.walls[wid]); return Math.abs(g.u.x) < 0.01 ? 'y' : 'x'; };
const tOn = (p, wid, k, v) => { const g = wallGeo(p, p.walls[wid]); return (v - g.A[k]) / g.u[k]; };
const segmentAt = (p, ids, k, v) => ids.find((id) => { const t = tOn(p, id, k, v); return t >= 0 && t <= wallGeo(p, p.walls[id]).len; }) || ids[0];
function placeOpenings(ctx, i) {
const { store } = ctx;
const room = i.room ? needRoom(store.p, store.derived, i.room) : undefined;
const hit = i.opening !== undefined ? resolve(store.p, store.derived, i.opening, { types: ['opening'], room }) : null;
let ids; let o = null;
if (hit) { o = store.p.openings[hit.id]; ids = [o.wallId, ...wandzug(store.p, [o.wallId]).filter((id) => id !== o.wallId && !store.p.walls[id].hidden)]; } else ids = resolve(store.p, store.derived, i.wall ?? fail('Neue Öffnung braucht wall'), { types: ['wall', 'side'], room }).ids.filter((id) => !store.p.walls[id].hidden);
if (!ids.length) fail('Dort ist keine sichtbare Wand');
const k = axisOf(store.p, ids[0]);
if (i[other(k)] !== undefined) fail(`Die Wand läuft entlang ${k}: ${k} angeben, nicht ${other(k)}`);
const count = o ? 1 : Number(i.count ?? 1);
const width = Number(i.width ?? o?.width ?? openingDefaults(i.kind)?.width);
const rects = ids.map((id) => wallGeo(store.p, store.p.walls[id])); const extent = box(rects.flatMap((g) => [g.A, g.B]));
let spec = i[k];
if (spec === undefined && i.under !== undefined) spec = i.under; if (spec === undefined && i.over !== undefined) spec = i.over;
const cur = o ? mid(openingBox(store.p, o))[k] : (lohi(extent, k)[0] + lohi(extent, k)[1]) / 2;
let values = coords(ctx, spec, k, { half: width / 2, cur, count, room });
if (!values) values = count > 1 ? coords(ctx, { spread: i.wall }, k, { count, room }) : [cur];
const out = [];
for (const v of values) {
const wid = segmentAt(store.p, ids, k, v); const t = r2(tOn(store.p, wid, k, v));
let id;
if (o) {
id = o.id;
if (wid !== o.wallId) ctx.mutate((q) => { const x = q.openings[id]; const same = wallGeo(q, q.walls[wid]).u[k] * wallGeo(q, q.walls[x.wallId]).u[k] > 0; x.wallId = wid; x.pos = Math.max(0, t - x.width / 2); if (!same) { x.hinge = x.hinge ? 0 : 1; x.swing = -(x.swing || 1); if (x.side) x.side = x.side === 'R' ? 'L' : 'R'; } });
} else {
const input = { wall_id: wid, kind: i.kind, pos: t };
for (const key of ['width', 'height', 'sill', 'sashes', 'depth', 'side', 'door_surface', 'reveal']) if (i[key] !== undefined) input[key] = i[key];
if (room) input.room_id = room;
id = ctx.handlers.add_opening(input).opening_id;
}
const patch = { opening_id: id, pos: t };
if (o) for (const key of ['width', 'height', 'sill', 'sashes', 'depth', 'side', 'door_surface', 'hinge', 'swing', 'reveal']) if (i[key] !== undefined) patch[key] = i[key];
const res = ctx.handlers.update_opening(patch);
const c = mid(openingBox(store.p, store.p.openings[id]));
const off = Math.abs(c[k] - v);
out.push({ opening_id: id, wall_id: store.p.openings[id].wallId, x: r1(c.x), y: r1(c.y), width: res.width, height: res.height, sill: res.sill, ...(isNiche(store.p.openings[id]) ? { side: nischenSeite(store.p.openings[id]) } : {}), note: res.note || (off > 0.5 ? `Wunsch war ${k} ${r1(v)}: dort ist kein Platz` : undefined) });
}
return { openings: out };
}

function placeSkylight(ctx, i) {
const { store } = ctx;
const room = i.room ? needRoom(store.p, store.derived, i.room) : undefined;
const sk = i.skylight === 'new' ? null : store.p.skylights[resolve(store.p, store.derived, i.skylight, { types: ['sky'], room }).id];
const b = sk ? skyBox(store.derived, sk) : null;
const size = { x: b ? (b.x1 - b.x0) / 2 : Number(i.width ?? 78) / 2, y: b ? (b.y1 - b.y0) / 2 : Number(i.length ?? 118) * 0.4 };
const home = room ? mid(box(store.derived.rooms[room].inner)) : null;
const rel = i.under !== undefined ? i.under : i.over;
const at = {};
for (const k of ['x', 'y']) {
const v = coords(ctx, i[k] ?? rel, k, { half: size[k], cur: sk?.[k] ?? home?.[k], cross: at[other(k)] ?? sk?.[other(k)], room });
at[k] = v?.[0] ?? sk?.[k] ?? home?.[k] ?? fail(`${k} fehlt (oder room)`);
}
const input = { x: r2(at.x), y: r2(at.y) };
for (const key of ['width', 'length', 'rot', 'lower_edge', 'upper_edge', 'frame_inside']) if (i[key] !== undefined) input[key] = i[key];
const res = sk ? ctx.handlers.update_skylight({ ...input, skylight_id: sk.id }) : ctx.handlers.add_skylight(input);
return { skylight_id: res.skylight_id, x: res.x, y: res.y, moved_cm: res.moved_cm, problem: res.problem };
}

function einzeln(ctx, i, key, type, setze) {
const { store } = ctx; const room = i.room ? needRoom(store.p, store.derived, i.room) : undefined; const hits = resolveAll(store.p, store.derived, i[key], { types: [type], room }); if (!hits.length) fail(`${key}: leere Liste`);
const m = hits.map((h) => ({ id: h.id, ...mid(h.rect) })); const lage = {};
for (const k of ['x', 'y']) if (isRow(i[k])) { const v = coords(ctx, i[k], k, { count: m.length, room, cur: m[0][k], cross: m[0][other(k)], half: (hits[0].rect[`${k}1`] - hits[0].rect[`${k}0`]) / 2 }); [...m.keys()].sort((a, b) => m[a][k] - m[b][k]).forEach((n, j) => { (lage[n] ||= {})[k] = v[j]; }); }
return m.map((q, n) => setze(ctx, { ...i, ...lage[n], [key]: q.id }));
}
function aufFensterbank(ctx, i) {
const { store } = ctx; const room = i.room ? needRoom(store.p, store.derived, i.room) : undefined; const { on_sill: ref, gap, count, x, y, ...rest } = i;
const { id } = resolve(store.p, store.derived, ref, { types: ['opening'], room }); const g = store.derived.leibungen?.[id] || fail(`${id} hat keine tiefe Fensterbank. Zuerst: {"update_opening":{"opening_id":"${id}","reveal":true}}`);
for (const key of ['wall', 'under', 'over', 'elevation', 'spot']) if (rest[key] !== undefined) fail(`on_sill und ${key} gehen nicht zusammen`);
const ids = i.item !== undefined ? resolveAll(store.p, store.derived, i.item, { types: ['item'], room }).map((q) => q.id) : null; const n = ids ? ids.length : Number(count ?? 1); if (!(Number.isInteger(n) && n >= 1 && n <= 12)) fail('count: 1 bis 12');
const k = Math.abs(g.ux) >= Math.abs(g.uy) ? 'x' : 'y'; const quer = { x, y }[other(k)]; const laengs = { x, y }[k]; const [l, r] = rand(g, g.D / 2); const m = ort(g, g.pos + g.W / 2, g.D / 2);
const werte = laengs !== undefined ? coords(ctx, laengs, k, { count: n, cur: m[k], room }) : Array.from({ length: n }, (_, j) => ort(g, l + ((r - l) * (j + 0.5)) / n, g.D / 2)[k]);
const out = { items: [] };
for (let j = 0; j < n; j++) {
const r0 = placeItems(ctx, { ...rest, ...(ids ? { item: ids[j] } : {}), x: m.x, y: m.y, elevation: g.sill }); const teil = r0.items[0]; const it = store.p.items[teil.item_id];
const P = { ...m, [k]: werte[j] }; if (quer !== undefined) P[other(k)] = coords(ctx, quer, other(k), { cur: m[other(k)], room })[0];
let s = bankStelle(g, it, P); if (!s) fail(`„${it.name}“ (${r1(it.w)} × ${r1(it.d)} × ${r1(it.h)}) passt nicht auf die Fensterbank von ${id}: Platz ist für ${r1(g.W + g.sl + g.sr)} × ${r1(g.D)} × ${r1(g.hi - g.sill)}. Kleiner mit width, depth, height.`);
if (gap !== undefined) { const { t } = lage(g, s); const halb = g.D - bankStelle(g, it, ort(g, t, g.D)).n; s = bankStelle(g, it, ort(g, t, g.D - halb - Number(gap))); }
ctx.mutate((q) => { Object.assign(q.items[it.id], { x: r2(s.x), y: r2(s.y), y0: g.sill, bank: { id } }); });
out.items.push({ ...teil, x: r1(s.x), y: r1(s.y), elevation: r1(g.sill), on_sill: id });
}
return out;
}
export function planPlace(ctx, i) {
if (i.on_sill !== undefined) return aufFensterbank(ctx, i);
if (nenntMehrere(i.opening)) return { openings: einzeln(ctx, i, 'opening', 'opening', placeOpenings).flatMap((q) => q.openings) };
if (i.skylight !== 'new' && nenntMehrere(i.skylight)) { const l = einzeln(ctx, i, 'skylight', 'sky', placeSkylight); return { skylights: l, notes: l.filter((q) => q.moved_cm || q.problem).map((q) => `${q.skylight_id}: ${q.problem || `wich ${q.moved_cm} cm aus`}`) }; }
if (i.opening !== undefined || i.kind !== undefined) return placeOpenings(ctx, i);
if (i.skylight !== undefined) return placeSkylight(ctx, i);
return placeItems(ctx, i);
}

