import * as THREE from 'three';
import { doorParts, finishOf } from './tueren.js';
import { wallFace, faceSpan } from './wallspan.js';
import { tuerFlaeche } from './palette.js';

const M = 0.01;
const UV = 40;   // Texturkoordinaten der Werkstoffe: Viertelmillimeter (werkstoffe.js), also 40 je cm
const WERK = { eiche: 'eiche', nussbaum: 'nussbaum', nussbaum_hell: 'nussbaum_hell', schwarzeiche: 'schwarzeiche', salbei: 'lack-salbei' };

export function buildDoor(batch, p, o, { t0, t1, oz, head, above, A, ux, uy, nL, th }) {
const finish = finishOf(o); const h = head - oz; const wd = t1 - t0;
if (h < 20) return;
const space = { above };
for (const side of ['L', 'R']) { const s = faceSpan(p, wallFace(p, o.wallId, side), t0, t1, o.id); space[side] = { lo: t0 - s.lo, hi: s.hi - t1 }; }
for (const q of doorParts(o, wd, h, th, space)) {
const key = `tuer:${finish}:${q.part}`;
const tall = q.y1 - q.y0 >= q.u1 - q.u0;   // Maserung läuft längs
const P = (u, y, n) => ({ x: (A.x + ux * (t0 + u) + nL.x * n) * M, y: (oz + y) * M, z: (A.y + uy * (t0 + u) + nL.y * n) * M, u: (tall ? y : u) * UV, v: (tall ? u + n : y + n) * UV });
const { u0, u1, y0, y1, n0, n1 } = q;
batch.poly(key, [P(u0, y0, n1), P(u1, y0, n1), P(u1, y1, n1), P(u0, y1, n1)], [nL.x, 0, nL.y]);
batch.poly(key, [P(u0, y0, n0), P(u1, y0, n0), P(u1, y1, n0), P(u0, y1, n0)], [-nL.x, 0, -nL.y]);
batch.poly(key, [P(u1, y0, n0), P(u1, y0, n1), P(u1, y1, n1), P(u1, y1, n0)], [ux, 0, uy]);
batch.poly(key, [P(u0, y0, n0), P(u0, y0, n1), P(u0, y1, n1), P(u0, y1, n0)], [-ux, 0, -uy]);
batch.poly(key, [P(u0, y1, n0), P(u1, y1, n0), P(u1, y1, n1), P(u0, y1, n1)], [0, 1, 0]);
batch.poly(key, [P(u0, y0, n0), P(u1, y0, n0), P(u1, y0, n1), P(u0, y0, n1)], [0, -1, 0]);
}
}

export function lackMaterial(color, cache, roughness = 0.5) {
const id = `${color}|${roughness}`;
if (!cache.has(id)) cache.set(id, new THREE.MeshStandardMaterial({ color, roughness }));
return cache.get(id);
}
export function doorMaterial(key, werk, cache) {
const [, finish, part] = key.split(':');
if (part === 'metall') return werk.material('edelstahl');
if (part === 'fuge') return lackMaterial(tuerFlaeche(finish, 'fuge').ton, cache, 0.9);
return WERK[finish] ? werk.material(WERK[finish]) : lackMaterial('#ffffff', cache);
}
