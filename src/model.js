import { DEFAULT_PURLINS } from './pfetten.js';
import { cleanPalette } from './palette.js';
import { dist, projectOnSegment, segIntersect } from './geom2d.js';
import { clampElec, elecOnSplit } from './elec.js';
import { SOCKEL, normSockel } from './ausbau.js';
import { cleanStrips } from './lichtband.js';
import { DEFAULT_ROOF, DEFAULT_SITE, normRoof, normSite } from './daylight.js';
import { BAU_PRESETS } from './engine/katalog.js';
import { syncBau, syncBauplaene, bauModelle } from './engine/moebel.js';
import { EIGENE_PRESETS, EIGENE_MODELS, nachziehen } from './furniture-eigene.js';
import { SALBEI_PRESETS, SALBEI_MODELS, SALBEI_CAT } from './furniture-salbei.js';
import { REAL_PRESETS, REAL_MODELS, VERALTET } from './furniture-real.js';
import { LEUCHTEN_PRESETS, LICHT_CAT } from './furniture-leuchten.js';
import { KENNEY_PRESETS, KENNEY_MODELS, REPLACED_BY } from './furniture-kenney.js';

export const VERSION = 1;
export const WALL_MIN = 5;      // kürzere Wände werden entfernt bzw. zu einem Punkt
const EPS = 2.5;                // cm: Knoten innerhalb dieser Entfernung gelten als gleich (schließt kleine Lücken zwischen Wänden)

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export function newProject(name = 'Neues Projekt') {
return {
v: VERSION, id: uid(), name, seq: 0,
nodes: {}, walls: {}, openings: {}, rooms: {}, roomMemory: [], items: {}, skylights: {}, strips: {}, elec: {}, materials: [], prices: {},
meta: { grid: 10, thick: 12, height: 250 },
roof: { ...DEFAULT_ROOF, purlins: { ...DEFAULT_PURLINS } }, site: { ...DEFAULT_SITE },   // Dach über dem Haus und Standort/Zeit für die Sonne
sockel: { ...SOCKEL },   // Sockelleisten, siehe sockel.js; neue und bestehende Projekte: aus
};
}

const nextId = (p, pre) => `${pre}${++p.seq}`;
const clone = (o) => JSON.parse(JSON.stringify(o));

export function addNode(p, x, y) {
const id = nextId(p, 'n');
p.nodes[id] = { id, x, y };
return id;
}

export function defaultSides() {
return { L: { mat: 'putz-weiss', tile: 'muster-weiss', tileTo: 0 }, R: { mat: 'putz-weiss', tile: 'muster-weiss', tileTo: 0 } };
}

export function addWallBetween(p, a, b, props = {}) {
if (a === b) return null;
for (const w of Object.values(p.walls)) if ((w.a === a && w.b === b) || (w.a === b && w.b === a)) return w.id;
const id = nextId(p, 'w');
p.walls[id] = { id, a, b, thick: props.thick ?? p.meta.thick, sides: props.sides ? clone(props.sides) : defaultSides(), ...(props.hidden ? { hidden: true } : {}) };
return id;
}

export function addWall(p, P, Q, props = {}) {
const a = findOrAddNode(p, P);
const b = findOrAddNode(p, Q);
const id = addWallBetween(p, a, b, props);
normalize(p);
return id;
}

export function findOrAddNode(p, P) {
for (const n of Object.values(p.nodes)) if (dist(n, P) < EPS) return n.id;
return addNode(p, P.x, P.y);
}

export const wallLen = (p, w) => dist(p.nodes[w.a], p.nodes[w.b]);

export function splitWall(p, wid, nodeId) {
const w = p.walls[wid];
const d = dist(p.nodes[w.a], p.nodes[nodeId]);
const id = nextId(p, 'w');
const w2 = { ...clone(w), id, a: nodeId, b: w.b };
w.b = nodeId;
p.walls[id] = w2;
for (const o of Object.values(p.openings)) {
if (o.wallId !== wid) continue;
if (o.pos >= d - 0.5) { o.wallId = id; o.pos = Math.max(0, o.pos - d); } else if (o.pos + o.width > d + 0.5) delete p.openings[o.id];
}
elecOnSplit(p, wid, id, d);
for (const r of Object.values(p.rooms)) {
if (r.slope?.low?.includes(wid)) r.slope.low.push(id);
}
return id;
}

