import * as THREE from 'three';
import { wallZ } from './rooms.js';
import { wallLen } from './model.js';
import { planOpening, clearAt, sizeText, sillText, hasSill, MIN_SIZE } from './openings.js';
import { isNiche, nischenText } from './nische.js';
import { wallFace, viewOf, measureSide, growSpan, clearPos, snapSpan } from './wallspan.js';
import { spanGaps } from './dims.js';
import { clamp, fmtCm } from './geom2d.js';

const M = 0.01;
const BLUE = '#2f6fed'; const RED = '#d92d20'; const GAP = '#e11d48'; const AMBER = '#b45309'; const GRIP = '#f59e0b';
const STICKY = 10;   // cm: erst ab hier ändert Verschieben auch die Brüstung, damit sie beim Schieben zur Seite nicht wandert

export class Openings3D {
constructor(picker) {
this.pk = picker; this.view = picker.view;
this.ghost = new THREE.Group(); this.marks = new THREE.Group();
this.view.scene.add(this.ghost, this.marks);
this.press = null; this.shown = '';
this.ray = new THREE.Raycaster();
}
get ed() { return this.pk.editor; }
active() { return !!this.ed && !this.view.walk && !!this.ed.openSpec(); }

aim(e) {
const r = this.view.renderer.domElement.getBoundingClientRect();
this.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.view.camera);
return this.ray;
}
planAt(e) {
const { ed } = this;
const hit = this.aim(e).intersectObjects(this.pk.pickGroup.children.filter((m) => ['wall', 'opening'].includes(m.userData.sel.type)), false)[0];
if (!hit) return null;
const { type, id } = hit.object.userData.sel; const w = ed.p.walls[type === 'wall' ? id : ed.p.openings[id]?.wallId]; if (!w) return null;
const spec = ed.openSpec(); const { t, y } = this.onWall(w, hit.point); const side = measureSide(ed.d, w.id, this.seen(w.id));
return { ...planOpening(ed.p, ed.d, w.id, spec, t, { alt: e.altKey, side, sill: hasSill(spec) ? y - spec.height / 2 : null }), side, at: hit.point.clone() };
}
onWall(w, P) {
const { p, d } = this.ed; const A = p.nodes[w.a]; const B = p.nodes[w.b]; const len = wallLen(p, w) || 1;
return { t: ((P.x / M - A.x) * (B.x - A.x) + (P.z / M - A.y) * (B.y - A.y)) / len, y: P.y / M - wallZ(d, w).open };
}
down(e) {
if (!this.active()) return false;
if (!e.isPrimary) { if (this.press) this.press.moved = true; } else if (e.button === 0) this.press = { x: e.clientX, y: e.clientY, moved: false };
return true;   // die Kamera bekommt das Ereignis trotzdem
}
move(e) {
if (!this.active()) return false;
if (this.pk.hover) this.pk.hoverOn(null);   // Verschiebepunkt aus dem Auswahlwerkzeug
const over = e.target === this.view.renderer.domElement;
if (this.press && Math.hypot(e.clientX - this.press.x, e.clientY - this.press.y) >= 4) this.press.moved = true;
if (over) this.view.renderer.domElement.style.cursor = 'crosshair';
this.showGhost(over && !this.press?.moved && !(e.buttons & 6) ? this.planAt(e) : null);
return true;
}
up(e) {
if (!this.active()) { this.press = null; return false; }
const st = this.press; this.press = null;
if (!st || st.moved || e.type === 'pointercancel') return true;
const at = this.planAt(e);
if (at) { this.clear(); this.ed.putOpening(at); }
return true;
}

