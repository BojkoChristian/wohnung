import { sockelParts } from './sockel.js';
import { normSockel } from './ausbau.js';

const M = 0.01;
const FASE = 0.4;   // cm

export function buildSockel(batch, p, derived) {
const key = `sockel:${normSockel(p.sockel).color}`;
for (const q of sockelParts(p, derived)) {
const c = Math.min(FASE, q.d / 2, q.h / 4);
const k = (q.d - c) / q.d;   // hintere Kante der Fase liegt zwischen Wand und Front, auch auf der Gehrung
const at = (P, y) => ({ x: P.x * M, y: (q.z + y) * M, z: P.y * M });
const mix = (W, F) => ({ x: W.x + (F.x - W.x) * k, y: W.y + (F.y - W.y) * k });
const A1 = mix(q.A, q.A2); const B1 = mix(q.B, q.B2); const n = [q.n.x, 0, q.n.y];
batch.poly(key, [at(q.A2, 0), at(q.B2, 0), at(q.B2, q.h - c), at(q.A2, q.h - c)], n);
batch.poly(key, [at(q.A2, q.h - c), at(q.B2, q.h - c), at(B1, q.h), at(A1, q.h)], [n[0], 1, n[2]]);
batch.poly(key, [at(A1, q.h), at(B1, q.h), at(q.B, q.h), at(q.A, q.h)], [0, 1, 0]);
for (const [on, W, F, F1, s] of [[q.capA, q.A, q.A2, A1, -1], [q.capB, q.B, q.B2, B1, 1]]) {
if (on) batch.poly(key, [at(W, 0), at(F, 0), at(F, q.h - c), at(F1, q.h), at(W, q.h)], [q.u.x * s, 0, q.u.y * s]);
}
}
}
