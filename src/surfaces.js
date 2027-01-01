import { dist, projectOnSegment } from './geom2d.js';
import { wallLen, uid } from './model.js';
import { roomAt, floorZ, wallZ, wallTopAt, topBreaks, ceilingAt } from './rooms.js';
import { BUILTIN } from './material-data.js';

const NO_WALL_PAINT = new Set(['default', 'holz-eiche']);   // Ersatzfarbe und Bodenfarbe stehen nicht bei den Wandfarben
export const TILE_HEIGHT = 120;   // Fliesenhöhe (cm), wenn eine Wand zum ersten Mal Fliesen bekommt

export const wallPaints = (p) => [...BUILTIN, ...p.materials].filter((m) => m.type === 'color' && !NO_WALL_PAINT.has(m.id));
export const wallTiles = (p) => [...BUILTIN, ...p.materials].filter((m) => m.type === 'tile');

const other = (side) => (side === 'L' ? 'R' : 'L');
export const sameFace = (a, b) => a.wallId === b.wallId && a.side === b.side;
const surfaceOf = (p, f) => p.walls[f.wallId].sides[f.side];

export function sideAt(p, wid, P) {
const w = p.walls[wid]; const A = p.nodes[w.a]; const B = p.nodes[w.b];
return (P.x - A.x) * -(B.y - A.y) + (P.y - A.y) * (B.x - A.x) >= 0 ? 'L' : 'R';
}
export function faceRoom(p, derived, f) {
const rid = derived.wallSides[f.wallId]?.[f.side]; if (rid) return rid;
const w = p.walls[f.wallId]; const A = p.nodes[w.a]; const B = p.nodes[w.b]; const len = wallLen(p, w) || 1;
const o = (w.thick / 2 + 1) * (f.side === 'L' ? 1 : -1);
return roomAt(derived, { x: (A.x + B.x) / 2 - ((B.y - A.y) / len) * o, y: (A.y + B.y) / 2 + ((B.x - A.x) / len) * o });
}
export function clickedSide(p, derived, wid, P) {
const [l, r] = ['L', 'R'].map((side) => faceRoom(p, derived, { wallId: wid, side }));
return !l !== !r ? (l ? 'L' : 'R') : sideAt(p, wid, P);
}
export function selectedFace(p, derived, sel) {
const f = { wallId: sel.id, side: sel.side || 'L' };
if (!sel.side && !faceRoom(p, derived, f) && faceRoom(p, derived, { ...f, side: 'R' })) f.side = 'R';
return f;
}
export const backFace = (f) => ({ ...f, side: other(f.side) });
export function roomFaces(p, derived, rid) {
const out = [];
for (const w of Object.values(p.walls)) if (!w.hidden) for (const side of ['L', 'R']) if (faceRoom(p, derived, { wallId: w.id, side }) === rid) out.push({ wallId: w.id, side });
return out;
}

export function stirnSeiten(p, w, nid) {
const am = Object.values(p.walls).filter((o) => o.a === nid || o.b === nid);
const q = am.find((o) => o.id !== w.id); if (am.length !== 2 || q.hidden || q.thick !== w.thick) return null;
const N = p.nodes[nid]; const [u, v] = [w, q].map((o) => { const F = p.nodes[o.a === nid ? o.b : o.a]; const l = dist(F, N) || 1; return { x: (F.x - N.x) / l, y: (F.y - N.y) / l }; });
if (u.x * v.x + u.y * v.y > -0.9999) return null;
const amPunkt = (o) => Object.values(p.openings).some((x) => x.wallId === o.id && x.kind !== 'niche' && (o.a === nid ? x.pos < 0.5 : x.pos + x.width > wallLen(p, o) - 0.5));
const gleich = (w.a === nid) === (q.b === nid);   // Nachbar läuft in dieselbe Richtung: links bleibt links
if (amPunkt(q)) return amPunkt(w) ? null : gleich ? q.sides : { L: q.sides.R, R: q.sides.L };
const gefliest = (s) => !!s.tile && s.tileTo > 0;
const eine = !w.height && q.height > 0 && gefliest(q.sides.L) && gefliest(q.sides.R) && ['L', 'R'].map((k) => w.sides[k]).find(gefliest);
return eine ? { L: gefliest(w.sides.L) ? w.sides.L : eine, R: gefliest(w.sides.R) ? w.sides.R : eine } : null;
}

const look = (s) => JSON.stringify([s.mat, ...(s.tileTo > 0 ? [s.tile, s.tileTo, s.layout || '', Number(s.turn) || 0] : [])]);
export function wallFace(p, derived, f) {
const out = [f]; const w0 = p.walls[f.wallId]; if (!w0) return [];
const rid = faceRoom(p, derived, f);
for (const end of [f.side === 'L' ? 'a' : 'b', f.side === 'L' ? 'b' : 'a']) {   // in beide Richtungen weitergehen
let cur = f; let nid = w0[end];
for (let i = 0; i < 50; i++) {
const w = p.walls[cur.wallId]; const N = p.nodes[nid]; const from = p.nodes[w.a === nid ? w.b : w.a]; const l = dist(from, N) || 1;
const d = { x: (N.x - from.x) / l, y: (N.y - from.y) / l };   // Laufrichtung
const s = (cur.side === 'L') === (w.b === nid) ? 1 : -1; const n = { x: -d.y * s, y: d.x * s };   // zeigt aus der Fläche heraus
let next = null; let behind = 0; let front = false;
for (const q of Object.values(p.walls)) {
if (q.id === w.id || (q.a !== nid && q.b !== nid)) continue;
const F = p.nodes[q.a === nid ? q.b : q.a]; const k = dist(F, N) || 1; const u = { x: (F.x - N.x) / k, y: (F.y - N.y) / k };
if (u.x * d.x + u.y * d.y > 0.99999) next = q; else if (u.x * n.x + u.y * n.y > 0.001) front = true; else behind++;
}
if (!next || front || !behind || next.hidden || next.thick !== w.thick || (next.height || 0) !== (w.height || 0) || (next.z0 || 0) !== (w.z0 || 0)) break;
const g = { wallId: next.id, side: (next.a === nid) === (s === 1) ? 'L' : 'R' };
if (out.some((q) => sameFace(q, g)) || faceRoom(p, derived, g) !== rid || look(surfaceOf(p, g)) !== look(surfaceOf(p, f))) break;
out.push(g); cur = g; nid = next.a === nid ? next.b : next.a;
}
}
return out;
}

