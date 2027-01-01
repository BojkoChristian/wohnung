import { lineIntersect, dist } from './geom2d.js';
import { wallLen } from './model.js';
import { floorZ, wallZ, roomAt } from './rooms.js';
import { faceRoom } from './surfaces.js';
import { normSockel } from './ausbau.js';
import { trimOf } from './tueren.js';
import { isNiche, nischenSeite } from './nische.js';
import { kamine, freieSeiten } from './kamin.js';
import { itemPoly } from './collision.js';
import { istEingeputzt, eingebauteKamine, verdeckt } from './eingeputzt.js';
import { einbauten, vorEinbau } from './einbau.js';

export const NIEDRIG = 20;    // cm: Wandflächen, die niedriger zu sehen sind, bekommen keine Leiste
const KANTE = 5;              // cm: Wände bis hierher sind nur Stufenkanten, oben liegt der Boden (wie in view3d.js)
const MIN_PIECE = 0.5;        // cm: kürzere Reststücke einer Wandfläche entfallen
const MITRE_MAX = 4;          // Gehrung höchstens so viel mal die Dicke weit, sonst stumpf

const add = (P, v, k) => ({ x: P.x + v.x * k, y: P.y + v.y * k });
const sub = (A, B) => ({ x: A.x - B.x, y: A.y - B.y });
const dot = (a, b) => a.x * b.x + a.y * b.y;
const cross = (a, b) => a.x * b.y - a.y * b.x;
const unit = (v) => { const l = Math.hypot(v.x, v.y) || 1; return { x: v.x / l, y: v.y / l }; };
const left = (u) => ({ x: -u.y, y: u.x });
const low = (w) => w.height > 0 && w.height < NIEDRIG;
const kante = (w) => w.height > 0 && w.height <= KANTE;

const weiter = (p, nid, u, passt) => Object.values(p.walls).some((q) => {
if (q.hidden || (q.a !== nid && q.b !== nid) || !passt(q)) return false;
const N = p.nodes[nid]; const F = p.nodes[q.a === nid ? q.b : q.a]; return !!F && dot(unit(sub(F, N)), u) > 0.99;
});

const roomOf = (p, derived, wallId, side) => faceRoom(p, derived, { wallId, side });

function standing(p, derived) {
return Object.values(p.walls).filter((w) => {
if (w.hidden || w.z0 > 0 || !p.nodes[w.a] || !p.nodes[w.b] || !(wallLen(p, w) > 0)) return false;
if (!low(w)) return true;
const [l, r] = ['L', 'R'].map((side) => derived.rooms[roomOf(p, derived, w.id, side)]?.room);
return !!l && !!r && floorZ(l) !== floorZ(r);
});
}

function loops(p, walls) {
const out = new Map(); const hes = [];
for (const w of walls) for (const [a, b] of [[w.a, w.b], [w.b, w.a]]) {
const he = { w, a, b, fwd: a === w.a, ang: Math.atan2(p.nodes[b].y - p.nodes[a].y, p.nodes[b].x - p.nodes[a].x) };
hes.push(he); (out.get(a) || out.set(a, []).get(a)).push(he);
}
for (const list of out.values()) list.sort((x, y) => x.ang - y.ang);
const next = (he) => { const list = out.get(he.b); const i = list.findIndex((q) => q.w === he.w && q.b === he.a); return list[(i - 1 + list.length) % list.length]; };
const used = new Set(); const all = [];
for (const start of hes) {
const loop = []; for (let he = start; !used.has(he); he = next(he)) { used.add(he); loop.push(he); }
if (loop.length) all.push(loop);
}
return all;
}

function edgesOf(p, loop) {
const side = (he) => (he.fwd ? 'L' : 'R');
const info = loop.map((he) => {
const u = unit(sub(p.nodes[he.b], p.nodes[he.a])); const n = left(u); const h = he.w.thick / 2;
return { he, u, n, h, line: add(p.nodes[he.a], n, h) };
});
const joints = info.map((e, i) => {
const f = info[(i + 1) % info.length]; const N = p.nodes[e.he.b];
if (e.he.w === f.he.w) {   // freies Ende: Die Wand steht um ihre halbe Dicke über den Knoten, die Stirnseite in zwei Hälften
const schwebt = weiter(p, e.he.b, e.u, (q) => q.z0 > 0);   // gerade weiter schwebend: am Knoten Schluss, darunter keine Leiste
const mid = add(N, e.u, schwebt ? 0 : e.h); const E1 = add(mid, e.n, e.h); const E2 = add(mid, e.n, -e.h);
return { end: E1, start: E2, extra: schwebt ? [] : [[E1, mid, e.he], [mid, E2, f.he]] };
}
const turn = cross(e.u, f.u); const straight = Math.abs(turn) < 0.05 && dot(e.u, f.u) > 0;
let C = straight ? (Math.abs(e.h - f.h) < 0.25 ? add(N, e.n, e.h) : null) : lineIntersect(e.line, e.u, f.line, f.u);
if (C && dist(C, N) > 3 * Math.max(e.he.w.thick, f.he.w.thick)) C = null;
if (C) return { end: C, start: C, extra: [] };
const C1 = add(N, e.n, e.h); const C2 = add(N, f.n, f.h);   // Versatz: die dickere Wand zeigt ihre Stirnseite
return { end: C1, start: C2, extra: dist(C1, C2) > 0.05 ? [[C1, C2, e.h > f.h ? e.he : f.he]] : [] };
});
const out = [];
info.forEach((e, i) => {
const P0 = joints[(i + info.length - 1) % info.length].start; const P1 = joints[i].end;
out.push({ P0, P1, u: e.u, n: e.n, len: dot(sub(P1, P0), e.u), wallId: e.he.w.id, side: side(e.he), face: true, a: e.he.a, b: e.he.b });
for (const [A, B, he] of joints[i].extra) { const u = unit(sub(B, A)); out.push({ P0: A, P1: B, u, n: left(u), len: dist(A, B), wallId: he.w.id, side: side(he), face: false }); }
});
return out;
}

