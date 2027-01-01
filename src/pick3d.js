import * as THREE from 'three';
import { wallTopAt, topBreaks, roomAt, wallZ } from './rooms.js';
import { cabinetTop, cabinetHull } from './cabinet.js';
import { itemBase } from './levels.js';
import { isKamin, kaminAnsicht } from './kamin.js';
import { isStuetze, koerper } from './stuetze.js';
import { istFest } from './collision.js';
import { regalTop } from './regal.js';
import { formOf, lampBoxes } from './leuchten.js';
import { elecPlace, isCeiling } from './elec.js';
import { wallLen } from './model.js';
import { ceilingAt } from './rooms.js';
import { Openings3D } from './opening3d.js';
import { isNiche, nischenTiefe, nischenSeite } from './nische.js';
import { trichterKoerper, bankPunkt } from './leibung3d.js';
import { boxGeometry, placer3d } from './skylight3d.js';
import { itemPlacer3d } from './item-place3d.js';
import { Paint3D } from './paint3d.js';
import { pickStrips, bandHandles, bandPlacer3d } from './lichtband3d.js';
import { startHandle as startBand } from './lichtband-edit.js';

const M = 0.01;
const HIGHLIGHT = '#f59e0b';
const HOVER_MS = 2000;   // so lange über einem Objekt verweilen, bis der Verschiebepunkt erscheint

function joinBoxes(list, mid) {
const pos = []; const nor = [];
for (const [x, y, z, w, h, d] of list) { const g = new THREE.BoxGeometry(w * M, h * M, d * M).toNonIndexed(); g.translate(x * M, (y - mid) * M, z * M); pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); g.dispose(); }
const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return out;
}

