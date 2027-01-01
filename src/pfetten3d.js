import * as THREE from 'three';
import { purlinProfile, purlinPoint, JOINT } from './pfetten.js';

const UV = 0.00025;   // Texturkoordinaten der Werkstoffe: Viertelmillimeter

export function buildPurlins(derived, werk, material = (key) => werk.material(key)) {
if (!derived.purlins?.some((q) => q.segs.length)) return null;
const R = derived.roof; const cfg = R.roof.purlins; const nets = new Map();
const net = (k) => { if (!nets.has(k)) nets.set(k, { pos: [], nor: [], uv: [] }); return nets.get(k); };
const beam = (key, q, profile, s0, s1, shift) => {
const n = net(key); const at = (s, [d, y]) => { const P = purlinPoint(R, q.c, s, d); return [P.x / 100, y / 100, P.y / 100]; };
const mid = profile.reduce((m, [d, y]) => [m[0] + d / profile.length, m[1] + y / profile.length], [0, 0]); const C = at((s0 + s1) / 2, mid);
const face = (pts, uv) => {
for (let i = 1; i < pts.length - 1; i++) {
let tri = [0, i, i + 1];
const [a, b, c] = tri.map((k) => pts[k]); const e = b.map((v, k) => v - a[k]); const f = c.map((v, k) => v - a[k]);
let N = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const l = Math.hypot(...N); if (l < 1e-12) continue;
if (N.reduce((m, v, k) => m + v * (a[k] - C[k]), 0) < 0) { tri = [0, i + 1, i]; N = N.map((v) => -v); }   // Normale nach außen
for (const k of tri) { n.pos.push(...pts[k]); n.nor.push(...N.map((v) => v / l)); n.uv.push(uv[k][0] / 100 / UV, uv[k][1] / 100 / UV); }
}
};
let run = shift;
profile.forEach((a, i) => {
const b = profile[(i + 1) % profile.length]; const len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 0.01) return;
face([at(s0, a), at(s1, a), at(s1, b), at(s0, b)], [[s0, run], [s1, run], [s1, run + len], [s0, run + len]]);
run += len;
});
for (const s of [s0, s1]) face(profile.map((c) => at(s, c)), profile.map(([d, y]) => [d + shift, y]));
};
derived.purlins.forEach((q, i) => {
for (const [s0, s1] of q.segs) {
const { lower, upper } = purlinProfile(R, q, (s0 + s1) / 2);
beam(cfg.wood, q, lower, s0, s1, 37 * i);
if (upper) {
beam(cfg.wood, q, upper, s0, s1, 37 * i + 53);
const w = cfg.width / 2 - 1; beam('dunkel', q, [[-w, q.z - JOINT], [w, q.z - JOINT], [w, q.z + JOINT], [-w, q.z + JOINT]], s0 + 0.5, s1 - 0.5, 0);
}
}
});
const g = new THREE.Group(); g.name = 'Pfetten'; g.userData.pfette = true;
for (const [key, n] of nets) {
const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(n.pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(n.nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(n.uv, 2));
const mesh = new THREE.Mesh(geo, material(key)); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh);
}
return g;
}
export const freePurlins = (g) => g.traverse((o) => o.geometry?.dispose());   // Materialien gehören den Werkstoffen