function mergeNodes(p) {
const ids = Object.keys(p.nodes);
let changed = false;
for (let i = 0; i < ids.length; i++) {
const A = p.nodes[ids[i]];
if (!A) continue;
for (let j = i + 1; j < ids.length; j++) {
const B = p.nodes[ids[j]];
if (!B || dist(A, B) >= EPS) continue;
for (const w of Object.values(p.walls)) { if (w.a === B.id) w.a = A.id; if (w.b === B.id) w.b = A.id; }
delete p.nodes[B.id];
changed = true;
}
}
const seen = new Map();
for (const w of Object.values(p.walls)) {
const key = [w.a, w.b].sort().join('|');
if (w.a === w.b || !p.nodes[w.a] || !p.nodes[w.b]) { removeWallRaw(p, w.id); changed = true; continue; }
if (wallLen(p, w) < WALL_MIN) {   // Reststück zwischen zwei Anschlüssen: Punkte zusammenlegen (der ältere bleibt), sonst entstünde ein Loch und zwei Räume würden zu einem
const at = (id) => Object.values(p.walls).some((v) => v.id !== w.id && (v.a === id || v.b === id));
const [keep, gone] = ids.indexOf(w.a) <= ids.indexOf(w.b) ? [w.a, w.b] : [w.b, w.a]; const joined = at(keep) && at(gone);
removeWallRaw(p, w.id); changed = true;
if (joined) { for (const v of Object.values(p.walls)) { if (v.a === gone) v.a = keep; if (v.b === gone) v.b = keep; } delete p.nodes[gone]; }
continue;
}
if (seen.has(key)) {
const keep = seen.get(key);
for (const o of Object.values(p.openings)) if (o.wallId === w.id) o.wallId = keep;
for (const e of Object.values(p.elec || {})) if (e.wallId === w.id) e.wallId = keep;
delete p.walls[w.id];
changed = true;
} else seen.set(key, w.id);
}
return changed;
}

function splitAtNodes(p) {
for (const w of Object.values(p.walls)) {
const A = p.nodes[w.a];
const B = p.nodes[w.b];
for (const n of Object.values(p.nodes)) {
if (n.id === w.a || n.id === w.b) continue;
const pr = projectOnSegment(n, A, B);
if (pr.d < EPS && pr.t > 0 && pr.t < 1 && dist(n, A) > EPS && dist(n, B) > EPS) { splitWall(p, w.id, n.id); return true; }
}
}
return false;
}

function splitAtCrossings(p) {
const ws = Object.values(p.walls);
for (let i = 0; i < ws.length; i++) {
for (let j = i + 1; j < ws.length; j++) {
const w1 = ws[i];
const w2 = ws[j];
if (w1.a === w2.a || w1.a === w2.b || w1.b === w2.a || w1.b === w2.b) continue;
const hit = segIntersect(p.nodes[w1.a], p.nodes[w1.b], p.nodes[w2.a], p.nodes[w2.b]);
if (!hit || hit.t <= 0 || hit.t >= 1 || hit.u <= 0 || hit.u >= 1) continue;
const n = findOrAddNode(p, hit.P);
if (n !== w1.a && n !== w1.b) splitWall(p, w1.id, n);
if (n !== w2.a && n !== w2.b) splitWall(p, w2.id, n);
return true;
}
}
return false;
}

export function removeWallRaw(p, wid) {
delete p.walls[wid];
for (const o of Object.values(p.openings)) if (o.wallId === wid) delete p.openings[o.id];
for (const e of Object.values(p.elec || {})) if (e.wallId === wid) delete p.elec[e.id];
}

export function normalize(p) {
for (let i = 0; i < 200; i++) {
if (mergeNodes(p)) continue;
if (splitAtNodes(p)) continue;
if (splitAtCrossings(p)) continue;
break;
}
const used = new Set();
for (const w of Object.values(p.walls)) { used.add(w.a); used.add(w.b); }
for (const id of Object.keys(p.nodes)) if (!used.has(id)) delete p.nodes[id];
clampOpenings(p);
clampElec(p);
syncBauplaene(p);
}