function cuts(p, derived, e, top) {
const out = [];
for (const o of Object.values(p.openings)) {
const w = p.walls[o.wallId]; if (!w) continue;
if (isNiche(o) && (o.wallId !== e.wallId || nischenSeite(o) !== e.side)) continue;   // die Nische gibt es nur auf ihrer Wandseite
const A = p.nodes[w.a]; const v = unit(sub(p.nodes[w.b], A));
if (Math.abs(cross(v, e.u)) > 0.02 || Math.abs(dot(sub(A, e.P0), e.n) + w.thick / 2) > 0.6) continue;   // liegt nicht in dieser Wandfläche
const bottom = wallZ(derived, w).open + (o.kind === 'door' || o.kind === 'open' ? 0 : o.sill || 0);
if (bottom >= top - 0.01) continue;   // darunter ist Wand: Die Leiste läuft durch
const t = trimOf(o);
const q = [o.pos - t, o.pos + o.width + t].map((s) => dot(sub(add(A, v, s), e.P0), e.u));
out.push([Math.min(...q), Math.max(...q)]);
}
return out;
}

function remaining(len, list) {
let parts = [[0, len]];
for (const [a, b] of list) parts = parts.flatMap(([x, y]) => (b <= x || a >= y ? [[x, y]] : [[x, Math.min(y, a)], [Math.max(x, b), y]].filter(([m, n]) => n - m > 0.01)));
return parts;
}

export function sockelParts(p, derived) {
const s = normSockel(p.sockel); if (!s.on) return [];
const out = [];
for (const loop of loops(p, standing(p, derived))) {
const list = edgesOf(p, loop).map((e) => {
const w = p.walls[e.wallId]; const side = w.sides?.[e.side];
const mid = add(add(e.P0, e.u, e.len / 2), e.n, 1);
const rid = e.face ? roomOf(p, derived, e.wallId, e.side) : roomAt(derived, mid);
const room = derived.rooms[rid]?.room;
if (!room || room.noSockel || (side?.tile && side.tileTo > 0) || !(e.len > 0.05)) return { ...e, pieces: [] };
const z = floorZ(room);
if (w.height > 0) {   // so hoch ist die Fläche von diesem Raum aus zu sehen
const sicht = wallZ(derived, w).open - z + (kante(w) ? 0 : w.height);
if (sicht < NIEDRIG) return { ...e, pieces: [], oben: kante(w) && sicht < 0.5 };
}
const spans = e.face ? remaining(e.len, cuts(p, derived, e, z + s.h)) : [[0, e.len]];
const pieces = spans.filter(([a, b]) => b - a > (e.face ? MIN_PIECE : 0.05)).map(([a, b]) => {
const A = add(e.P0, e.u, a); const B = add(e.P0, e.u, b);
return { room: rid, z, h: s.h, d: s.d, A, B, A2: add(A, e.n, s.d), B2: add(B, e.n, s.d), u: e.u, n: e.n, capA: true, capB: true, atStart: a < 0.05, atEnd: b > e.len - 0.05 };
});
return { ...e, pieces };
});
list.forEach((e, i) => {   // oben auf einer Stufenkante liegt der Boden: Leisten der Nachbarwände, die gerade weitergehen, laufen darüber
if (!e.oben) return;
const w = p.walls[e.wallId]; const [L, R] = ['L', 'R'].map((s) => derived.rooms[roomOf(p, derived, w.id, s)]?.room);
if (!L || !R || floorZ(L) === floorZ(R)) return;
const voll = (q) => !(q.z0 > 0) && !low(q);
for (const [f, nid, ende] of [[list[(i + list.length - 1) % list.length], e.a, true], [list[(i + 1) % list.length], e.b, false]]) {
const q = ende ? f.pieces.at(-1) : f.pieces[0]; const sin = Math.abs(cross(e.u, f.u));
if (!q || !(ende ? q.atEnd : q.atStart) || sin < 0.5 || !weiter(p, nid, ende ? f.u : { x: -f.u.x, y: -f.u.y }, voll)) continue;
const k = ((ende ? 1 : -1) * w.thick) / sin;
if (ende) { q.B = add(q.B, f.u, k); q.B2 = add(q.B2, f.u, k); } else { q.A = add(q.A, f.u, k); q.A2 = add(q.A2, f.u, k); }
}
});
list.forEach((e, i) => {   // Gehrung, wo beide Kanten bis zur Ecke eine Leiste haben
const f = list[(i + 1) % list.length]; const a = e.pieces.at(-1); const b = f.pieces[0];
if (!a || !b || a === b || !a.atEnd || !b.atStart || a.z !== b.z || dist(a.B, b.A) > 0.05) return;
const Q = Math.abs(cross(e.u, f.u)) < 0.02 ? (dot(e.u, f.u) > 0 ? a.B2 : null) : lineIntersect(a.A2, e.u, b.A2, f.u);
if (!Q || dist(Q, a.B) > MITRE_MAX * s.d) return;
a.B2 = Q; b.A2 = Q; a.capB = false; b.capA = false;
});
for (const e of list) for (const q of e.pieces) { delete q.atStart; delete q.atEnd; out.push(q); }
}
return anPutz(p, umKamine(p, derived, s, out));
}