clear() { this.showGhost(null); }
showGhost(at) {
const key = at ? JSON.stringify([at.wallId, at.side, at.pos, at.spec, at.note, this.side(at.wallId), at.ok || [at.at.x, at.at.y, at.at.z].map((v) => v.toFixed(2))]) : '';
if (key === this.shown) return;
if (this.ed) { this.ed.openGhost = at; this.ed.dirty = true; }   // im Plan nebenan dieselbe Vorschau
this.shown = key; this.empty(this.ghost);
if (at?.ok) this.drawMarks(this.ghost, { ...at.spec, wallId: at.wallId, pos: at.pos }, { box: true, note: at.note, side: at.side });
else if (at) this.ghost.add(this.label(at.note, RED, at.at.x, at.at.y, at.at.z, 1.6));
this.view.dirty();
}
empty(g) { for (const m of [...g.children]) { if (!m.isSprite) m.geometry?.dispose(); m.material?.map?.dispose(); m.material?.dispose(); g.remove(m); } }
side(wid) {
const { p } = this.ed; const w = p.walls[wid]; const A = p.nodes[w.a]; const B = p.nodes[w.b]; const c = this.view.camera.position;
return (c.x / M - A.x) * -(B.y - A.y) + (c.z / M - A.y) * (B.x - A.x) >= 0 ? 1 : -1;
}
seen(wid) { return viewOf(this.ed.d, wid, this.side(wid) > 0 ? 'L' : 'R'); }
look(sel) { const { ed } = this; const o = sel.type === 'opening' && ed.p.openings[sel.id]; if (o && !(ed.sel?.type === 'opening' && ed.sel.id === sel.id)) ed.seenFrom = this.seen(o.wallId); }
frame(wid) {
const { p, d } = this.ed; const w = p.walls[wid]; const A = p.nodes[w.a]; const B = p.nodes[w.b]; const len = wallLen(p, w) || 1;
const ux = (B.x - A.x) / len; const uy = (B.y - A.y) / len; const oz = wallZ(d, w).open; const s = this.side(wid);
return { w, ang: -Math.atan2(uy, ux), P: (t, y, off = 0) => new THREE.Vector3((A.x + ux * t - uy * off * s) * M, (oz + y) * M, (A.y + uy * t + ux * off * s) * M) };
}
label(text, color, x, y, z, lift = 0) {
const c = document.createElement('canvas'); const ctx = c.getContext('2d'); const font = '600 26px system-ui, sans-serif';
ctx.font = font; c.width = Math.ceil(ctx.measureText(text).width) + 28; c.height = 40;
ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(0, 0, c.width, c.height, 20); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(text, c.width / 2, 21);
const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.minFilter = THREE.LinearFilter; map.generateMipmaps = false;
const m = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, sizeAttenuation: false, toneMapped: false, transparent: true }));
const k = (2 * Math.tan((this.view.camera.fov * Math.PI) / 360)) / Math.max(200, this.view.container.clientHeight) / 2;   // zwei Bildpunkte im Schild je Bildschirmpunkt
m.scale.set(c.width * k, c.height * k, 1); m.center.set(0.5, 0.5 - lift); m.position.set(x, y, z); m.renderOrder = 14; m.userData.text = text;
return m;
}
drawMarks(g, o, { box = false, note = '', side = this.ed.sideFor(o.wallId) } = {}) {
const f = this.frame(o.wallId); const th = f.w.thick / 2 + 1.5; const { p, d } = this.ed;
const h = o.height || Math.max(MIN_SIZE, clearAt(p, d, f.w, o.pos, o.pos + o.width).hi + 3); const sill = hasSill(o) ? o.sill : 0; const mid = o.pos + o.width / 2;
const add = (m, order) => { m.renderOrder = order; g.add(m); return m; };
if (box) {
const geo = new THREE.BoxGeometry(o.width * M, h * M, (f.w.thick + 2) * M);
const m = add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: BLUE, transparent: true, opacity: 0.35, depthTest: false })), 9);
m.position.copy(f.P(mid, sill + h / 2)); m.rotation.y = f.ang;
const e = add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: BLUE, depthTest: false, transparent: true })), 10);
e.position.copy(m.position); e.rotation.copy(m.rotation);
}
const line = (a, b, color) => add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true, toneMapped: false })), 12);
const y = Math.max(12, sill);   // Abstände an der Unterkante, damit die Griffe frei bleiben
const back = side !== this.seen(o.wallId).side ? -1 : 1;   // auf der Fläche, an der gemessen wird
for (const q of spanGaps(p, o, side)) {
if (q.len < 0.5) continue;
const [a, b] = q.side === 0 ? [q.bound, o.pos] : [o.pos + o.width, q.bound];
line(f.P(a, y, th * back), f.P(b, y, th * back), GAP); for (const t of [a, b]) line(f.P(t, y - 6, th * back), f.P(t, y + 6, th * back), GAP);
const c = f.P((a + b) / 2, y, th * back); g.add(this.label(fmtCm(q.len), GAP, c.x, c.y, c.z));
}
if (sill >= 1) line(f.P(mid, 0, th), f.P(mid, sill, th), BLUE);
const c = f.P(mid, sill + h, th); g.add(this.label(isNiche(o) ? nischenText(f.w, o) : o.kind === 'window' ? `${sizeText(o)} · ${sillText(o)}` : sizeText(o), BLUE, c.x, c.y, c.z, 1.4));
if (note) g.add(this.label(note, AMBER, c.x, c.y, c.z, 2.5));
}