export function freeOpeningPos(p, wid, width, pos, skip = null) {
const w = p.walls[wid]; if (!w) return null;
const max = wallLen(p, w) - width; if (max < -0.01) return null;
const others = Object.values(p.openings).filter((o) => o.wallId === wid && o.id !== skip);
const free = (q) => q >= -0.01 && q <= max + 0.01 && others.every((o) => q + width <= o.pos + 0.01 || q >= o.pos + o.width - 0.01);
return [pos, 0, max, ...others.flatMap((o) => [o.pos - width, o.pos + o.width])].map((q) => Math.min(Math.max(q, 0), Math.max(0, max))).filter(free).sort((a, b) => Math.abs(a - pos) - Math.abs(b - pos))[0] ?? null;
}
export function openingSpec(o) { const { id, wallId, pos, ...spec } = JSON.parse(JSON.stringify(o)); void id; void wallId; void pos; return spec; }
export function placeOpening(p, spec, wid, pos) {
const at = freeOpeningPos(p, wid, spec.width, pos); if (at === null) return null;
const id = nextId(p, 'o'); p.openings[id] = { id, wallId: wid, pos: at, ...openingSpec(spec) }; return id;
}

export function clampOpenings(p) {
for (const o of Object.values(p.openings)) {
const w = p.walls[o.wallId];
if (!w) { delete p.openings[o.id]; continue; }
const len = wallLen(p, w);
if (len < 30) { delete p.openings[o.id]; continue; }
o.width = Math.min(o.width, len);
o.pos = Math.min(Math.max(0, o.pos), len - o.width);
}
}

export function splitWallAt(p, wid, pos) {
const w = p.walls[wid];
if (!w) return null;
const A = p.nodes[w.a]; const B = p.nodes[w.b];
const len = wallLen(p, w);
const d = Math.min(Math.max(pos, WALL_MIN), len - WALL_MIN);
if (!(len >= 2 * WALL_MIN)) return null;
const nid = addNode(p, Math.round((A.x + ((B.x - A.x) * d) / len) * 10) / 10, Math.round((A.y + ((B.y - A.y) * d) / len) * 10) / 10);
splitWall(p, wid, nid);
return nid;
}

function reverseWall(p, wid) {
const w = p.walls[wid];
const len = wallLen(p, w);
[w.a, w.b] = [w.b, w.a];
[w.sides.L, w.sides.R] = [w.sides.R, w.sides.L];
for (const o of Object.values(p.openings)) if (o.wallId === wid) { o.pos = len - o.pos - o.width; o.hinge = o.hinge ? 0 : 1; o.swing = -(o.swing || 1); if (o.side) o.side = o.side === 'R' ? 'L' : 'R'; }
for (const e of Object.values(p.elec || {})) if (e.wallId === wid && e.pos != null) { e.pos = len - e.pos; e.side = e.side === 'R' ? 'L' : 'R'; }
}

export function canMergeAt(p, nid) {
const ws = wallsAt(p, nid);
if (ws.length !== 2) return false;
const N = p.nodes[nid];
const far = ws.map((w) => p.nodes[w.a === nid ? w.b : w.a]);
const u = { x: far[0].x - N.x, y: far[0].y - N.y }; const v = { x: far[1].x - N.x, y: far[1].y - N.y };
const lu = Math.hypot(u.x, u.y); const lv = Math.hypot(v.x, v.y);
if (!lu || !lv) return false;
return (u.x * v.x + u.y * v.y) / (lu * lv) < -0.996;   // etwa gerade (max. ca. 5° Knick)
}

export function mergeWallsAt(p, nid) {
if (!canMergeAt(p, nid)) return null;
let [w1, w2] = wallsAt(p, nid);
if (w1.b !== nid) reverseWall(p, w1.id);
if (w2.a !== nid) reverseWall(p, w2.id);
const len1 = wallLen(p, w1);
for (const o of Object.values(p.openings)) if (o.wallId === w2.id) { o.wallId = w1.id; o.pos += len1; }
for (const e of Object.values(p.elec || {})) if (e.wallId === w2.id) { e.wallId = w1.id; e.pos += len1; }
for (const r of Object.values(p.rooms)) {
const low = r.slope?.low;
if (low?.includes(w2.id)) r.slope.low = [...new Set(low.map((i) => (i === w2.id ? w1.id : i)))];
}
if (w2.hidden && !w1.hidden) delete w2.hidden;
w1.b = w2.b;
delete p.walls[w2.id];
delete p.nodes[nid];
normalize(p);
return w1.id;
}