export function faceHeight(p, derived, f) {
const w = p.walls[f.wallId]; const rid = faceRoom(p, derived, f); const z = rid ? floorZ(derived.rooms[rid].room) : 0;
if (w.height > 0) return Math.max(1, Math.ceil(wallZ(derived, w).open + w.height - z));
const own = derived.wallSides[f.wallId]?.[f.side]; const A = p.nodes[w.a]; const B = p.nodes[w.b]; const len = wallLen(p, w) || 1;
const o = (w.thick / 2) * (f.side === 'L' ? 1 : -1); const ox = (-(B.y - A.y) / len) * o; const oy = ((B.x - A.x) / len) * o;   // an der sichtbaren Fläche: Unter einer Schräge ist die Decke dort anders hoch als über der Wandmitte
const hs = topBreaks(p, derived, w).map((t) => (own ? ceilingAt(derived, own, A.x + ((B.x - A.x) * t) / len + ox, A.y + ((B.y - A.y) * t) / len + oy) : wallTopAt(p, derived, w, t)) - z);
return Math.max(1, Math.ceil(Math.max(...hs) - 0.01));
}

function paintedSide(side, { full, ...spec }, height) {
const s = { ...side, ...spec };
if (full) s.tileTo = height;
else if (spec.mat && spec.tile === undefined && spec.tileTo === undefined && side.tileTo >= height) s.tileTo = 0;
return s;
}
function stepFaces(p, derived, faces) {
const all = [...new Set(faces.map((f) => faceRoom(p, derived, f)))].filter((rid) => rid && roomFaces(p, derived, rid).every((q) => faces.some((f) => sameFace(q, f))));
return Object.values(p.walls).filter((w) => w.hidden).flatMap((w) => ['L', 'R'].filter((side) => all.includes(derived.wallSides[w.id]?.[side])).map((side) => ({ wallId: w.id, side })));
}
export function paintFaces(p, derived, faces, spec, dry = false) {
let n = 0; const seen = faces.filter((f) => p.walls[f.wallId] && !p.walls[f.wallId].hidden);
for (const f of [...seen, ...stepFaces(p, derived, seen)]) {
const w = p.walls[f.wallId];
const next = paintedSide(w.sides[f.side], spec, faceHeight(p, derived, f));
if (Object.keys(next).every((k) => next[k] === w.sides[f.side][k])) continue;
n++; if (!dry) w.sides[f.side] = next;
}
return n;
}
export const previewSide = (p, derived, f, spec) => paintedSide(surfaceOf(p, f), spec, faceHeight(p, derived, f));
export function commonSurface(p, faces) {
const out = {};
for (const k of ['mat', 'tile', 'tileTo', 'layout', 'turn']) { const v = new Set(faces.map((f) => surfaceOf(p, f)[k] || (k === 'turn' || k === 'tileTo' ? 0 : ''))); if (v.size === 1) [out[k]] = v; }
return out;
}

export function ownColor(p, color, prev = null) {
const hex = color.toLowerCase(); const same = wallPaints(p).find((m) => m.id !== prev && m.color?.toLowerCase() === hex);
if (same) { if (prev) p.materials = p.materials.filter((m) => m.id !== prev); return { id: same.id, created: false }; }
const old = prev && p.materials.find((m) => m.id === prev); if (old) { old.color = hex; return { id: prev, created: true }; }
let n = 1; while (p.materials.some((m) => m.name === `Eigene Farbe ${n}`)) n++;
const id = `mat-${uid()}`; p.materials.push({ id, type: 'color', name: `Eigene Farbe ${n}`, color: hex });
return { id, created: true };
}

export function faceLine(p, derived, f) {
const d = derived.rooms[derived.wallSides[f.wallId]?.[f.side]]; const i = d ? d.loop.findIndex((h) => h.wid === f.wallId && h.fwd === (f.side === 'L')) : -1;
if (i >= 0) return d.faces[i];
const w = p.walls[f.wallId]; const A = p.nodes[w.a]; const B = p.nodes[w.b]; const len = wallLen(p, w) || 1; const o = (w.thick / 2) * (f.side === 'L' ? 1 : -1);
return [A, B].map((N) => ({ x: N.x - ((B.y - A.y) / len) * o, y: N.y + ((B.x - A.x) / len) * o }));
}
export function faceAt(p, derived, P, near, tol) {
const rid = roomAt(derived, P); let best = null; let bd = rid ? near : tol;
const faces = rid ? roomFaces(p, derived, rid) : Object.values(p.walls).filter((w) => !w.hidden).map((w) => ({ wallId: w.id, side: sideAt(p, w.id, P) }));
for (const f of faces) { const [A, B] = faceLine(p, derived, f); const d = projectOnSegment(P, A, B).d; if (d <= bd) { bd = d; best = f; } }
return { room: rid, face: best };
}
