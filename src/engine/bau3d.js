import * as THREE from 'three';
import { herstellen } from './herstellen.js';
import { bauVon } from './moebel.js';
import { flaeche, loese } from '../palette.js';
import { UV } from '../werkstoffe.js';

const M = 0.01;
const cache = new Map();   // Aufbau-Schlüssel + offen -> { netze: [{ rolle, werk, geo }], modelle, ... }
const verlaeufe = {};
export function verlaufsBild(fein = false) {
let verlauf = verlaeufe[fein];
if (!verlauf) {
const d = new Uint8Array(64 * 4); for (let i = 0; i < 64; i++) d.set([i * 4, i * 4, i * 4, 255], i * 4);
d.set([255, 255, 255, 255], 63 * 4);
verlauf = verlaeufe[fein] = new THREE.DataTexture(d, 64, 1); verlauf.userData.fein = fein; verlauf.magFilter = verlauf.minFilter = THREE.LinearFilter; verlauf.channel = 1; verlauf.needsUpdate = true;
}
return verlauf;
}

function geometrien(erg, offen) {
const key = `${erg.schluessel}|${offen}`;
let out = cache.get(key);
if (out) return out;
const h = herstellen(erg, { offen }); const { b, t } = erg.masse;
out = {
modelle: h.modelle, dreiecke: h.dreiecke,
netze: h.netze.map((n) => {
const geo = new THREE.BufferGeometry(); const anz = n.ao.length;
const pos = new Float32Array(anz * 3); const uv = new Float32Array(anz * 2); const uv1 = new Float32Array(anz * 2);
for (let i = 0; i < anz; i++) {
pos[i * 3] = (n.pos[i * 3] - b / 2) * M; pos[i * 3 + 1] = n.pos[i * 3 + 1] * M; pos[i * 3 + 2] = (n.pos[i * 3 + 2] - t / 2) * M;
uv[i * 2] = (n.uv[i * 2] * M) / UV; uv[i * 2 + 1] = (n.uv[i * 2 + 1] * M) / UV;
uv1[i * 2] = (n.ao[i] * 63 + 0.5) / 64; uv1[i * 2 + 1] = 0.5;
}
geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(n.nor, 3));
geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2)); geo.setIndex(n.idx);
if (n.fein) { geo.setAttribute('feinSchritt', new THREE.Float32BufferAttribute(n.fein.schritt.map((v, i) => (i % 4 < 3 ? v * M : v)), 4)); geo.setAttribute('feinFlaeche', new THREE.Float32BufferAttribute(n.fein.flaeche, 4)); }
return { rolle: n.rolle, werk: n.werk, geo };
}),
};
if (cache.size >= 60) { const alt = cache.keys().next().value; for (const n of cache.get(alt).netze) n.geo.dispose(); cache.delete(alt); }
cache.set(key, out);
return out;
}

const meter = new WeakMap();
function inMetern(geo) {
if (!meter.has(geo)) { const g = geo.clone(); const uv = g.attributes.uv; for (let i = 0; i < uv.array.length; i++) uv.array[i] *= UV; meter.set(geo, g); geo.addEventListener('dispose', () => g.dispose()); }
return meter.get(geo);
}

const feste = new Map();
function material(werk, p, it, q0) {
const { rolle } = q0; const w = q0.werk === 'led' && it.light && it.on === false ? 'papier-weiss' : q0.werk;   // Licht am Möbel ausgeschaltet
if (w.startsWith('#')) {   // feste Farbe (umgewandelte alte Beschreibungen)
const eigen = it.werk?.[rolle]; const f = eigen?.startsWith('#') ? eigen : w;
if (!feste.has(f)) feste.set(f, new THREE.MeshStandardMaterial({ color: f, roughness: 0.7, aoMap: verlaufsBild() }));
return feste.get(f);
}
const f = flaeche(rolle, w); const q = loese(p, f, it); const ao = verlaufsBild(!!q0.geo.attributes.feinSchritt);
return q ? werk.fuer(q, f, null, ao) : werk.material(w, ao);
}

export function baueMoebel(it, { p = null, werk, modelle = null, eigen = null } = {}) {   // eigen: fertiges Material je Rolle
const erg = bauVon(it); if (!erg) return null;
const teile = geometrien(erg, !!it.open);
const g = new THREE.Group(); g.userData.dreiecke = teile.dreiecke;
for (const n of teile.netze) {
const mat = eigen?.[n.rolle] || material(werk, p, it, n); const mesh = new THREE.Mesh(mat.userData.meter ? inMetern(n.geo) : n.geo, mat);
mesh.castShadow = !it.light && !mat.transparent; mesh.receiveShadow = true; g.add(mesh);   // leuchtende Möbel verdecken ihr eigenes Licht nicht
}
const { b, t } = erg.masse;
for (const m of teile.modelle) {   // Teil aus Blender: in den Kasten gestreckt
const src = modelle?.get(m.p.modell); if (!src) continue;
const [x0, y0, z0, x1, y1, z1] = m.box; const inst = src.obj.clone(true);
inst.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
if (p) werk.faerbe(p, it, inst, m.p.modell);
inst.scale.set(((x1 - x0) * M) / src.size.x, ((y1 - y0) * M) / src.size.y, ((z1 - z0) * M) / src.size.z);
const wrap = new THREE.Group(); wrap.add(inst); wrap.position.set(((x0 + x1) / 2 - b / 2) * M, y0 * M, ((z0 + z1) / 2 - t / 2) * M);
g.add(wrap);
}
return g;
}