export function sharedNode(p, w1id, w2id) {
const a = p.walls[w1id]; const b = p.walls[w2id];
if (!a || !b || a === b) return null;
return [a.a, a.b].find((n) => n === b.a || n === b.b) ?? null;
}

export function canMergeWalls(p, w1id, w2id) {
const n = sharedNode(p, w1id, w2id);
return !!n && canMergeAt(p, n);
}
export function mergeWalls(p, w1id, w2id) {
const n = sharedNode(p, w1id, w2id);
return n ? mergeWallsAt(p, n) : null;
}

export function removeWall(p, wid) {
removeWallRaw(p, wid);
normalize(p);
}

export function moveNode(p, nid, x, y) {
const n = p.nodes[nid];
if (!n) return;
n.x = x; n.y = y;
normalize(p);
}

export const OPENING_NAMES = { door: 'Tür', slide: 'Schiebetür (Glas)', window: 'Fenster', open: 'Durchgang', niche: 'Wandnische' };   // niche: Vertiefung, keine Öffnung (nische.js)
export const openingType = (o) => (o.kind === 'door' && o.slide ? 'slide' : o.kind);
export const isGlazed = (o) => o.kind === 'window' || openingType(o) === 'slide';
export function setOpeningType(o, type) {
const low = o.kind === 'window' || !o.height;   // Fenster sind für eine Tür meist zu niedrig
const leaf = o.kind === 'door' && !o.slide;
o.kind = type === 'slide' ? 'door' : type;
if (type === 'slide') o.slide = true; else delete o.slide;
if (o.kind === 'door') { o.sill = 0; if (low) o.height = type === 'slide' ? 220 : 201; } else if (type === 'window') { o.sill = o.sill || 90; o.height = o.height || 120; }
if (type !== 'window') delete o.sash;
if (type !== 'window' && o.reveal) { delete o.reveal; delete o.side; }   // Trichter gibt es nur am Fenster
if (type !== 'door') delete o.finish; else if (!leaf) o.finish = 'weiss';   // neue Türen sind weiß, alte behalten ihr Aussehen
}

export function openingDefaults(type) {
const size = { slide: { width: 200, height: 220, sill: 0, slide: true }, door: { width: 90, height: 201, sill: 0, finish: 'weiss' }, window: { width: 120, height: 120, sill: 90 }, niche: { width: 60, height: 40, sill: 100, depth: 12 } }[type] || { width: 100, height: 0, sill: 0 };
return { kind: type === 'slide' ? 'door' : type, ...size, hinge: 0, swing: 1 };
}
export function addOpening(p, wid, pos, type) {
const w = p.walls[wid];
if (!w) return null;
const spec = openingDefaults(type);
const id = nextId(p, 'o');
const len = wallLen(p, w);
const width = Math.min(spec.width, len);
p.openings[id] = { id, wallId: wid, pos: Math.min(Math.max(0, pos - width / 2), len - width), ...spec, width };
return id;
}

export const BUILTIN_MODELS = { 'builtin-loop-friends-170x75': 'assets/models/loop-friends-170x75.glb', ...KENNEY_MODELS, ...SALBEI_MODELS, ...EIGENE_MODELS, ...REAL_MODELS };

export const itemModels = (it) => [it.model, it.openModel, it.hinten?.model, it.hinten?.openModel, ...bauModelle(it)].filter(Boolean);

