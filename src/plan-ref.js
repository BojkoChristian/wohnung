import { roomAt } from './rooms.js';
import { itemPolys } from './collision.js';
import { halfOf } from './dividers.js';
import { skyRoom, skyPose, skyCorners } from './skylights.js';
import { openingType, OPENING_NAMES } from './model.js';
import { pointInPoly } from './geom2d.js';

export class PlanError extends Error { constructor(m) { super(m); this.plan = true; } }
export const fail = (m) => { throw new PlanError(m); };
export const r1 = (v) => Math.round(v * 10) / 10 + 0;

export const DIRS = { north: { x: 0, y: -1 }, south: { x: 0, y: 1 }, east: { x: 1, y: 0 }, west: { x: -1, y: 0 } };
const DIR_WORDS = { north: 'north', nord: 'north', norden: 'north', n: 'north', oben: 'north', south: 'south', sued: 'south', süd: 'south', süden: 'south', s: 'south', unten: 'south', east: 'east', ost: 'east', osten: 'east', o: 'east', rechts: 'east', west: 'west', westen: 'west', w: 'west', links: 'west' };
export const DIR_DE = { north: 'nord', south: 'süd', east: 'ost', west: 'west' };
export const dirOf = (s) => DIR_WORDS[String(s || '').trim().toLowerCase()] || null;

export const norm = (s) => String(s || '').toLowerCase().replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss').normalize('NFD').replace(/[^a-z0-9]+/g, '').replace(/(.)\1+/g, '$1');

const THINGS = { fenster: 'window', window: 'window', tur: 'door', tuer: 'door', door: 'door', schiebetur: 'slide', slide: 'slide', durchgang: 'open', open: 'open', nische: 'niche', niche: 'niche', offnung: 'any', opening: 'any', dachfenster: 'sky', deckenfenster: 'sky', skylight: 'sky', lichtband: 'strip', strip: 'strip', wand: 'wall', wall: 'wall' };
const thingOf = (word) => Object.entries(THINGS).find(([k]) => norm(k) === norm(word))?.[1];

export function box(pts) {
const xs = pts.map((q) => q.x); const ys = pts.map((q) => q.y);
return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}
export const mid = (b) => ({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 });
export const itemBox = (it) => box(itemPolys(it).flat());
export function wallGeo(p, w) {
const A = p.nodes[w.a]; const B = p.nodes[w.b]; const len = Math.hypot(B.x - A.x, B.y - A.y) || 1; const u = { x: (B.x - A.x) / len, y: (B.y - A.y) / len };
return { A, B, len, u, n: { x: -u.y, y: u.x }, half: halfOf(w) };
}
export const wallPoint = (g, t, off = 0) => ({ x: g.A.x + g.u.x * t + g.n.x * off, y: g.A.y + g.u.y * t + g.n.y * off });
export const wallBox = (p, w) => { const g = wallGeo(p, w); return box([wallPoint(g, 0, g.half), wallPoint(g, g.len, g.half), wallPoint(g, g.len, -g.half), wallPoint(g, 0, -g.half)]); };
export function openingBox(p, o) { const g = wallGeo(p, p.walls[o.wallId]); return box([wallPoint(g, o.pos, g.half), wallPoint(g, o.pos + o.width, g.half), wallPoint(g, o.pos + o.width, -g.half), wallPoint(g, o.pos, -g.half)]); }
export function skyBox(d, sk) { const r = d.rooms[skyRoom(d, sk)]; return box(r ? skyCorners(sk, skyPose(r, sk)) : [sk]); }

export function sideFaces(d, rid, dir) {
const r = d.rooms[rid]; const v = DIRS[dir]; const k = v.x ? 'x' : 'y'; const q = v.x ? 'y' : 'x'; const out = [];
r.faces.forEach(([a, b], i) => {
if (Math.abs(a[k] - b[k]) > 0.5 || Math.abs(a[q] - b[q]) < 1) return;
const m = { x: (a.x + b.x) / 2 - v.x * 0.5, y: (a.y + b.y) / 2 - v.y * 0.5 };
if (pointInPoly(m, r.inner)) out.push({ wid: r.loop[i].wid, at: a[k], lo: Math.min(a[q], b[q]), hi: Math.max(a[q], b[q]) });
});
return out;
}
export function mainFace(faces, along = null) {
const groups = new Map();
for (const f of faces) { const key = Math.round(f.at); const g = groups.get(key) || { at: f.at, lo: f.lo, hi: f.hi, len: 0, wids: [] }; g.lo = Math.min(g.lo, f.lo); g.hi = Math.max(g.hi, f.hi); g.len += f.hi - f.lo; g.wids.push(f.wid); groups.set(key, g); }
const list = [...groups.values()].sort((a, b) => b.len - a.len);
return (along !== null && list.find((g) => along >= g.lo - 0.5 && along <= g.hi + 0.5)) || list[0] || null;
}
const sideBox = (f, dir) => (DIRS[dir].x ? { x0: f.at, x1: f.at, y0: f.lo, y1: f.hi } : { x0: f.lo, x1: f.hi, y0: f.at, y1: f.at });