function umKamine(p, derived, s, parts) {
const eins = eingebauteKamine(p);   // ein gemauerter Ofen davor: Der Kamin bekommt keine eigene Leiste, die der Wand endet stumpf an ihm
for (const k of kamine(p)) {
const poly = itemPoly(k); const glatt = eins.has(k.id); const seiten = glatt ? [] : freieSeiten(p, k);
parts = parts.flatMap((q) => {
const t = poly.map((c) => dot(sub(c, q.A), q.u)); const n = poly.map((c) => dot(sub(c, q.A), q.n));
const t0 = Math.min(...t); const t1 = Math.max(...t); const vor = Math.max(...n); const len = dot(sub(q.B, q.A), q.u);
if (vor <= 0.5 || Math.min(...n) > q.d || t1 <= 0.01 || t0 >= len - 0.01) return [q];   // bündig oder woanders: die Leiste läuft durch
const innen = glatt ? 0 : Math.min(q.d, vor);
const stueck = [];
if (t0 > 0.05) stueck.push({ ...q, B: add(q.A, q.u, t0), B2: add(add(q.A, q.u, t0 - innen), q.n, q.d), capB: glatt });
if (t1 < len - 0.05) stueck.push({ ...q, A: add(q.A, q.u, t1), A2: add(add(q.A, q.u, t1 + innen), q.n, q.d), capA: glatt });
return stueck;
});
for (const f of seiten) {
const mid = add(add(f.A, f.u, dist(f.A, f.B) / 2), f.n, 1);
const rid = roomAt(derived, mid); const room = derived.rooms[rid]?.room; if (!room || room.noSockel) continue;
const ab = (P, ecke, richtung) => add(add(P, f.n, s.d), f.u, ecke ? richtung * s.d : -richtung * s.d);
parts.push({ room: rid, z: floorZ(room), h: s.h, d: s.d, A: f.A, B: f.B, A2: ab(f.A, f.eckeA, -1), B2: ab(f.B, f.eckeB, 1), u: f.u, n: f.n, capA: false, capB: false });
}
}
return parts;
}

function anPutz(p, parts) {
const REST = 4;
for (const [it, wie] of [...Object.values(p.items).filter(istEingeputzt).map((it) => [it, verdeckt]), ...einbauten(p).map((it) => [it, vorEinbau])]) parts = parts.flatMap((q) => {
const weg = wie(it, q); const len = dot(sub(q.B, q.A), q.u); if (!weg || weg[1] < 0.5 || weg[0] > len - 0.5) return [q];
const am = (t) => add(q.A, q.u, t); const out = [];
if (weg[0] > REST) out.push({ ...q, B: am(weg[0]), B2: add(am(weg[0]), q.n, q.d), capB: false });
if (weg[1] < len - REST) out.push({ ...q, A: am(weg[1]), A2: add(am(weg[1]), q.n, q.d), capA: false });
return out;
});
return parts;
}

export function sockelLength(p, derived) {
const rooms = new Map(); let m = 0;
for (const q of sockelParts(p, derived)) { const l = dist(q.A, q.B) / 100; m += l; rooms.set(q.room, (rooms.get(q.room) || 0) + l); }
return { m: Math.round(m * 100) / 100, rooms };
}