export const MENU_HIDDEN = new Set([...Object.keys(REPLACED_BY), ...VERALTET, 'wanne_loop']);   // wanne_loop: jetzt bau_wanne_loop (src/moebel/)
export const ITEM_CATS = ['Wohnen', 'Essen', 'Küche', SALBEI_CAT, 'Schlafen', 'Bad', 'Arbeiten', 'Flur', 'Deko & Pflanzen', LICHT_CAT, 'Technik', 'Einbauschränke', 'Bau & Höhen'];   // Reihenfolge im Menü
const I = (cat, name, w, d, h, y0, color, extra = {}) => ({ cat, name, w, d, h, y0, color, ...extra });
export const ITEM_PRESETS = {
box: I('Wohnen', 'Quader', 60, 60, 60, 0, '#b9a98f'),
bruestung: I('Bau & Höhen', 'Brüstung (Länge ziehen)', 100, 12, 50, 0, '#ffffff', { onWall: true, laenge: true }),
regal_beidseitig: I('Wohnen', 'Regal, von beiden Seiten offen', 185, 35, 200, 0, '#8a6146', { onWall: true, laenge: true, regal: { deko: true, slope: true } }),
bruestung_glas: I('Bau & Höhen', 'Glasbrüstung (Länge ziehen)', 100, 12, 80, 0, '#ffffff', { onWall: true, laenge: true, art: 'glas', schatten: false }),   // bruestung.js
podest50: I('Bau & Höhen', 'Podest 50 cm', 200, 200, 50, 0, '#c9c2b6', { walk: 'platform', floor: { mat: 'default' } }),
podest20: I('Bau & Höhen', 'Podest 20 cm', 200, 200, 20, 0, '#c9c2b6', { walk: 'platform', floor: { mat: 'default' } }),
bodenflaeche: I('Bau & Höhen', 'Bodenfläche (flach, 2 cm)', 200, 200, 2, 0, '#c9c2b6', { walk: 'platform', floor: { mat: 'default' } }),
treppe50: I('Bau & Höhen', 'Treppe 50 cm (3 Stufen)', 100, 90, 50, 0, '#c9c2b6', { walk: 'stair', steps: 3, floor: { mat: 'default' } }),
treppe100: I('Bau & Höhen', 'Treppe 100 cm', 100, 170, 100, 0, '#c9c2b6', { walk: 'stair', steps: 6, floor: { mat: 'default' } }),
treppe_geschoss: I('Bau & Höhen', 'Treppe 270 cm (Geschoss)', 100, 400, 270, 0, '#c9c2b6', { walk: 'stair', steps: 15, floor: { mat: 'default' } }),
treppe_L: I('Bau & Höhen', 'L-Treppe 270 cm (Viertelwendung)', 230, 330, 270, 0, '#c9c2b6', { walk: 'stair', shape: 'L', steps: 15, style: 'offen', rail: true, fw: 90, floor: { mat: 'default' } }),
treppe_U: I('Bau & Höhen', 'U-Treppe 270 cm (Halbwendung)', 190, 330, 270, 0, '#c9c2b6', { walk: 'stair', shape: 'U', steps: 15, style: 'offen', rail: true, landing: 90, floor: { mat: 'default' } }),
treppe_wendel: I('Bau & Höhen', 'Wendeltreppe 270 cm', 150, 150, 270, 0, '#c9c2b6', { walk: 'stair', shape: 'spiral', steps: 15, style: 'offen', rail: true, floor: { mat: 'default' } }),
treppe_offen: I('Bau & Höhen', 'Treppe offen mit Geländer 270 cm', 100, 400, 270, 0, '#c9c2b6', { walk: 'stair', shape: 'straight', steps: 15, style: 'offen', rail: true, floor: { mat: 'default' } }),
einbauschrank: I('Einbauschränke', 'Einbauschrank (Holzfront)', 120, 60, 220, 0, '#c8a06a', { cab: { front: 'eiche', full: false, handle: 'keine' } }),
einbauschrank_raumhoch: I('Einbauschränke', 'Einbauschrank raumhoch (bis Decke)', 200, 60, 250, 0, '#c8a06a', { cab: { front: 'eiche', full: true, handle: 'keine' } }),
einbauschrank_nische: I('Einbauschränke', 'Einbauschrank niedrig (Sideboard)', 160, 45, 85, 0, '#c8a06a', { cab: { front: 'eiche', full: false, handle: 'stange' } }),
wc: I('Bad', 'WC', 38, 70, 40, 0, '#f4f4f2'),
waschtisch: I('Bad', 'Waschtisch', 60, 45, 20, 80, '#f4f4f2'),
doppelwaschtisch: I('Bad', 'Doppelwaschtisch', 120, 48, 20, 80, '#f4f4f2'),
dusche: I('Bad', 'Duschtasse', 90, 90, 5, 0, '#e6e8ea'),
duschwand: I('Bad', 'Duschabtrennung', 90, 2, 200, 0, '#cfe6f3'),
wanne_loop: I('Bad', 'Vorwand-Wanne 170×75', 170, 75, 60, 0, '#f4f4f2', { model: 'builtin-loop-friends-170x75' }),
wanne: I('Bad', 'Badewanne (Platzhalter)', 170, 75, 55, 0, '#f4f4f2'),
handtuchheizkoerper: I('Bad', 'Handtuchheizkörper', 60, 5, 150, 40, '#f0f0f0'),
spiegelschrank: I('Bad', 'Spiegelschrank', 60, 15, 70, 110, '#dfe7ec'),
waschmaschine: I('Bad', 'Waschmaschine', 60, 60, 85, 0, '#eeeeee'),
kuechenzeile: I('Küche', 'Küchenzeile', 240, 60, 90, 0, '#d8d3c8'),
kuehlschrank: I('Küche', 'Kühlschrank', 60, 65, 185, 0, '#dadde0'),
herd: I('Küche', 'Herd', 60, 60, 90, 0, '#33363a'),
spuele: I('Küche', 'Spüle', 80, 60, 90, 0, '#c9ccd0'),
kuecheninsel: I('Küche', 'Kücheninsel', 180, 90, 92, 0, '#c8b79c'),
sofa: I('Wohnen', 'Sofa', 200, 90, 80, 0, '#7f8f7a'),
sessel: I('Wohnen', 'Sessel', 80, 85, 80, 0, '#8a7f73'),
tisch: I('Wohnen', 'Tisch', 160, 80, 75, 0, '#b88a5a'),
couchtisch: I('Wohnen', 'Couchtisch', 100, 55, 40, 0, '#a9835a'),
stuhl: I('Wohnen', 'Stuhl', 45, 45, 90, 0, '#a9835a'),
tvboard: I('Wohnen', 'TV-Board', 160, 40, 50, 0, '#6b5a4b'),
regal: I('Wohnen', 'Regal', 80, 30, 200, 0, '#c9b79c'),
schrank: I('Wohnen', 'Schrank', 100, 50, 200, 0, '#c9b79c'),
teppich: I('Wohnen', 'Teppich', 200, 140, 1, 0, '#b7a99a'),
bett: I('Schlafen', 'Bett 160×200', 160, 200, 45, 0, '#9db0c4'),
bett90: I('Schlafen', 'Bett 90×200', 90, 200, 45, 0, '#9db0c4'),
nachttisch: I('Schlafen', 'Nachttisch', 45, 40, 50, 0, '#c9b79c'),
kleiderschrank: I('Schlafen', 'Kleiderschrank', 200, 60, 220, 0, '#d6cdbd'),
kommode: I('Schlafen', 'Kommode', 120, 50, 85, 0, '#c9b79c'),
schreibtisch: I('Arbeiten', 'Schreibtisch', 140, 70, 75, 0, '#b8a07e'),
buerostuhl: I('Arbeiten', 'Bürostuhl', 60, 60, 100, 0, '#3b3f45'),
aktenschrank: I('Arbeiten', 'Aktenschrank', 80, 40, 180, 0, '#9aa0a6'),
heizkoerper: I('Technik', 'Heizkörper', 100, 10, 60, 20, '#f2f2f0'),
...LEUCHTEN_PRESETS,   // Leuchten: Verhalten in furniture-leuchten.js, Formen in leuchten3d.js
...REAL_PRESETS,     // realistische Möbel (tools/blender/moebel.py, Poly Haven)
...EIGENE_PRESETS,   // aus Blender (tools/blender/)
...SALBEI_PRESETS,   // Küche in Salbeigrün, selbst gebaut (tools/make-salbei.mjs)
...KENNEY_PRESETS,   // freie 3D-Möbel (Kenney Furniture Kit, CC0)
...BAU_PRESETS,      // Möbel aus Bauplänen (src/moebel/, Objekt-Engine)
};

