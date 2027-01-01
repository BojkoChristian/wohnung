import * as THREE from 'three';
import { GLAS, scheiben } from './bruestung.js';
import { werkstoff } from './werkstoff-data.js';
import { profilFlaeche } from './palette.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);
const cache = new WeakMap();   // Werkstoffe -> { glas, kante }

function glasMaterialien(werk) {
if (!cache.has(werk)) {
const w = werkstoff('glas');
const neu = (name, color, opacity, spiegel) => { const m = new THREE.MeshStandardMaterial({ name, color, roughness: w.rau, opacity, transparent: true, depthWrite: false }); werk.merken(m, spiegel); return m; };
cache.set(werk, { glas: neu('glas', w.ton, w.deckkraft, w.spiegel), kante: neu('glaskante', '#5c9c86', 0.82, 0.35) });   // Kante: wenig Spiegelung, sonst wirkt sie weiß
}
return cache.get(werk);
}

export function buildGlasbruestung(it, werk, p = null) {
const { glas, kante } = glasMaterialien(werk); const g = new THREE.Group();
const block = (name, mat, x, y, z, sx, sy, sz) => { const m = new THREE.Mesh(BOX, mat); m.name = name; m.position.set(x, y, z); m.scale.set(sx, sy, sz); g.add(m); return m; };
const h = Math.max(it.h, GLAS.profilH + 2);
const profil = block('profil', werk.teil(p, it, profilFlaeche), 0, GLAS.profilH / 2, 0, it.w, GLAS.profilH, GLAS.profilB); profil.castShadow = profil.receiveShadow = true;
const fugeB = (GLAS.profilB - GLAS.dicke) / 2 - 0.4;   // Dichtung: schmale dunkle Fuge, in der die Scheibe steckt
block('dichtung', werk.material('dunkel'), 0, GLAS.profilH + 0.15, 0, it.w - 0.2, 0.3, GLAS.profilB - 2 * fugeB);
const y0 = GLAS.profilH + 0.3;
for (const s of scheiben(it.w)) block('scheibe', [kante, kante, kante, kante, glas, glas], (s.x0 + s.x1) / 2, (y0 + h) / 2, 0, s.x1 - s.x0, h - y0, GLAS.dicke);
g.userData.bruestung = true;
return g;
}
