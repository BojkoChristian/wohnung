import * as THREE from 'three';
import { sampleCanvas, buildTileTexture, blobToCanvas, LAYOUTS } from './tiles.js';
import { BUILTIN } from './material-data.js';
import { mosaikProbe } from './mosaik.js';

export { BUILTIN };

export class MaterialLib {
constructor() { this.cache = new Map(); this.images = new Map(); this.sources = new Map(); this.loading = new Set(); this.onLoaded = null; }
async load(def) {
if (this.loading.has(def.id)) return;
this.loading.add(def.id);
try { const r = await fetch(def.image); if (r.ok) { this.setImage(def.id, await blobToCanvas(await r.blob())); this.onLoaded?.(); } } catch { /* ohne Bild bleibt die Farbe */ }
}
all(p) { return [...BUILTIN, ...(p?.materials || [])]; }
def(p, id) { return this.all(p).find((m) => m.id === id) || BUILTIN[0]; }
setImage(id, canvas) { this.images.set(id, canvas); this.drop(id); }
drop(id) { for (const k of [...this.cache.keys()]) if (k.startsWith(`${id}|`)) { this.cache.get(k).map?.dispose?.(); this.cache.delete(k); } }
source(def) {
if (this.images.has(def.id)) return this.images.get(def.id);
if (def.mosaik) { if (!this.sources.has(def.id)) this.sources.set(def.id, mosaikProbe(def)); return this.sources.get(def.id); }
const kind = def.sample || 'concrete';
const key = `${kind}|${def.w}|${def.h}`;
if (!this.sources.has(key)) this.sources.set(key, sampleCanvas(kind, def.w, def.h));
return this.sources.get(key);
}
three(p, key) {
const [id, lay, turn] = String(key).split('@');
let def = this.def(p, id);
if (def.type === 'tile' && ((lay && LAYOUTS[lay] && lay !== def.layout) || Number(turn))) def = { ...def, layout: lay && LAYOUTS[lay] ? lay : def.layout, turn: Number(turn) ? 1 : 0 };
const sig = [def.id, def.type, def.color, def.w, def.h, def.grout, def.groutColor, def.layout, def.turn, !!def.rotateImage, !!def.drehWechsel, !!def.spiegelWechsel, this.images.has(def.id), def.type === 'wood' && Number(turn) ? 1 : 0].join('|');
const hit = this.cache.get(sig);
if (hit) return hit;
let mat;
if (def.type === 'tile') {
const { texture } = buildTileTexture(def, this.source(def), 8);
mat = new THREE.MeshStandardMaterial({ map: texture, roughness: def.rough ?? 0.55, metalness: 0, side: THREE.DoubleSide });
} else if (def.type === 'wood' && this.images.has(def.id)) {
const map = new THREE.CanvasTexture(this.images.get(def.id));
map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
map.repeat.set(100 / def.size, 100 / def.size); map.rotation = (((def.angle || 0) + (Number(turn) ? 90 : 0)) * Math.PI) / 180;
mat = new THREE.MeshStandardMaterial({ map, roughness: 0.6, metalness: 0, side: THREE.DoubleSide });
} else {
if (def.image) void this.load(def);
mat = new THREE.MeshStandardMaterial({ color: def.color || '#cccccc', roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
}
this.cache.set(sig, mat);
return mat;
}
}