export function addItem(p, preset, x, y) {
const id = nextId(p, 'i');
const t = preset?.model || preset?.bau ? JSON.parse(JSON.stringify(preset)) : ITEM_PRESETS[preset] || ITEM_PRESETS.box;
const { lamp, ...rest } = t;   // lamp bleibt in der Vorlage, nur Helligkeit und Lichtfarbe gehören dem Möbel
p.items[id] = { id, ...rest, ...(lamp ? { lumen: lamp.lumen, kelvin: lamp.kelvin } : {}), ...(t.floor ? { floor: { ...t.floor } } : {}), ...(t.cab ? { cab: { ...t.cab } } : {}), ...(t.regal ? { regal: { ...t.regal } } : {}), ...(t.bau ? { bau: JSON.parse(JSON.stringify(t.bau)) } : {}), x, y, rot: 0 };
syncBau(p.items[id]);
return id;
}

export function addSkylight(p, x, y) {
const id = nextId(p, 's');
p.skylights[id] = { id, x, y, w: 78, l: 118 };
return id;
}

export const wallsAt = (p, nid) => Object.values(p.walls).filter((w) => w.a === nid || w.b === nid);

export function migrate(data) {
if (Number(data?.v) > VERSION) throw new Error('Das Projekt stammt aus einer neueren Version der App');
const p = { ...newProject(), ...data };
p.meta = { grid: 10, thick: 12, height: 250, ...(data.meta || {}) };
for (const k of ['nodes', 'walls', 'openings', 'rooms', 'items', 'skylights', 'elec']) if (!p[k] || typeof p[k] !== 'object') p[k] = {};
p.strips = cleanStrips(p.strips);
p.roof = normRoof(data.roof); p.site = normSite(data.site);
p.sockel = normSockel(data.sockel);
const palette = cleanPalette(data.palette); if (palette) p.palette = palette; else delete p.palette;   // nur Abweichungen (palette.js)
if (!Array.isArray(p.materials)) p.materials = [];
p.roomMemory = Array.isArray(p.roomMemory) ? p.roomMemory.filter((e) => e?.id && Array.isArray(e.outlines) && e.outlines.length) : [];
if (!p.prices || typeof p.prices !== 'object') p.prices = {};
for (const items of [p.items, ...(p.variants?.list || []).map((v) => v.items)]) for (const it of Object.values(items || {})) nachziehen(it);
p.v = VERSION;
try { normalize(p); } catch { /* defekte Daten: unverändert lassen */ }   // schließt kleine Lücken zwischen Wandenden in älteren Projekten
return p;
}