refresh(handleGroup) {
this.empty(this.marks);
const s = this.ed?.sel; const o = s?.type === 'opening' && this.ed.p.openings[s.id];
if (!o || this.ed.p.walls[o.wallId]?.hidden) return;
this.drawMarks(this.marks, o);
const f = this.frame(o.wallId); const sill = hasSill(o) ? o.sill : 0; const h = o.height || clearAt(this.ed.p, this.ed.d, f.w, o.pos, o.pos + o.width).hi;
const grip = (edge, t, y) => {
const m = new THREE.Mesh(new THREE.SphereGeometry(Math.min(0.08, o.width * M * 0.14), 14, 10), new THREE.MeshBasicMaterial({ color: GRIP, depthTest: false }));
m.position.copy(f.P(t, y)); m.renderOrder = 15; m.userData.handle = { kind: 'opening', edge, sel: { type: 'opening', id: o.id } }; handleGroup.add(m);
};
grip('left', o.pos, sill + h / 2); grip('right', o.pos + o.width, sill + h / 2);
if (o.kind !== 'open') grip('top', o.pos + o.width / 2, sill + h);
if (hasSill(o)) grip('bottom', o.pos + o.width / 2, sill);
}
pointOn(e, d) {
const w = this.ed.p.walls[d.wallId]; const { ray } = this.aim(e); const c = Math.cos(d.f.ang); const s = -Math.sin(d.f.ang);
const n = new THREE.Vector3(-s, 0, c); const flat = Math.abs(ray.direction.dot(n)) < 0.2;
const plane = flat ? new THREE.Plane(new THREE.Vector3(0, 1, 0), -d.grab.y) : new THREE.Plane().setFromNormalAndCoplanarPoint(n, d.grab);
const q = ray.intersectPlane(plane, new THREE.Vector3()); if (!q) return null;
const at = this.onWall(w, q); return flat ? { t: at.t, y: d.from?.y ?? this.onWall(w, d.grab).y } : at;
}
begin(handle, point, e) {
const o = this.ed.p.openings[handle.sel.id]; if (!o) return null;
const d = { id: o.id, wallId: o.wallId, edge: handle.edge || 'move', start: { ...o }, grab: point.clone(), f: this.frame(o.wallId), span: growSpan(this.ed.p, o.wallId, o.pos, o.pos + o.width, o.id) };
d.from = this.pointOn(e, d); if (!d.from) return null;
this.ed.drag = { kind: 'opening3d', id: o.id, moved: false };   // Kennung für die Plandatei: gerade wird gezogen
return d;
}
step(d, e) {
const { ed } = this; const o = ed.p.openings[d.id]; const at = this.pointOn(e, d); if (!o || !at) return;
const s = d.start; const dt = at.t - d.from.t; const dy = at.y - d.from.y; const snap = (v) => (e.altKey ? Math.round(v) : Math.round(v / 5) * 5);
const w = ed.p.walls[o.wallId]; const next = {};
if (d.edge === 'right') next.width = clamp(snap(s.width + dt), MIN_SIZE, Math.max(MIN_SIZE, d.span.hi - s.pos));
else if (d.edge === 'left') { const end = s.pos + s.width; next.width = clamp(snap(s.width - dt), MIN_SIZE, Math.max(MIN_SIZE, end - d.span.lo)); next.pos = end - next.width; }
else {
const c = clearAt(ed.p, ed.d, w, s.pos, s.pos + s.width);
if (d.edge === 'top') next.height = clamp(snap(s.height + dy), MIN_SIZE, Math.max(MIN_SIZE, c.hi - (hasSill(s) ? s.sill : 0)));
else if (d.edge === 'bottom') { const head = s.sill + s.height; next.sill = clamp(snap(s.sill + dy), c.lo, Math.max(c.lo, head - MIN_SIZE)); next.height = head - next.sill; }
else {
if (Math.abs(dt) > 4) d.sideways = true; if (Math.abs(dy) > STICKY) d.upright = true;
next.pos = d.sideways ? clearPos(ed.p, o.wallId, s.width, snapSpan(ed.p, wallFace(ed.p, w.id, ed.sideFor(w.id)), s.width, s.pos + dt, e.altKey ? 1 : 5, o.id), o.id) ?? s.pos : s.pos;
if (hasSill(s)) {
const r = clearAt(ed.p, ed.d, w, next.pos, next.pos + s.width);
next.sill = d.upright ? snap(s.sill + dy) : s.sill;
if (r.hi - r.lo >= s.height) next.sill = clamp(next.sill, r.lo, r.hi - s.height); else if (ed.staysInWall(s, {})) return;   // hier ist die Wand zu niedrig: stehen bleiben
}
}
}
if ((d.edge === 'left' || d.edge === 'right') && !ed.staysInWall(s, next)) return;
if (Object.entries(next).every(([k, v]) => Math.abs(o[k] - v) < 0.01)) return;
ed.drag.moved = true;
ed.store.apply((p) => { Object.assign(p.openings[d.id], next); }, `op3-${d.id}`);
}
}