const roomLabel = (p, rid) => (rid ? p.rooms[rid]?.name || rid : 'außerhalb');
const itemLine = (p, d, it) => `${it.id} „${it.name}“ (${roomLabel(p, roomAt(d, it))}, ${r1(it.x)}/${r1(it.y)})`;
function one(list, label, ref, nth) {
if (nth) { if (nth > list.length) fail(`„${ref}“: nur ${list.length} Treffer (${list.map((x) => label(x)).join(', ')})`); return list[nth - 1]; }
if (list.length === 1) return list[0];
fail(`„${ref}“ ist mehrdeutig. ${String(ref).includes('#') ? '' : `Alle: „${ref}#alle“. `}Einzeln: ${list.slice(0, 12).map((x) => label(x)).join('; ')}${list.length > 12 ? ` … (${list.length})` : ''}`);
}
const byPlace = (a, b) => a.c.x - b.c.x || a.c.y - b.c.y;

export function findRoom(p, d, ref) {
if (d.rooms[ref]) return ref;
const want = norm(ref); if (!want) return null;
const all = Object.keys(d.rooms).map((id) => ({ id, n: norm(p.rooms[id].name), c: mid(box(d.rooms[id].inner)) })).sort(byPlace);
for (const test of [(x) => x.n === want, (x) => x.n.startsWith(want), (x) => x.n.includes(want)]) {
const hit = all.filter(test);
if (hit.length) return one(hit, (x) => `${x.id} „${p.rooms[x.id].name}“`, ref).id;
}
return null;
}
export const needRoom = (p, d, ref) => findRoom(p, d, ref) || fail(`Raum „${ref}“ gibt es nicht. Räume: ${Object.keys(d.rooms).map((id) => p.rooms[id].name).join(', ')}`);

function nameRank(name, want) {
const n = norm(name); if (n === want) return 3;
const words = String(name).split(/[\s,()/-]+/).map(norm);
return words.some((w, i) => words.slice(i).join('').startsWith(want)) ? 2 : n.includes(want) ? 1 : 0;
}
const STUETZWORT = /^(holz|stahl|beton)?(stutzen?|steher|saulen?|pfosten|pfeiler)$/;   // meint die Stützen, auch wenn sie anders heißen (nicht den „Schrank um Säule“)
function matchItems(p, items, ref) {
if (STUETZWORT.test(norm(ref))) { const da = items.filter((it) => it.bau?.bauteil === 'saeule'); const hit = matchName(da, norm(ref)); if (da.length) return hit.length ? hit : da; }
const hit = matchName(items, norm(ref)); if (hit.length) return hit;
const ein = norm(ref).replace(/(en|er|e|n|s)$/, ''); return ein.length > 3 ? matchName(items, ein) : [];   // Mehrzahl: „Stühle“
}
function matchName(items, want) {
let best = 0; let hit = [];
for (const it of items) { const k = want ? nameRank(it.name, want) : 0; if (k > best) { best = k; hit = []; } if (k && k === best) hit.push(it); }
return hit;
}

export function resolve(p, d, ref, opt = {}) {
const hit = aufloesen(p, d, ref, opt);
return Array.isArray(hit) ? fail(`„${ref}“: hier geht nur eines, nicht „#alle“`) : hit;
}
export function resolveAll(p, d, refs, opt = {}) {
const out = []; for (const ref of [refs].flat()) for (const hit of [aufloesen(p, d, ref, opt)].flat()) if (!out.some((q) => q.id === hit.id && q.type === hit.type)) out.push(hit);
return out;
}
export const nenntMehrere = (ref) => Array.isArray(ref) || /#(alle|all)$/i.test(String(ref ?? '').trim());
function aufloesen(p, d, ref, { types = null, room = null, along = null } = {}) {
if (ref && typeof ref === 'object') fail(`Bezug erwartet, nicht ${JSON.stringify(ref)}`);
const text = String(ref ?? '').trim(); if (!text) fail('Bezug fehlt');
if (types?.length === 1 && types[0] === 'room') { const id = needRoom(p, d, text); return { type: 'room', id, rect: box(d.rooms[id].inner), room: id }; }
const ok = (t) => !types || types.includes(t);
const found = (type, id, extra = {}) => { if (!ok(type)) fail(`„${text}“ ist ${KIND[type]}, hier geht nur: ${types.map((t) => KIND[t]).join(', ')}`); return { type, id, ...extra }; };
const item = (it) => found('item', it.id, { rect: itemBox(it), room: roomAt(d, it) });
const roomRef = (id) => found('room', id, { rect: box(d.rooms[id].inner), room: id });
const opening = (o) => found('opening', o.id, { rect: openingBox(p, o), wallId: o.wallId });
const sky = (s) => found('sky', s.id, { rect: skyBox(d, s), room: skyRoom(d, s) });
const wall = (w) => found('wall', w.id, { ids: [w.id], rect: wallBox(p, w) });
const strip = (s) => found('strip', s.id, { rect: box(s.pts) });
if (p.items[text]) return item(p.items[text]);
if (p.walls[text]) return wall(p.walls[text]);
if (d.rooms[text]) return roomRef(text);
if (p.openings[text]) return opening(p.openings[text]);
if (p.skylights?.[text]) return sky(p.skylights[text]);
if (p.strips?.[text]) return strip(p.strips[text]);
if (/^[iwrosnbe]\d+$/.test(text)) fail(`„${text}“ gibt es nicht`);
if (text.includes('|')) {
const [a, b] = text.split('|').map((s) => needRoom(p, d, s.trim()));
const ws = Object.values(p.walls).filter((w) => { const s = d.wallSides[w.id] || {}; return (s.L === a && s.R === b) || (s.L === b && s.R === a); });
if (!ws.length) fail(`Zwischen ${roomLabel(p, a)} und ${roomLabel(p, b)} ist keine Wand`);
return found('wall', ws[0].id, { ids: ws.map((w) => w.id), rect: box(ws.flatMap((w) => { const r = wallBox(p, w); return [{ x: r.x0, y: r.y0 }, { x: r.x1, y: r.y1 }]; })) });
}
const [, body, nthText] = text.match(/^(.*?)(?:#(\d+|alle|all))?$/i); const alle = /^al/i.test(nthText || ''); const nth = alle ? 0 : Number(nthText) || 0;
const parts = body.split('/'); const name = parts.pop().trim(); const scope = parts.join('/').trim();
const side = (s) => { const m = s.match(/^(.+)[.:]\s*([^.:\s]+)$/); const dir = m && dirOf(m[2]); return dir ? { rid: needRoom(p, d, m[1].trim()), dir } : null; };
if (!scope) {
const s = side(name);
if (s) {
const faces = sideFaces(d, s.rid, s.dir); const f = mainFace(faces, along) || fail(`${roomLabel(p, s.rid)} hat keine Wand im ${DIR_DE[s.dir]}`);
return found('side', s.rid, { dir: s.dir, faces, ids: [...new Set(faces.map((x) => x.wid))], rect: sideBox(f, s.dir), room: s.rid });
}
}
const sc = scope ? side(scope) || { rid: needRoom(p, d, scope), dir: null } : null;
const rid = sc?.rid || null;
const thing = thingOf(name);
if (!thing) {
if (!scope && ok('room') && Object.keys(d.rooms).some((id) => norm(p.rooms[id].name) === norm(name))) return roomRef(needRoom(p, d, name));
let list = ok('item') ? Object.values(p.items) : [];
if (rid) list = list.filter((it) => roomAt(d, it) === rid);
if (sc?.dir) { const fs = sideFaces(d, rid, sc.dir); const v = DIRS[sc.dir]; list = list.filter((it) => { const b = itemBox(it); const edge = v.x > 0 ? b.x1 : v.x < 0 ? b.x0 : v.y > 0 ? b.y1 : b.y0; return fs.some((f) => Math.abs(edge - f.at) < 8); }); }
let hit = matchItems(p, list, name);
if (hit.length > 1 && room && !scope) { const inRoom = hit.filter((it) => roomAt(d, it) === room); if (inRoom.length) hit = inRoom; }
if (hit.length && alle) return hit.map((it) => ({ it, c: it })).sort(byPlace).map((x) => item(x.it));
if (hit.length) return item(one(hit.map((it) => ({ it, c: it })).sort(byPlace), (x) => itemLine(p, d, x.it), text, nth).it);
if (!scope && ok('room')) { const id = findRoom(p, d, name); if (id) return roomRef(id); }
fail(`„${text}“ gibt es nicht${rid ? ` in ${roomLabel(p, rid)}` : ''}. ${rid ? `Dort: ${Object.values(p.items).filter((it) => roomAt(d, it) === rid).map((it) => `${it.id} „${it.name}“`).join(', ') || 'keine Möbel'}` : 'Übersicht: node tools/plan.mjs <plan>'}`);
}
const inRoom = rid || room;
const sideWalls = sc?.dir ? new Set(sideFaces(d, rid, sc.dir).map((f) => f.wid)) : null;
let list;
if (thing === 'sky') list = Object.values(p.skylights || {}).filter((s) => !inRoom || skyRoom(d, s) === inRoom).map((s) => ({ s, c: s }));
else if (thing === 'strip') list = Object.values(p.strips || {}).filter((s) => !inRoom || s.pts.some((q) => roomAt(d, q) === inRoom)).map((s) => ({ s, c: mid(box(s.pts)) }));
else if (thing === 'wall') list = Object.values(p.walls).filter((w) => (sideWalls ? sideWalls.has(w.id) : !inRoom || d.rooms[inRoom].room.wallIds.includes(w.id))).map((s) => ({ s, c: mid(wallBox(p, s)) }));
else list = Object.values(p.openings).filter((o) => (thing === 'any' || openingType(o) === thing || (thing === 'door' && openingType(o) === 'slide')) && (sideWalls ? sideWalls.has(o.wallId) : !inRoom || d.rooms[inRoom].room.wallIds.includes(o.wallId))).map((s) => ({ s, c: mid(openingBox(p, s)) }));
if (!list.length) fail(`„${text}“: nichts gefunden`);
list.sort(byPlace);
const label = (x) => `${x.s.id} ${thing === 'sky' ? 'Dachfenster' : thing === 'wall' ? 'Wand' : thing === 'strip' ? 'Lichtband' : OPENING_NAMES[openingType(x.s)]} (${r1(x.c.x)}/${r1(x.c.y)})`;
const fertig = (x) => (thing === 'sky' ? sky(x.s) : thing === 'wall' ? wall(x.s) : thing === 'strip' ? strip(x.s) : opening(x.s));
return alle ? list.map(fertig) : fertig(one(list, label, text, nth));
}
const KIND = { room: 'ein Raum', side: 'eine Raumseite', wall: 'eine Wand', item: 'ein Möbel', opening: 'eine Öffnung', sky: 'ein Dachfenster', strip: 'ein Lichtband' };

const PAARE = [['item', 'item_id'], ['room', 'room_id'], ['wall', 'wall_id'], ['opening', 'opening_id'], ['skylight', 'skylight_id'], ['strip', 'strip_id'], ['elec', 'elec_id'], ['material', 'material_id']];
export function feldnamen(props, input) {
let out = input;
for (const [kurz, lang] of PAARE) for (const [von, nach] of [[kurz, lang], [lang, kurz]]) {
if (out[von] === undefined || props[von] || !props[nach]) continue;
if (out[nach] !== undefined && out[nach] !== out[von]) fail(`${von} und ${nach} widersprechen sich, bitte nur eines angeben`);
const { [von]: wert, ...rest } = out; out = { ...rest, [nach]: wert };
}
return out;
}
const ID_KEYS = { room_id: 'room', item_id: 'item', wall_id: 'wall', opening_id: 'opening', skylight_id: 'sky', strip_id: 'strip' };
export function resolveIds(p, d, input) {
let out = input;
for (const [key, type] of Object.entries(ID_KEYS)) {
const v = input?.[key]; if (typeof v !== 'string' || !v || /^[iwrosnbe]\d+$/.test(v)) continue;
let ref = v;   // „Raum/Fenster“ bei opening_id, „Raum.ost/Wand“ bzw. „Raum.ost“ bei wall_id
const hit = resolve(p, d, ref, { types: type === 'wall' ? ['wall', 'side'] : [type], room: null });
let id = hit.id;
if (type === 'wall') { if (hit.ids.length > 1) fail(`„${v}“ sind mehrere Wände: ${hit.ids.join(', ')}. Bitte eine nennen.`); id = hit.ids[0]; }
out = { ...out, [key]: id };
}
return out;
}