export class Store {
constructor(project, derive) {
this.p = project;
this.derive = derive;
this.undoStack = [];
this.redoStack = [];
this.listeners = new Set();
this.rev = 0;          // zählt jede Änderung
this.refresh();
}
on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
refresh() { this.p.strips ??= {}; this.derived = this.derive(this.p); }   // Stände von außen können älter sein als die Lichtbänder
emit(kind = 'change') { this.rev++; this.refresh(); for (const fn of this.listeners) fn(kind); }
snapshot() { return JSON.stringify(this.p); }
apply(fn, coalesce = null) {
const before = this.snapshot();
fn(this.p);
normalize(this.p);
if (coalesce && coalesce === this._last) { /* Schritt bleibt */ } else {
this.undoStack.push(before);
if (this.undoStack.length > 100) this.undoStack.shift();
}
this._last = coalesce;
this.redoStack.length = 0;
this.emit();
}
breakCoalesce() { this._last = null; }
undo() {
if (!this.undoStack.length) return false;
this.redoStack.push(this.snapshot());
this.p = JSON.parse(this.undoStack.pop());
this._last = null;
this.emit('history');
return true;
}
redo() {
if (!this.redoStack.length) return false;
this.undoStack.push(this.snapshot());
this.p = JSON.parse(this.redoStack.pop());
this._last = null;
this.emit('history');
return true;
}
load(project) {
this.p = project;
this.undoStack = [];
this.redoStack = [];
this._last = null;
this.emit('load');
}
}
