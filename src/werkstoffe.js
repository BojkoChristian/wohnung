import * as THREE from 'three';
import { GRAU, werkstoff } from './werkstoff-data.js';
import { flaecheVon, loese, faktor, teilWerk } from './palette.js';

export const UV = 0.00025;          // Texturkoordinaten stehen in Viertelmillimetern im GLB (tools/blender/werk.py)
function patch(shader) {
const f = shader.fragmentShader;
shader.fragmentShader = f.replace('#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps.replace(/iblIrradiance \+= [^;]+;/g, ''))
.replace('#include <aomap_fragment>', '#include <aomap_fragment>\n#ifdef USE_AOMAP\n\treflectedLight.directDiffuse *= mix( 1.0, ambientOcclusion, 0.75 );\n\treflectedLight.directSpecular *= ambientOcclusion;\n#endif');
}

function patchFein(shader) {
patch(shader);
shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 feinSchritt;\nattribute vec4 feinFlaeche;\nvarying vec4 vFeinSchritt;\nvarying vec4 vFeinFlaeche;')
.replace('#include <project_vertex>', '#include <project_vertex>\nvFeinSchritt = vec4( ( modelViewMatrix * vec4( feinSchritt.xyz, 0.0 ) ).xyz, feinSchritt.w );\nvFeinFlaeche = vec4( normalMatrix * feinFlaeche.xyz, feinFlaeche.w );');
shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vFeinSchritt;\nvarying vec4 vFeinFlaeche;')
.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
float fein = 0.0;
if ( ! isOrthographic && dot( vFeinSchritt.xyz, vFeinSchritt.xyz ) > 0.0 ) {
vec2 feinOrt = vViewPosition.xy / vViewPosition.z;
vec3 feinNaechster = vViewPosition - vFeinSchritt.xyz;
float feinPunkte = length( feinNaechster.xy / feinNaechster.z - feinOrt ) / max( length( dFdx( feinOrt ) ), 1e-7 );
fein = vFeinSchritt.w * ( 1.0 - smoothstep( FEIN_AB, FEIN_BIS, feinPunkte ) );
normal = normalize( mix( normal, vFeinFlaeche.xyz * ( dot( vFeinFlaeche.xyz, vViewPosition ) < 0.0 ? - 1.0 : 1.0 ), fein ) );
}`.replace('FEIN_AB', FEIN[0].toFixed(1)).replace('FEIN_BIS', FEIN[1].toFixed(1)))
.replace('#include <aomap_fragment>', THREE.ShaderChunk.aomap_fragment.replace('* aoMapIntensity + 1.0;', '* aoMapIntensity + 1.0;\n\tambientOcclusion = mix( ambientOcclusion, vFeinFlaeche.w, fein );\n\treflectedLight.directDiffuse *= 1.0 - 0.75 * fein * ( 1.0 - vFeinFlaeche.w );'));
}
const FEIN = [3.5, 10];   // Bildpunkte je Wiederholung: darunter ganz ruhig, darüber unverändert

function patchWand(shader) { shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', '#include <aomap_fragment>\n#ifdef USE_AOMAP\n\treflectedLight.directDiffuse *= mix( 1.0, ambientOcclusion, 0.75 );\n#endif'); }

export function werkUV(geo, matrix) {
const out = geo.index ? geo.toNonIndexed() : geo.clone();
const pos = out.attributes.position; const alt = geo.attributes.uv ? out.attributes.uv : null;
const P = Array.from({ length: pos.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(matrix));
const uv = new Float32Array(pos.count * 2);
let su = 0; let sv = 0;
if (alt) {   // Meter je UV-Einheit: Mitte über alle Dreiecke
const us = []; const vs = [];
for (let i = 0; i + 2 < pos.count; i += 3) {
const du1 = alt.getX(i + 1) - alt.getX(i); const dv1 = alt.getY(i + 1) - alt.getY(i); const du2 = alt.getX(i + 2) - alt.getX(i); const dv2 = alt.getY(i + 2) - alt.getY(i);
const det = du1 * dv2 - du2 * dv1; if (Math.abs(det) < 1e-9) continue;
const e1 = P[i + 1].clone().sub(P[i]); const e2 = P[i + 2].clone().sub(P[i]);
us.push(e1.clone().multiplyScalar(dv2).addScaledVector(e2, -dv1).length() / Math.abs(det)); vs.push(e2.clone().multiplyScalar(du1).addScaledVector(e1, -du2).length() / Math.abs(det));
}
const mitte = (a) => a.sort((x, y) => x - y)[a.length >> 1] || 0;
su = mitte(us); sv = mitte(vs);
}
const n = new THREE.Vector3(); const b = new THREE.Vector3();
for (let i = 0; i < pos.count; i += 3) {
n.subVectors(P[i + 1], P[i]).cross(b.subVectors(P[i + 2], P[i]));
const ax = Math.abs(n.x); const ay = Math.abs(n.y); const az = Math.abs(n.z);
for (let k = i; k < i + 3 && k < pos.count; k++) {
let u; let v;
if (su && sv) { u = alt.getX(k) * su; v = alt.getY(k) * sv; } else if (ay >= ax && ay >= az) { u = P[k].x; v = P[k].z; } else { u = P[k].y; v = ax > az ? P[k].z : P[k].x; }
uv[k * 2] = u / UV; uv[k * 2 + 1] = v / UV;
}
}
out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
return out;
}

export class Werkstoffe {
constructor(renderer, onLoaded, pfad = '') { this.renderer = renderer; this.onLoaded = onLoaded; this.pfad = pfad; this.bilder = new Map(); this.cache = new Map(); this.offen = new Set(); this.staerke = 1; this.umgebung = null; this.ao = new WeakMap(); this.uvs = new WeakMap(); this.getoent = new Set(); }   // ao: Geometrie -> Verdeckung (userData überlebt das Kopieren eines Modells nicht)
bild(name, kachel, farbe, dann) {
if (!this.bilder.has(name)) {
const laden = new Promise((fertig) => { new THREE.TextureLoader().load(`${this.pfad}assets/werkstoffe/${name}.webp`, fertig, undefined, () => fertig(null)); }).then((t) => {
if (t) { t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; const [kb, kh] = [kachel].flat(); t.repeat.set(UV / kb, UV / (kh || kb)); if (farbe) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; }
return t;
});
this.bilder.set(name, laden);
}
const warten = this.bilder.get(name).then((t) => { if (t) { dann(t); this.onLoaded?.(); } }); this.offen.add(warten); void warten.finally(() => this.offen.delete(warten));
}
async fertig() { while (this.offen.size) await Promise.all(this.offen); }
spiegelung() { this.umgebung ||= spiegelbild(this.renderer); return this.umgebung; }
material(key, ao = null, f = null) {
const id = `${key}|${ao?.uuid || ''}|${f ? f.map((v) => v.toFixed(3)) : ''}`; if (this.cache.has(id)) return this.cache.get(id);
const w = werkstoff(key); if (!w) return null;
if (f) this.aufraeumen();
const m = new THREE.MeshStandardMaterial({ name: key, color: w.ton, roughness: w.rau, metalness: w.metall || 0, envMap: this.spiegelung(), side: w.doppelt ? THREE.DoubleSide : THREE.FrontSide });
const toenung = () => { if (f) m.color.multiply(new THREE.Color(...f)); };   // Palette: umtönen, die Maserung bleibt
const kachel = w.ganz ? 1 : w.kachel;   // ganz: netz.js legt die Koordinaten schon auf die Fläche (1 = ganzes Bild)
if (w.bild) this.bild(w.bild, kachel, true, (t) => { m.map = t; if (w.ganz) { t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; } if (w.gefaerbt) m.color.set(w.ton).multiplyScalar((w.kurz === 'Weiß' ? 0.9 : 1) / GRAU); else m.color.setRGB(...(w.faerbung || [1, 1, 1])); toenung(); m.needsUpdate = true; });
toenung(); m.userData.werkstoff = key; if (f) this.getoent.add(id);
if (w.relief) this.bild(`${w.bild}_n`, kachel, false, (t) => { m.normalMap = t; m.normalScale.setScalar(w.relief); m.needsUpdate = true; });
if (w.deckkraft) { m.transparent = true; m.opacity = w.deckkraft; m.depthWrite = false; }
if (w.leuchtet) { m.emissive.set(w.ton); m.emissiveIntensity = w.leuchtet; }
if (ao) m.aoMap = ao;
this.merken(m, w.spiegel ?? 1, ao?.userData.fein); this.cache.set(id, m); return m;
}
merken(m, spiegel, fein = false) {
m.userData.spiegel = spiegel; m.envMap = this.spiegelung(); m.envMapIntensity = spiegel * this.staerke; m.userData.patch = m.onBeforeCompile = fein ? patchFein : patch; m.customProgramCacheKey = () => `werkstoff${fein ? 'Fein' : ''}${m.userData.lamps ? '+lampen' : ''}`;
(this.alle ||= new Set()).add(m);
}
wieWand(wand, ao) {
const id = `wand|${wand.uuid}|${ao.uuid}`; if (this.cache.has(id)) return this.cache.get(id);
this.aufraeumen();
const m = new THREE.MeshStandardMaterial({ name: 'wand', map: wand.map, color: wand.color, roughness: wand.roughness, metalness: wand.metalness, aoMap: ao });
m.userData.patch = patchWand; m.userData.meter = !!wand.map; m.onBeforeCompile = patchWand; m.customProgramCacheKey = () => `wand${m.userData.lamps ? '+lampen' : ''}`;
this.cache.set(id, m); this.getoent.add(id); return m;
}
ankleiden(root, alle = true) {
root.traverse((o) => {
if (!o.isMesh) return; const alt = o.material; const key = teilWerk(alt.name); if (!alle && !alt.name.includes(':')) return;   // eigene Modelle: nur „teil:werkstoff“
if (alt.name.includes(':') && werkstoff(key) && !o.geometry.attributes.uv) o.geometry = werkUV(o.geometry, o.matrixWorld);
const neu = this.material(key, alt.aoMap);
if (neu) { o.userData.werk = alt.name; this.ao.set(o.geometry, alt.aoMap); o.material = neu; } else if (!alt.userData.patch) { for (const t of [alt.map, alt.normalMap]) if (t) t.anisotropy = 8; this.merken(alt, 0.8); }
});
}
umfaerben(root, wahl) { root.traverse((o) => { const neu = o.isMesh && wahl[o.userData.werk]; if (neu) o.material = this.material(neu, this.ao.get(o.geometry)) || o.material; }); }

teil(p, it, f) { const q = loese(p, f, it); return q ? this.fuer(q, f, null) : this.material(f.werk, null, f.ton === werkstoff(f.werk).ton ? null : faktor(f.ton, werkstoff(f.werk).ton)); }
fuer(q, f, basis, ao = null) {
if (q.tausch || !basis) return this.material(q.werk, ao, q.ton ? faktor(q.ton, werkstoff(q.werk).ton) : null);
const k = q.faktor || faktor(q.ton, f.ton);
if (basis.userData.werkstoff) return this.material(basis.userData.werkstoff, ao || basis.aoMap, k);
const id = `t|${basis.uuid}|${k.map((v) => v.toFixed(3))}`;
if (!this.cache.has(id)) {
this.aufraeumen();
const m = new THREE.MeshStandardMaterial({ name: basis.name, map: basis.map, normalMap: basis.normalMap, aoMap: basis.aoMap, roughness: basis.roughness, metalness: basis.metalness, side: basis.side, transparent: basis.transparent, opacity: basis.opacity, depthWrite: basis.depthWrite, polygonOffset: basis.polygonOffset, polygonOffsetFactor: basis.polygonOffsetFactor, polygonOffsetUnits: basis.polygonOffsetUnits });
m.color.copy(basis.color).multiply(new THREE.Color(...k));
this.cache.set(id, m); this.getoent.add(id);
}
return this.cache.get(id);
}
aufraeumen() {
if (this.getoent.size < 400) return;
for (const id of this.getoent) { const m = this.cache.get(id); m?.dispose(); this.alle?.delete(m); this.cache.delete(id); }
this.getoent.clear();
}
faerbe(p, it, root, model) {
if (!p?.palette && !it.werk) return;
root.updateMatrixWorld(true);
root.traverse((o) => {
if (!o.isMesh) return; const name = o.userData.werk || o.material.name; const f = flaecheVon(model, name);
if (!f) { const neu = it.werk?.[name]; if (neu && o.userData.werk) o.material = this.material(neu, this.ao.get(o.geometry)) || o.material; return; }   // feste Teile: eigene Wahl wie bisher
const q = loese(p, f, it); if (!q) return;
const ao = this.ao.get(o.geometry) || null;
if (q.tausch && !o.userData.werk && werkstoff(q.werk).bild) o.geometry = this.uvFuer(o.geometry, o.matrixWorld);
o.material = this.fuer(q, f, o.material, ao) || o.material;
});
}
uvFuer(geo, matrix) {
if (!this.uvs.has(geo)) this.uvs.set(geo, werkUV(geo, matrix));
return this.uvs.get(geo);
}
setStaerke(s) { this.staerke = s; for (const m of this.alle || []) m.envMapIntensity = m.userData.spiegel * s; }
}

function spiegelbild(renderer) {
const s = new THREE.Scene(); const flaeche = (farbe, hell, w, h, d, x, y, z, side = THREE.FrontSide) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(farbe).multiplyScalar(hell), side })); m.position.set(x, y, z); s.add(m); return m; };
const raum = flaeche('#e9e4da', 0.8, 8, 3.4, 8, 0, 0.5, 0, THREE.BackSide);
raum.material = ['#ddd8ce', '#ddd8ce', '#f6f4ef', '#c9b79f', '#d3cec4', '#e2ddd3'].map((c, i) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i === 2 ? 0.95 : i === 3 ? 0.62 : 0.7), side: THREE.BackSide }));
flaeche('#f3f8ff', 5, 0.1, 1.7, 1.5, -3.9, 0.9, -1.6); flaeche('#f3f8ff', 5, 0.1, 1.7, 1.5, -3.9, 0.9, 0.9); flaeche('#fff6e8', 3.5, 2.2, 1.6, 0.1, 1.4, 0.9, 3.9); flaeche('#fff2dc', 3, 1.2, 0.05, 1.2, 0.6, 2.1, -0.6);
flaeche('#7a6a58', 0.5, 2.4, 0.9, 0.6, 1.5, -0.7, -3.6); flaeche('#9aa38f', 0.5, 0.6, 1, 2, 3.5, -0.6, 0.6);
const p = new THREE.PMREMGenerator(renderer); const t = p.fromScene(s, 0.012, 0.1, 20).texture; p.dispose(); s.traverse((o) => { o.geometry?.dispose(); }); return t;
}
