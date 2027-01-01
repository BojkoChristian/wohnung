import * as THREE from 'three';
import { regalParts, dekoIn } from './regal.js';
import { regalFlaeche } from './palette.js';

const UV = 0.00025;   // Texturkoordinaten der Werkstoffe: Viertelmillimeter
const zufall = (n) => { let t = (n * 2654435761) >>> 0; return () => { t = (t + 0x6d2b79f5) >>> 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; }; };
const BUCH = ['papier-creme', 'papier-salbei', 'papier-terracotta', 'papier-tanne', 'papier-weiss', 'papier-blau', 'papier-sand'];

export function buildRegal(it, top, werk, p = null) {
const holz = 'holz'; const netze = new Map(); const { bretter, faecher } = regalParts(it, top); const g = new THREE.Group();
const netz = (k) => { if (!netze.has(k)) netze.set(k, { pos: [], nor: [], uv: [] }); return netze.get(k); };
const wuerfel = zufall(7);
const quader = (key, x0, x1, [ua, ub], [oa, ob], z0, z1, laengs = 0) => {
const n = netz(key); const du = wuerfel() / UV; const dv = wuerfel() / UV;
const flaeche = (a, b, c, d) => {
const u = b.map((v, i) => v - a[i]); const v = d.map((q, i) => q - a[i]); const N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...N) || 1; const m = N.map((q) => q / l);
const quer = Math.abs(m[2]) > 0.5 ? 1 - laengs : 2; const L = Math.abs(m[laengs]) > 0.7 ? 1 - laengs : laengs;
for (const P of [a, b, c, a, c, d]) { n.pos.push(...P); n.nor.push(...m); n.uv.push(P[L] / 100 / UV + du, P[quer] / 100 / UV + dv); }
};
const A = [x0, ua, z1]; const B = [x1, ub, z1]; const C = [x1, ob, z1]; const D = [x0, oa, z1]; const E = [x0, ua, z0]; const F = [x1, ub, z0]; const G = [x1, ob, z0]; const H = [x0, oa, z0];
flaeche(A, B, C, D); flaeche(F, E, H, G); flaeche(D, C, G, H); flaeche(E, F, B, A); flaeche(B, F, G, C); flaeche(E, A, D, H);
};
const block = (key, x, y, z, w, h, d) => quader(key, x - w / 2, x + w / 2, [y, y], [y + h, y + h], z - d / 2, z + d / 2);
const dreh = (key, profil, x, y, z) => { const q = new THREE.LatheGeometry(profil.map(([r, h]) => new THREE.Vector2(r, h)), 28).toNonIndexed(); q.translate(x, y, z); const n = netz(key); n.pos.push(...q.attributes.position.array); n.nor.push(...q.attributes.normal.array); n.uv.push(...Array.from(q.attributes.uv.array, (v) => v * 2000)); q.dispose(); };
for (const b of bretter) quader(b.sockel ? 'dunkel' : holz, b.x0, b.x1, b.y0, b.y1, b.z0, b.z1, b.senkrecht ? 1 : 0);
if (it.regal?.deko !== false) for (const f of faecher) {
const r = zufall(f.spalte * 31 + f.reihe * 7 + 3); const b = f.x1 - f.x0; const m = (f.x0 + f.x1) / 2; const tief = Math.min(it.d - 6, 24); const y = f.y; const hoch = f.h - 3; const was = dekoIn(f);
if (was === 'buecher') { let x = f.x0 + 1.5; const ende = f.x0 + b * (0.55 + r() * 0.3); while (x < ende) { const w = 1.8 + r() * 2.4; const h = Math.min(hoch, 19 + r() * 9); block(BUCH[Math.floor(r() * BUCH.length)], x + w / 2, y, (r() - 0.5) * 2, w - 0.15, h, Math.min(tief, 16 + r() * 5)); x += w; } }
if (was === 'stapel') { let h = 0; for (let i = 0; i < 3 && h + 4 < hoch; i++) { const t = 2 + r() * 1.8; block(BUCH[Math.floor(r() * BUCH.length)], m + (r() - 0.5) * 3, y + h, (r() - 0.5) * 2, 27 - i * 2.5, t - 0.1, 19 - i); h += t; } if (hoch - h > 9) dreh('keramik-terracotta', [[0, 0], [3.2, 0], [4.6, 3], [4.2, 6], [3.2, 7.5]], m + 2, y + h, 0); }
if (was === 'vase') { const s = Math.min(1, hoch / 30); dreh(r() < 0.5 ? 'keramik-creme' : 'keramik-salbei', [[0, 0], [5, 0], [8, 5], [8.6, 11], [6, 18], [3.2, 22], [3, 25], [4, 27]].map(([a, h]) => [a * s, h * s]), m - b * 0.12, y, 0); if (hoch > 14) dreh('keramik-weiss', [[0, 0], [3, 0], [5, 3], [5, 7], [3, 10], [2.2, 12], [2.6, 13]], m + b * 0.24, y, 2); }
if (was === 'schale') dreh('keramik-tanne', [[0, 0], [4, 0], [5, 1], [11, 5], [13, 8], [12.4, 8], [10, 5], [0, 1.6]], m, y, 0);
if (was === 'korb') { const h = Math.min(22, hoch - 2); const w = b * 0.8; const t = 1.2; for (const s of [-1, 1]) { block('geflecht', m + (s * (w - t)) / 2, y, 0, t, h, tief); block('geflecht', m, y, (s * (tief - t)) / 2, w - 2 * t, h, t); } block('leinen-creme', m, y + 0.3, 0, w - 2 * t, h - 4, tief - 2 * t); }
if (was === 'pflanze') {
dreh('keramik-creme', [[0, 0], [5.4, 0], [7, 9], [7, 11], [6.2, 11], [6, 9.6], [0, 9.6]], m, y, 0); const n = netz('blatt'); const len0 = Math.min(17, hoch - 11);
for (let i = 0; i < 17; i++) {   // schmale Blätter, die nach außen überhängen
const a = i * 2.4 + r(); const l = len0 * (0.75 + r() * 0.45); const auf = 0.55 + r() * 0.8; let P = [m, y + 9.5, 0]; const q = [-Math.sin(a), 0, Math.cos(a)]; const pts = [];
for (let k = 0; k <= 5; k++) { const br = 1.5 * Math.sin(Math.PI * Math.min(0.97, 0.12 + k / 5.4)); pts.push([P.map((v, j) => v - q[j] * br), P.map((v, j) => v + q[j] * br)]); const st = auf - k * 0.34; P = [P[0] + (Math.cos(a) * Math.cos(st) * l) / 5, Math.min(y + hoch, P[1] + (Math.sin(st) * l) / 5), P[2] + (Math.sin(a) * Math.cos(st) * l * 0.8) / 5]; }
for (let k = 0; k < 5; k++) { const [A, B] = pts[k]; const [D, C] = pts[k + 1]; for (const V of [A, B, C, A, C, D]) { n.pos.push(...V); n.nor.push(0, 1, 0); n.uv.push(0, 0); } }
}
}
}
for (const [key, n] of netze) {
const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(n.pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(n.nor, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(n.uv, 2));
const mesh = new THREE.Mesh(geo, key === holz ? werk.teil(p, it, regalFlaeche) : werk.material(key)); mesh.castShadow = mesh.receiveShadow = true; g.add(mesh);
}
g.userData.regal = true; return g;
}
export const freeRegal = (g) => g.traverse((o) => o.geometry?.dispose());   // Materialien gehören den Werkstoffen