export class Picker3D {
constructor(view) {
this.view = view;
this.editor = null;                  // von der App gesetzt (attach)
this.proxies = new Map();            // "typ:id" -> Quader
this.pickGroup = new THREE.Group();
this.selGroup = new THREE.Group();
this.dotGroup = new THREE.Group();   // Verschiebepunkt, erscheint nach kurzem Hover
this.hover = null;                   // { key, timer }
this.ghostGroup = new THREE.Group();   // Umriss des neuen Dach-/Deckenfensters oder Möbels
view.scene.add(this.pickGroup, this.selGroup, this.dotGroup, this.ghostGroup);
this.sky = placer3d(this); this.item = itemPlacer3d(this); this.band = bandPlacer3d(this);
this.mat = new THREE.MeshBasicMaterial({ visible: false });
this.ray = new THREE.Raycaster();
this.st = null;
this.p = null; this.derived = null;
this.openings = new Openings3D(this);   // Fenster und Türen einsetzen, Griffe und Maße der gewählten Öffnung
this.paint = new Paint3D(this);         // Wandflächen verputzen, Rahmen um die gewählte Fläche
const c = view.container;
c.addEventListener('pointerdown', (e) => this.down(e), true);
window.addEventListener('pointermove', (e) => this.move(e));
window.addEventListener('pointerup', (e) => this.up(e));
window.addEventListener('pointercancel', (e) => this.up(e));
}
attach(editor) { this.editor = editor; }
clear() {
this.hideDot();
for (const g of [this.pickGroup, this.selGroup]) for (const m of [...g.children]) { m.geometry?.dispose(); g.remove(m); }
this.proxies.clear();
}
box(key, sel, cx, cy, cz, sx, sy, sz, rotY = 0) {
const m = new THREE.Mesh(new THREE.BoxGeometry(Math.max(sx, 0.02), Math.max(sy, 0.02), Math.max(sz, 0.02)), this.mat);
m.position.set(cx, cy, cz); m.rotation.y = rotY;
m.userData.sel = sel;
this.pickGroup.add(m);
this.proxies.set(key, m);
}
shape(key, sel, geom, cx, cy, cz, rotY = 0) {
const m = new THREE.Mesh(geom, this.mat);
m.position.set(cx, cy, cz); m.rotation.y = rotY;
m.userData.sel = sel;
this.pickGroup.add(m);
this.proxies.set(key, m);
return m;
}
build(p, derived) {
this.p = p; this.derived = derived;
this.clear();
for (const w of Object.values(p.walls)) {
if (w.hidden) continue;
const A = p.nodes[w.a]; const B = p.nodes[w.b]; const len = wallLen(p, w);
const ang = Math.atan2(B.y - A.y, B.x - A.x);
const { base: b0, open: oz } = wallZ(derived, w);
const base = w.z0 > 0 ? Math.max(b0, oz + w.z0) : b0;
const top = w.height > 0 ? Math.max(base + 1, oz + w.height) : Math.max(wallTopAt(p, derived, w, 0), wallTopAt(p, derived, w, len / 2), wallTopAt(p, derived, w, len));
const ts = w.height > 0 ? [] : [0, ...topBreaks(p, derived, w), len];
const tops = ts.map((t) => wallTopAt(p, derived, w, t));
if (ts.length && Math.max(...tops) - Math.min(...tops) > 0.5) {
const mid = (base + top) / 2;
const shp = new THREE.Shape();
shp.moveTo(-len / 2, base - mid);
shp.lineTo(len / 2, base - mid);
for (let i = ts.length - 1; i >= 0; i--) shp.lineTo((ts[i] - len / 2), Math.max(base + 1, tops[i]) - mid);
const g = new THREE.ExtrudeGeometry(shp, { depth: w.thick, bevelEnabled: false });
g.translate(0, 0, -w.thick / 2); g.scale(M, M, M);
g.parameters = { height: (top - base) * M };
this.shape(`wall:${w.id}`, { type: 'wall', id: w.id }, g, ((A.x + B.x) / 2) * M, mid * M, ((A.y + B.y) / 2) * M, -ang);
} else this.box(`wall:${w.id}`, { type: 'wall', id: w.id }, ((A.x + B.x) / 2) * M, ((base + top) / 2) * M, ((A.y + B.y) / 2) * M, len * M, (top - base) * M, w.thick * M, -ang);
this.proxies.get(`wall:${w.id}`).userData.top = top;
for (const o of Object.values(p.openings)) {
if (o.wallId !== w.id) continue;
const tr = derived.leibungen?.[o.id]; if (tr) { const { pos, mitte: c } = trichterKoerper(tr); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); this.shape(`opening:${o.id}`, { type: 'opening', id: o.id }, g, c.x, c.y, c.z); continue; }
const t = o.pos + o.width / 2;
const ux = (B.x - A.x) / len; const uy = (B.y - A.y) / len;
const sill = oz + (o.kind === 'door' || o.kind === 'open' ? 0 : o.sill || 0);
const h = o.kind === 'open' || !o.height ? Math.max(100, top - sill) : o.height;
const deep = isNiche(o) ? nischenTiefe(w, o) + 1.5 : w.thick + 3;   // Nische: nur auf ihrer Wandseite anklickbar
const off = isNiche(o) ? (nischenSeite(o) === 'L' ? 1 : -1) * ((w.thick + 3 - deep) / 2) : 0;
this.box(`opening:${o.id}`, { type: 'opening', id: o.id }, (A.x + ux * t - uy * off) * M, (sill + h / 2) * M, (A.y + uy * t + ux * off) * M, o.width * M, h * M, deep * M, -ang);
}
}
for (const it of Object.values(p.items)) {
const base = itemBase(p, derived, it);
if (it.cab?.full || it.regal?.slope) {   // raumhoher Schrank, Regal unter der Schräge: Auswahlkörper folgt der schrägen Oberkante
const hull = cabinetHull(it, it.regal ? regalTop(p, derived, it) : cabinetTop(p, derived, it));
const g = new THREE.BufferGeometry();
const pos = new Float32Array(hull.length);
for (let i = 0; i < hull.length; i += 3) { pos[i] = hull[i] * M; pos[i + 1] = (hull[i + 1] - it.h / 2) * M; pos[i + 2] = hull[i + 2] * M; }
g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
this.shape(`item:${it.id}`, { type: 'item', id: it.id }, g, it.x * M, (base + (it.y0 || 0) + it.h / 2) * M, it.y * M, -(it.rot * Math.PI) / 180);
continue;
}
if (formOf(it)) {   // Leuchte: nur der sichtbare Umriss, neben Kabel und Bogen klickt man hindurch
this.shape(`item:${it.id}`, { type: 'item', id: it.id }, joinBoxes(lampBoxes(it), it.h / 2), it.x * M, (base + (it.y0 || 0) + it.h / 2) * M, it.y * M, -((it.rot || 0) * Math.PI) / 180);
continue;
}
if (isStuetze(it) && it.lage) {   // Stütze: oben schräg wie gezeichnet
const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(koerper(it).map((v) => v * M), 3));
this.shape(`item:${it.id}`, { type: 'item', id: it.id }, g, it.x * M, (base + (it.y0 || 0) + it.h / 2) * M, it.y * M, -((it.rot || 0) * Math.PI) / 180);
continue;
}
const h = isKamin(it) ? kaminAnsicht(p, derived, it, this.view.opts.roof).h : it.h;   // ohne Dach nur bis zur Decke
this.box(`item:${it.id}`, { type: 'item', id: it.id }, it.x * M, (base + (it.y0 || 0) + h / 2) * M, it.y * M, it.w * M, h * M, it.d * M, -(it.rot * Math.PI) / 180);
}
for (const e of Object.values(p.elec || {})) {
if (isCeiling(e)) {
const rid = roomAt(derived, e);
const h = rid ? ceilingAt(derived, rid, e.x, e.y) : 250;
this.box(`elec:${e.id}`, { type: 'elec', id: e.id }, e.x * M, (h - 2) * M, e.y * M, 0.24, 0.06, 0.24);
} else {
const pl = elecPlace(p, e);
const oz = derived ? wallZ(derived, p.walls[e.wallId]).open : 0;
this.box(`elec:${e.id}`, { type: 'elec', id: e.id }, (pl.x + pl.n.x * 1.5) * M, (e.y + oz) * M, (pl.y + pl.n.y * 1.5) * M, 0.12, 0.12, 0.12, -Math.atan2(pl.u.y, pl.u.x));
}
}
pickStrips(this, p, derived);
for (const [id, b] of this.view.skyBoxes || []) {
const at = (q) => [q.c.x * M, q.c.y * M, q.c.z * M];
if (b.inner) this.shape(`sky:${id}`, { type: 'sky', id }, boxGeometry(b.inner), ...at(b.inner));   // Dach sichtbar: auch das Fenster in der Decke ist anklickbar
this.shape(`sky:${id}`, { type: 'sky', id }, boxGeometry(b), ...at(b));
}
this.refresh();
}
refresh() {
for (const m of [...this.selGroup.children]) { m.geometry?.dispose(); this.selGroup.remove(m); }
const sel = this.editor?.sel;
if (sel && this.p) {
const pr = this.proxies.get(`${sel.type}:${sel.id}`);
if (pr) {
const edges = new THREE.LineSegments(new THREE.EdgesGeometry(pr.geometry), new THREE.LineBasicMaterial({ color: HIGHLIGHT, depthTest: false, transparent: true }));
edges.position.copy(pr.position); edges.rotation.copy(pr.rotation); edges.renderOrder = 10;
this.selGroup.add(edges);
}
if (sel.type === 'wall' && this.p.walls[sel.id] && pr) {
const w = this.p.walls[sel.id];
const A = this.p.nodes[w.a]; const B = this.p.nodes[w.b];
const top = pr.userData.top;
const base = (pr.position.y * 100) - (pr.geometry.parameters.height * 100) / 2;
const handle = (h, x, y, z, color = HIGHLIGHT) => {
const m = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 10), new THREE.MeshBasicMaterial({ color, depthTest: false }));
m.position.set(x, y, z); m.renderOrder = 11; m.userData.handle = h;
this.selGroup.add(m);
};
const mid = ((base + top) / 2) * M;
handle({ kind: 'node', id: w.a }, A.x * M, mid, A.y * M);
handle({ kind: 'node', id: w.b }, B.x * M, mid, B.y * M);
handle({ kind: 'wheight', id: w.id }, ((A.x + B.x) / 2) * M, top * M + 0.12, ((A.y + B.y) / 2) * M, '#2563eb');
}
}
bandHandles(this, this.selGroup);
this.openings.refresh(this.selGroup);
this.paint.refresh(this.selGroup);
this.view.dirty();
}
pickAt(e) {
const r = this.view.renderer.domElement.getBoundingClientRect();
const v = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
this.ray.setFromCamera(v, this.view.camera);
const hs = this.ray.intersectObjects([...this.dotGroup.children, ...this.selGroup.children.filter((m) => m.userData.handle)], false);
if (hs.length) return { handle: hs[0].object.userData.handle, point: hs[0].point };
const hits = this.ray.intersectObjects(this.pickGroup.children, false); let hit = hits[0];
if (hit?.object.userData.sel.type === 'opening') { const { id } = hit.object.userData.sel; hit = hits.find((h) => h.object.userData.sel.type === 'item' && this.p.items[h.object.userData.sel.id]?.bank?.id === id) || hit; }   // was auf der Fensterbank steht, liegt vor dem Fenster
return hit ? { sel: hit.object.userData.sel, point: hit.point } : null;
}
planPoint(e, y, vertical = null) {
const r = this.view.renderer.domElement.getBoundingClientRect();
const v = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
this.ray.setFromCamera(v, this.view.camera);
const plane = vertical || new THREE.Plane(new THREE.Vector3(0, 1, 0), -y);
const q = new THREE.Vector3();
return this.ray.ray.intersectPlane(plane, q) ? q : null;
}
hoverOn(h) {
const sel = h && !h.handle ? h.sel : null;
const key = sel ? `${sel.type}:${sel.id}` : (h?.handle?.kind === 'move' ? this.hover?.key : null);
if (this.hover?.key === key) return;
clearTimeout(this.hover?.timer);
this.hover = null;
this.hideDot();
if (!key || !sel) return;
this.hover = { key, timer: setTimeout(() => this.showDot(sel), HOVER_MS) };
}
showDot(sel) {
const pr = this.proxies.get(`${sel.type}:${sel.id}`);
if (!pr || this.st || (sel.type === 'item' && istFest(this.editor.p.items[sel.id]))) return;   // Fixiertes hat keinen Schiebepunkt
this.hideDot();
const m = new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 12), new THREE.MeshBasicMaterial({ color: '#2563eb', depthTest: false }));
m.position.copy(pr.position); m.renderOrder = 12; m.userData.handle = { kind: 'move', sel };
this.dotGroup.add(m);
this.view.dirty();
}
hideDot() {
for (const m of [...this.dotGroup.children]) { m.geometry?.dispose(); m.material?.dispose(); this.dotGroup.remove(m); }
this.view?.dirty();
}
placer() { return [this.sky, this.item, this.band].find((q) => q.on()) || null; }
active() { return !!this.editor && !this.view.walk && this.editor.tool === 'select'; }
down(e) {
if (this.openings.down(e) || this.paint.down(e)) return;
const pl = this.placer();
if (e.button === 0 && e.isPrimary && pl) { this.st = { x: e.clientX, y: e.clientY, moved: false, placer: pl }; pl.hide(); return; }   // Ziehen dreht wie immer die Kamera
if (e.button !== 0 || !this.active() || !e.isPrimary) return;
const hit = this.pickAt(e);
this.st = { x: e.clientX, y: e.clientY, moved: false, hit, drag: false };
this.hideDot();
if (!hit) return;                                   // Leerstelle: normal drehen, beim Loslassen ohne Bewegung abwählen
const ed = this.editor;
if (!hit.handle) { this.st.select = hit.sel.type === 'wall' ? { ...hit.sel, side: this.paint.seenSide(hit.sel.id) } : hit.sel; return; }   // Objekt: nur wählen, ziehen dreht die Kamera
e.stopPropagation(); e.preventDefault();
this.view.controls.enabled = false;
{
const h = hit.handle;
this.st.drag = true;
if (h.sel?.type === 'opening') { this.openings.look(h.sel); ed.select(h.sel); this.st.opening = this.openings.begin(h, hit.point, e); return; }   // Griff oder Punkt: bleibt in der Wandebene
if (h.kind === 'move') { ed.select(h.sel); ed.beginDrag(h.sel, { x: hit.point.x / M, y: hit.point.z / M }); if (ed.drag) ed.drag.in3d = true; this.st.y = hit.point.y; return; }
if (h.kind.startsWith('band')) { startBand(ed, h, { x: hit.point.x / M, y: hit.point.z / M }); ed.drag.in3d = true; this.st.y = hit.point.y; return; }
if (h.kind === 'node') ed.drag = { kind: 'node', id: h.id, moved: false };
else { this.st.height = h.id; const w = this.p.walls[h.id]; this.st.oz = wallZ(this.derived, w).open; }
this.st.y = hit.point.y;
const cam = this.view.camera.position;
const n = new THREE.Vector3(cam.x - hit.point.x, 0, cam.z - hit.point.z).normalize();
this.st.vplane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, hit.point);
return;
}
}
move(e) {
if (this.openings.move(e) || this.paint.move(e)) return;
const st = this.st;
if (!st) {
const pl = this.placer();
if (pl && e.target === this.view.renderer.domElement) { pl.move(e); return; }
if (this.ghostGroup.children.length) (pl || this.item).hide();
if (pl) return;
if (this.active() && e.target === this.view.renderer.domElement) {
const h = this.pickAt(e);
this.view.renderer.domElement.style.cursor = h ? (h.handle ? 'grab' : 'pointer') : '';
this.hoverOn(h);
}
return;
}
if (!st.moved && Math.hypot(e.clientX - st.x, e.clientY - st.y) < 4) return;
st.moved = true;
if (!st.drag) return;
const ed = this.editor;
if (st.opening) { this.openings.step(st.opening, e); return; }
if (st.height) {
const q = this.planPoint(e, 0, st.vplane);
if (!q) return;
const g = e.altKey ? 1 : 5;
const h = Math.max(30, Math.round((q.y / M - st.oz) / g) * g);
ed.setWallHeight(st.height, h);
return;
}
const q = this.planPoint(e, st.y);   // danach steht der Strahl unter dem Zeiger fest
const auf = ed.drag?.kind === 'item' && bankPunkt(this.derived, this.ray.ray);   // in ein Fenster mit tiefer Fensterbank gezogen: darauf stellen
if (auf) { ed.dragStep({ x: auf.x + ed.drag.gx, y: auf.y + ed.drag.gy }, { x: 0, y: 0 }, e.altKey); return; }
if (!q) return;
if (ed.drag) ed.dragStep({ x: q.x / M, y: q.z / M }, { x: 0, y: 0 }, e.altKey);
}
up(e) {
if (this.openings.up(e) || this.paint.up(e)) return;
const st = this.st;
if (!st) return;
this.st = null;
if (st.placer) { if (!st.moved && e?.type === 'pointerup' && st.placer.on()) st.placer.click(e); return; }
clearTimeout(this.hover?.timer); this.hover = null;   // danach neu verweilen, der Punkt kommt auch am selben Objekt wieder
this.view.controls.enabled = true;
const ed = this.editor;
if (st.drag) { ed.store.breakCoalesce(); ed.drag = null; ed.dirty = true; }
else if (!st.moved && !st.hit) ed.select(null);
else if (!st.moved && st.select) { this.openings.look(st.select); ed.select(st.select); }
}
}
