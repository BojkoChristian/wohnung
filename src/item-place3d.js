import * as THREE from 'three';
import { floorZ } from './rooms.js';
import { itemBase } from './levels.js';
import { pointInPoly } from './geom2d.js';
import { sideOf } from './wallspan.js';
import { placing, preview, place, vorlage } from './item-place.js';
import { ITEM_PRESETS } from './model.js';
import { leuchteOf } from './leuchten.js';
import { bankPunkt } from './leibung3d.js';

const M = 0.01;

function floorPoint(pick, e) {
const { view, derived, p } = pick; const r = view.renderer.domElement.getBoundingClientRect(); const { ray } = pick.ray; const cam = view.camera.position;
pick.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), view.camera);
const onFloor = (z) => { const q = ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -z * M), new THREE.Vector3()); return q && { x: q.x / M, y: q.z / M, far: q.distanceTo(cam) }; };
let best = null;
for (const d of Object.values(derived.rooms)) { const q = onFloor(floorZ(d.room)); if (q && pointInPoly(q, d.center) && (!best || q.far < best.far)) best = q; }
const wall = pick.ray.intersectObjects(pick.pickGroup.children.filter((m) => m.userData.sel.type === 'wall'), false)
.find((h) => h.face.normal.y < 0.5 && derived.wallSides[h.object.userData.sel.id]?.[sideOf(p, h.object.userData.sel.id, { x: cam.x / M, y: cam.z / M })]);
const bank = bankPunkt(derived, ray); if (bank && (!wall || wall.distance > bank.far - 0.05)) return bank;   // ins Fenster gezeigt: auf die tiefe Fensterbank
if (wall && (!best || wall.distance < best.far)) best = { x: wall.point.x / M, y: wall.point.z / M };
return best || onFloor(0);
}

function ceilingPoint(pick, e) {
const { view, derived } = pick; const r = view.renderer.domElement.getBoundingClientRect();
pick.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), view.camera);
const { origin: o, direction: u } = pick.ray.ray; if (u.y <= 0.02) return null;
for (let t = 5; t < 2500; t += 5) {
const q = { x: o.x / M + u.x * t, y: o.z / M + u.z * t }; const d = Object.values(derived.rooms).find((k) => pointInPoly(q, k.center));
if (d && o.y / M + u.y * t >= d.ceilingAt.fn(q.x, q.y)) return o.y / M + u.y * (t - 5) <= d.ceilingAt.fn(q.x, q.y) + 5 ? q : null;
}
return null;
}

export function itemPlacer3d(pick) {
const point = (e) => (leuchteOf(ITEM_PRESETS[vorlage(pick.editor)])?.ort === 'decke' && ceilingPoint(pick, e)) || floorPoint(pick, e);
let mine = null; let last = null;   // zuletzt gezeigte Vorschau und das Ereignis dazu
const on = () => !!pick.editor && !pick.view.walk && placing(pick.editor);
const schild = document.createElement('div'); schild.className = 'tip3d'; schild.hidden = true; pick.view.renderer.domElement.parentElement?.append(schild);   // Hinweis neben der Maus (Stütze)
const hide = () => {
schild.hidden = true;
for (const o of [...pick.ghostGroup.children]) { o.geometry.dispose(); o.material.dispose(); pick.ghostGroup.remove(o); }
if (mine && pick.editor.itemGhost === mine) { pick.editor.itemGhost = null; pick.editor.dirty = true; }
mine = null; pick.view.dirty();
};
return {
on, hide,
again() { if (pick.ghostGroup.children.length && last) this.move(last); },
move(e) {
hide(); last = { clientX: e.clientX, clientY: e.clientY, altKey: e.altKey }; const P = point(e); const dom = pick.view.renderer.domElement; dom.style.cursor = P ? 'copy' : ''; if (!P) return;
const g = preview(pick.editor, P, e.altKey); const { it } = g; const color = g.ok ? '#2f6fed' : '#d92d20';
mine = pick.editor.itemGhost = g; pick.editor.dirty = true;   // im Plan nebenan dieselbe Vorschau
if (g.hinweis) { const r = dom.getBoundingClientRect(); schild.textContent = g.hinweis; schild.hidden = false; schild.classList.toggle('ein', g.hinweis.startsWith('unter')); schild.style.left = `${Math.max(4, Math.min(r.width - schild.offsetWidth - 4, e.clientX - r.left + 16))}px`; schild.style.top = `${Math.max(4, e.clientY - r.top - 34)}px`; }
const geo = new THREE.BoxGeometry(it.w * M, it.h * M, it.d * M);
const box = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthTest: false }));
const rim = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true }));
for (const m of [box, rim]) { m.position.set(it.x * M, (itemBase(pick.p, pick.derived, it) + (it.y0 || 0) + it.h / 2) * M, it.y * M); m.rotation.y = -(it.rot * Math.PI) / 180; m.renderOrder = m === box ? 9 : 10; pick.ghostGroup.add(m); }
},
click(e) { const P = point(e); hide(); if (P) place(pick.editor, P, e.altKey); },
};
}
