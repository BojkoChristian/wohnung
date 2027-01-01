import * as THREE from 'three';
import { pointInPoly } from './geom2d.js';
import { wallFace, roomFaces, faceRoom, selectedFace, sideAt, sameFace, previewSide } from './surfaces.js';

const M = 0.01;
const BLUE = '#2f6fed'; const ORANGE = '#f59e0b';

export class Paint3D {
constructor(picker) {
this.pk = picker; this.view = picker.view;
this.ghost = new THREE.Group(); this.view.scene.add(this.ghost);
this.targets = null;   // unsichtbare Flächen zum Treffen, erst bei Bedarf gebaut
this.press = null; this.over = null; this.ray = new THREE.Raycaster();
this.hidden = new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide });
window.addEventListener('keydown', (e) => this.shift(e)); window.addEventListener('keyup', (e) => this.shift(e));
}
get ed() { return this.pk.editor; }
active() { return !!this.ed?.paint && !this.view.walk && this.ed.tool === 'paint'; }

seenSide(wid) { const c = this.view.camera.position; return sideAt(this.ed.p, wid, { x: c.x / M, y: c.z / M }); }
faceAt(e) {
const { p, d } = this.ed;
if (!this.targets) this.targets = this.view.faces.map((f) => { const m = new THREE.Mesh(quads([corners(f)]), this.hidden); m.userData.wallId = f.wallId; return m; });
const doors = this.pk.pickGroup.children.filter((m) => m.userData.sel.type === 'opening' && p.openings[m.userData.sel.id]?.kind !== 'open');
const r = this.view.renderer.domElement.getBoundingClientRect();
this.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.view.camera);
const hit = this.ray.intersectObjects([...this.targets, ...doors], false)[0]; if (!hit) return null;
const wallId = hit.object.userData.wallId || p.openings[hit.object.userData.sel.id].wallId; if (!p.walls[wallId]) return null;
const f = { wallId, side: this.seenSide(wallId) };
return this.covered(d.rooms[faceRoom(p, d, f)], hit.point) ? null : f;
}
covered(d, P) {
if (!d || !(this.view.opts.ceiling || this.view.opts.roof)) return false;
const c = this.view.camera.position;
for (let i = 1; i <= 60; i++) {
const q = P.clone().lerp(c, i / 60); const at = { x: q.x / M, y: q.z / M };
if (!pointInPoly(at, d.center)) return false;
if (q.y / M > d.ceilingAt.fn(at.x, at.y)) return true;
}
return false;
}

down(e) {
if (!this.active()) return false;
if (!e.isPrimary) { if (this.press) this.press.moved = true; } else if (e.button === 0) this.press = { x: e.clientX, y: e.clientY, moved: false };
return true;   // die Kamera bekommt das Ereignis trotzdem
}
move(e) {
if (!this.active()) { this.over = null; return false; }
if (this.pk.hover) this.pk.hoverOn(null);
if (this.press && Math.hypot(e.clientX - this.press.x, e.clientY - this.press.y) >= 4) this.press.moved = true;
const canvas = this.view.renderer.domElement;
if (e.target !== canvas) { if (this.over) { this.over = null; this.ed.paint.show(null); } return true; }
canvas.style.cursor = 'crosshair'; this.over = { clientX: e.clientX, clientY: e.clientY };
this.ed.paint.show(this.press?.moved || e.buttons & 6 ? null : this.meant(e, e.shiftKey));
return true;
}
up(e) {
if (!this.active()) { this.press = null; return false; }
const st = this.press; this.press = null;
if (!st || st.moved || e.type === 'pointercancel') return true;
const faces = this.meant(e, e.shiftKey);
if (faces) { this.ed.paint.put(faces); this.ed.paint.show(faces); }
return true;
}
shift(e) { if (e.key === 'Shift' && this.over && this.active() && !this.press) this.ed.paint.show(this.meant(this.over, e.type === 'keydown')); }
meant(e, shift) {
const f = this.faceAt(e); if (!f) return null;
const { p, d } = this.ed; const rid = this.ed.paint.whole(shift) && faceRoom(p, d, f);
return rid ? roomFaces(p, d, rid) : wallFace(p, d, f);
}

refresh(group) {
if (!this.ed) return;
if (this.built !== this.view.faces) { this.targets?.forEach((m) => m.geometry.dispose()); this.targets = null; this.built = this.view.faces; this.show(this.ed.paintGhost); }
const s = this.ed.sel; const { p, d } = this.ed;
if (s?.type === 'wall' && this.ed.tool === 'select' && p.walls[s.id] && !p.walls[s.id].hidden) group.add(this.frame(wallFace(p, d, selectedFace(p, d, s)), ORANGE));
}
pieces(faces) { return (this.view.faces || []).filter((f) => faces.some((q) => sameFace(q, f))); }
show(faces) {
for (const m of [...this.ghost.children]) { m.geometry.dispose(); this.ghost.remove(m); }   // Materialien gehören der Sammlung
if (faces?.length && this.active()) {
const { p, d } = this.ed; const spec = this.ed.paint.spec(); const all = faces.filter((f) => p.walls[f.wallId]);
const sides = all.map((f) => [f, previewSide(p, d, f, spec)]);
for (const m of this.view.facePreview(this.pieces(all), (f) => sides.find(([q]) => sameFace(q, f))[1])) this.ghost.add(m);
this.ghost.add(this.frame(all, BLUE));
}
this.view.dirty();
}
frame(faces, color) {   // bewusst nur ein Rand: Eine Einfärbung würde die Wandfarbe verfälschen
const strips = []; const ends = []; const band = Math.min(0.12, Math.max(0.03, this.view.camera.position.distanceTo(this.view.controls.target) * 0.006));   // aus der Ferne breiter
const along = (a, b) => a.clone().lerp(b, Math.min(1, band / (a.distanceTo(b) || 1)));
for (const face of faces) {
const ps = this.pieces([face]); if (!ps.length) continue;
const t0 = Math.min(...ps.map((f) => f.quad[0].t)); const t1 = Math.max(...ps.map((f) => f.quad[1].t));
for (const f of ps) {
const [a, b, c, e] = corners(f, 0.6); const top = Math.max(...ps.filter((q) => q.quad[0].t === f.quad[0].t).map((q) => q.quad[3].y));
if (f.quad[0].y <= f.base + 0.1) strips.push([a, b, along(b, c), along(a, e)]);
if (f.quad[3].y >= top - 0.1) strips.push([along(e, a), along(c, b), c, e]);
if (f.quad[0].t === t0) ends.push({ face, at: a, strip: [a, along(a, b), along(e, c), e] });
if (f.quad[1].t === t1) ends.push({ face, at: b, strip: [along(b, a), b, c, along(c, e)] });
}
}
const open = ends.filter((q) => !ends.some((o) => o.face !== q.face && Math.hypot(q.at.x - o.at.x, q.at.z - o.at.z) < 0.03));
const m = new THREE.Mesh(quads([...strips, ...open.map((q) => q.strip)]), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, side: THREE.DoubleSide, toneMapped: false }));
m.renderOrder = 8; return m;
}
}

const corners = (f, out = 0) => f.quad.map((q) => { const v = f.P(q.t, q.y); return new THREE.Vector3(v.x + f.nrm.x * out * M, v.y, v.z + f.nrm.y * out * M); });
function quads(list) {
const g = new THREE.BufferGeometry();
g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap(([a, b, c, d]) => [a, b, c, a, c, d].flatMap((v) => [v.x, v.y, v.z])), 3));
return g;
}
