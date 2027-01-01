import { nischenTiefe, nischenSeite } from './nische.js';
import { floorZ } from './rooms.js';
import { clamp } from './geom2d.js';


export function nische3d(view, batch, p, derived, w, t0, t1, pc, P3, th, nL, len, o, oz, key) {
const S = nischenSeite(o); const K = S === 'L' ? 'R' : 'L'; const s = S === 'L' ? 1 : -1;
const D = nischenTiefe(w, o); const off = s * th; const back = off - s * D;
const lo = Math.max(pc.base, oz + (o.sill || 0)); const hi = Math.min(oz + (o.sill || 0) + o.height, Math.min(pc.h0, pc.h1) - 3);
const solid = { ...pc, b0: pc.base, b1: pc.base, u0: pc.h0, u1: pc.h1 };
if (D < 1 || hi - lo < 5) { view.piece(batch, p, w, t0, t1, solid, P3, th, nL, len); return; }
if (lo > pc.base + 0.01) view.piece(batch, p, w, t0, t1, { ...solid, u0: lo, u1: lo, lift: null, noTop: true }, P3, th, nL, len);
view.piece(batch, p, w, t0, t1, { ...solid, b0: hi, b1: hi, noBottom: true }, P3, th, nL, len);

const ux = nL.y; const uy = -nL.x;   // Wandrichtung
const side = w.sides[S];
const face = (sideKey, at) => {
const d = sideKey === 'L' ? 1 : -1;
const f = { wallId: w.id, side: sideKey, quad: [{ t: t0, y: lo }, { t: t1, y: lo }, { t: t1, y: hi }, { t: t0, y: hi }], nrm: { x: nL.x * d, y: nL.y * d }, z: pc.z[sideKey], base: pc.base,
u: (t) => (t < 0.001 || t > len - 0.001 ? pc.pat.end(clamp(t, 0, len), th * d) : t + pc.pat.u0), P: (t, y) => P3(t, at, y) };
view.faces.push(f); view.paintFace(batch, w.sides[sideKey], f);
};
face(K, -off);
face(S, back);
for (const [t, dir] of [[t0, 1], [t1, -1]]) if (t <= o.pos + 0.2 && dir > 0 || t >= o.pos + o.width - 0.2 && dir < 0) view.paintFace(batch, side, { quad: [{ t: 0, y: lo }, { t: D, y: lo }, { t: D, y: hi }, { t: 0, y: hi }], z: pc.z[S], nrm: { x: ux * dir, y: uy * dir }, u: (a) => a, P: (a, y) => P3(t, off - s * a, y) });
const flat = (y) => (side.tile && side.tileTo > 0 && pc.z[S] + side.tileTo >= y - 0.1 ? key(side.tile, side.layout, side.turn) : side.mat);
const room = derived.rooms[derived.wallSides[w.id]?.[S]]?.room;
const ground = room && lo - floorZ(room) < 0.5 ? key(room.floor?.mat || 'default', room.floor?.layout, room.floor?.turn) : flat(lo);
batch.poly(ground, [P3(t0, off, lo), P3(t1, off, lo), P3(t1, back, lo), P3(t0, back, lo)], [0, 1, 0]);
batch.poly(flat(hi), [P3(t0, off, hi), P3(t1, off, hi), P3(t1, back, hi), P3(t0, back, hi)], [0, -1, 0]);
for (const [t, cut, dir] of [[t0, pc.cut0, -1], [t1, pc.cut1, 1]]) {
const a = Math.max(lo, cut);
if (a < hi - 0.01) batch.poly('edge', [P3(t, back, a), P3(t, -off, a), P3(t, -off, hi), P3(t, back, hi)], [ux * dir, 0, uy * dir]);
}
}
