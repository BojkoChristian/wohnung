import * as THREE from 'three';
import { fmtCm, pointInPoly } from './geom2d.js';
import { ceilingAt, roomAt } from './rooms.js';
import { lampColor } from './lampfield.js';
import { legs, stripQuads, stripSpans, stripRooms, stripShine, ceilingPieces, cutLine } from './lichtband.js';
import { placing, hover, click, gaps } from './lichtband-edit.js';

const M = 0.01;
const FLUSH = 0.55;        // cm unter der rechnerischen Decke; die Deckenfläche selbst liegt bei 0,3, so flimmert nichts
const OFF = '#efece4';     // ausgeschaltet: matte Abdeckung
const RIM = 'licht:#ffc46b';
const V = (x, y, z) => ({ x: x * M, y: y * M, z: z * M });

export function buildStrips(batch, p, derived, { ceiling = false } = {}) {
for (const s of Object.values(p.strips || {})) {
const key = s.on === false ? OFF : `licht:${stripShine(s.kelvin)}`;
if (!ceiling) for (const quad of stripQuads(s, 1)) for (const { poly, h } of ceilingPieces(p, derived, quad)) for (const k of [-1, 1]) batch.poly(s.on === false ? '#b9b4a8' : RIM, poly.map((q) => V(q.x, h(q.x, q.y) - FLUSH - 0.4 * k, q.y)), [0, k, 0]);
for (const quad of stripQuads(s)) for (const { poly, h } of ceilingPieces(p, derived, quad)) {
const pts = poly.map((q) => V(q.x, h(q.x, q.y) - FLUSH, q.y));
batch.poly(key, pts, [0, -1, 0]); if (!ceiling) batch.poly(key, pts, [0, 1, 0]);
}
}
}

const REACH = 24;          // cm: so weit streut der Schein auf die Decke neben dem Band
const GLOW = { tag: 0.5, abend: 0.95, nacht: 1, sonne: 0.6 };
export class BandGlow {
constructor() {
this.group = new THREE.Group();
this.mat = new THREE.ShaderMaterial({
transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { strength: { value: 1 } },
vertexShader: 'attribute vec4 seg; attribute vec3 tint; varying vec4 q; varying vec3 c; void main() { q = seg; c = tint; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
fragmentShader: /* glsl */`
uniform float strength; varying vec4 q; varying vec3 c;   // q: Lage entlang und quer zum Schenkel, seine Länge, halbe Breite (cm)
void main() {
float d = max( 0.0, length( vec2( max( max( - q.x, q.x - q.z ), 0.0 ), q.y ) ) - q.w ); float k = 1.0 - min( 1.0, d / ${REACH.toFixed(1)} );
gl_FragColor = vec4( c, strength * k * k * ( 0.22 + 0.5 * exp( - d / 3.0 ) ) );
#include <colorspace_fragment>
}`,
});
}
setMode(mode) { this.mat.uniforms.strength.value = GLOW[mode] ?? 1; }
update(p, derived, { ceiling = false } = {}) {
for (const m of [...this.group.children]) { m.geometry.dispose(); this.group.remove(m); }
if (!ceiling) return; const pos = []; const seg = []; const tint = [];
for (const s of Object.values(p.strips || {})) {
if (s.on === false) continue; const ls = legs(s); const c = lampColor(s.kelvin).map((v) => v + (1 - v) * 0.5);
stripQuads(s, REACH).forEach((quad, i) => {
const l = ls[i];
for (const rid of stripRooms(p, derived, s)) {   // an den Wänden des Raums abschneiden, sonst schiene er nebenan an die Decke
const d = derived.rooms[rid]; const T = d.inner.map((q) => new THREE.Vector2(q.x, q.y));
for (const t of THREE.ShapeUtils.triangulateShape(T, [])) {
const [a, b, e] = t.map((k) => d.inner[k]); const side = Math.sign((b.x - a.x) * (e.y - a.y) - (b.y - a.y) * (e.x - a.x)) || 1; let cell = quad;
for (const [u, v] of [[a, b], [b, e], [e, a]]) if (cell.length > 2) cell = cutLine(cell, u, v, side);
if (cell.length > 2) for (const poly of d.ceilingAt.split(cell)) for (let k = 1; k < poly.length - 1; k++) for (const q of [poly[0], poly[k], poly[k + 1]]) {
const x = q.x - l.A.x; const y = q.y - l.A.y; pos.push(q.x * M, (d.ceilingAt.fn(q.x, q.y) - 0.42) * M, q.y * M); seg.push(x * l.u.x + y * l.u.y, y * l.u.x - x * l.u.y, l.len, s.w / 2); tint.push(...c);
}
}
}
});
}
if (!pos.length) return; const g = new THREE.BufferGeometry(); for (const [n, v, k] of [['position', pos, 3], ['seg', seg, 4], ['tint', tint, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(v, k));
const m = new THREE.Mesh(g, this.mat); m.renderOrder = 1; m.raycast = () => {}; this.group.add(m);
}
}

export function pickStrips(pick, p, derived) {
for (const s of Object.values(p.strips || {})) {
const l = legs(s).reduce((a, b) => (b.len > a.len ? b : a)); const c = { x: (l.A.x + l.B.x) / 2, y: (l.A.y + l.B.y) / 2 }; const h0 = heightAt(p, derived, c); const half = Math.max(s.w / 2, 2.5); const pos = [];
for (const { A, B } of stripSpans(p, derived, s)) {
const len = Math.hypot(B.x - A.x, B.y - A.y) || 1; const n = { x: (-(B.y - A.y) / len) * half, y: ((B.x - A.x) / len) * half };
const q = (P, k, d) => [(P.x + n.x * k - c.x) * M, (P.h - d - h0) * M, (P.y + n.y * k - c.y) * M];   // k: Seite, d: unter der Decke
const v = [q(A, 1, 0), q(B, 1, 0), q(B, -1, 0), q(A, -1, 0), q(A, 1, 3), q(B, 1, 3), q(B, -1, 3), q(A, -1, 3)];
for (const [a, b, e, f] of [[0, 1, 2, 3], [7, 6, 5, 4], [4, 5, 1, 0], [6, 7, 3, 2], [5, 6, 2, 1], [7, 4, 0, 3]]) pos.push(...v[a], ...v[b], ...v[e], ...v[a], ...v[e], ...v[f]);
}
const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
pick.shape(`band:${s.id}`, { type: 'band', id: s.id }, g, c.x * M, h0 * M, c.y * M);
}
}
const heightAt = (p, derived, P) => { const rid = roomAt(derived, P); return rid ? ceilingAt(derived, rid, P.x, P.y) : p.meta.height; };

function gapMarks(pick, list, add) {
for (const g of list || []) {
if (g.len < 0.5) continue; const [a, b] = [g.a, g.b].map((P, i) => { const Q = i ? { x: P.x - g.dir.x * 0.3, y: P.y - g.dir.y * 0.3 } : P; return new THREE.Vector3(P.x * M, (heightAt(pick.p, pick.derived, Q) - 1) * M, P.y * M); });
const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), new THREE.LineBasicMaterial({ color: '#e11d48', depthTest: false, transparent: true })); l.renderOrder = 12; add(l);
const m = a.clone().lerp(b, 0.5); add(pick.openings.label(fmtCm(g.len), '#e11d48', m.x, m.y, m.z));
}
}
let marks = [];   // Schilder beim Ziehen, ihre Bilder müssen von Hand freigegeben werden
export function bandHandles(pick, group) {
for (const m of marks) { m.material.map?.dispose(); m.material.dispose(); } marks = [];
const sel = pick.editor?.sel; const s = sel?.type === 'band' && pick.p?.strips[sel.id]; if (!s) return;
const ball = (h, P, r, color) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), new THREE.MeshBasicMaterial({ color, depthTest: false })); m.position.set(P.x * M, (heightAt(pick.p, pick.derived, P) - 2) * M, P.y * M); m.renderOrder = 11; m.userData.handle = h; group.add(m); };
s.pts.forEach((P, i) => ball({ kind: 'bandpt', i }, P, sel.at === i ? 0.085 : 0.06, '#f59e0b'));
for (const l of legs(s)) if (l.len > 60) ball({ kind: 'bandleg', i: l.i }, { x: (l.A.x + l.B.x) / 2, y: (l.A.y + l.B.y) / 2 }, 0.045, '#2563eb');
if (pick.editor.drag?.kind.startsWith('band') && pick.editor.drag.moved) gapMarks(pick, gaps(pick.editor), (m) => { group.add(m); marks.push(m); });
}

function ceilingPoint(pick, e) {
const { view, derived } = pick; const r = view.renderer.domElement.getBoundingClientRect(); const { ray } = pick.ray; let best = null;
pick.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), view.camera);
for (const d of Object.values(derived.rooms)) for (const f of d.ceilingAt.faces) {   // Ebene y = a·x + b·z + c
const n = new THREE.Vector3(-f.a, 1, -f.b); const q = ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n.clone().normalize(), new THREE.Vector3(0, f.c * M, 0)), new THREE.Vector3()); if (!q) continue;
const P = { x: q.x / M, y: q.z / M }; const far = q.distanceTo(ray.origin);
if ((!best || far < best.far) && pointInPoly(P, d.inner) && Math.abs(d.ceilingAt.fn(P.x, P.y) - q.y / M) < 0.5) best = { ...P, far };
}
const wall = pick.ray.intersectObjects(pick.pickGroup.children.filter((m) => m.userData.sel.type === 'wall'), false)[0];
return wall && (!best || wall.distance < best.far - 0.05) ? { x: wall.point.x / M, y: wall.point.z / M } : best;
}
export function bandPlacer3d(pick) {
let last = null; const on = () => !!pick.editor && !pick.view.walk && placing(pick.editor);
const wipe = () => { for (const o of [...pick.ghostGroup.children]) { if (!o.isSprite) o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose(); pick.ghostGroup.remove(o); } pick.view.dirty(); };
const show = (g) => {
wipe(); const { p, derived } = pick; const band = pick.editor.band; if (!g?.s && !band) return; const s = g?.s || { w: 3.5, pts: band.pts }; const color = g?.s && !g.ok ? '#d92d20' : '#2f6fed'; const add = (m, order) => { m.renderOrder = order; pick.ghostGroup.add(m); };
const up = (P, d = 1) => new THREE.Vector3(P.x * M, (heightAt(p, derived, P) - d) * M, P.y * M);
if (g?.kind !== 'start') for (const quad of s.pts.length > 1 ? stripQuads(s, 0.6) : []) for (const { poly, h } of ceilingPieces(p, derived, quad)) {
const v = poly.map((q) => [q.x * M, (h(q.x, q.y) - 1) * M, q.y * M]); const pos = []; for (let i = 1; i < v.length - 1; i++) pos.push(...v[0], ...v[i], ...v[i + 1]);
const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, depthTest: false, transparent: true, opacity: 0.85 })), 12);
}
const dots = g?.kind === 'start' ? [g.next] : g?.kind === 'paste' ? [] : s.pts;
dots.forEach((q, i) => { const big = (g?.kind === 'close' && !i) || (g?.kind === 'done' && i === dots.length - 1); const m = new THREE.Mesh(new THREE.SphereGeometry(big ? 0.07 : 0.04, 14, 10), new THREE.MeshBasicMaterial({ color: big ? '#15803d' : color, depthTest: false, transparent: true })); m.position.copy(up(q)); add(m, 13); });
if (g?.ok) gapMarks(pick, gaps(pick.editor), (m) => pick.ghostGroup.add(m));
if (g?.kind !== 'leg' && !g?.note && !['done', 'close'].includes(g?.kind)) return;
const l = legs(s).at(-1); const at = g.kind === 'leg' ? { x: (l.A.x + l.B.x) / 2, y: (l.A.y + l.B.y) / 2 } : g.kind === 'done' || !s.pts.length ? s.pts.at(-1) : s.pts[0]; const v = up(at, 4);
pick.ghostGroup.add(pick.openings.label(g.note || { done: 'Fertig', close: 'Ring schließen' }[g.kind] || (band?.typed ? `${band.typed} cm` : fmtCm(l.len + s.w)), g.kind === 'leg' || !g.ok ? color : '#15803d', v.x, v.y, v.z, 1.1));
};
return {
on, hide() { wipe(); },
again() { if (last && pick.ghostGroup.children.length) { if (on()) this.move(last); else wipe(); } },
move(e) { last = { clientX: e.clientX, clientY: e.clientY, altKey: e.altKey }; const P = ceilingPoint(pick, e); pick.view.renderer.domElement.style.cursor = P ? 'crosshair' : ''; show(hover(pick.editor, P, { alt: e.altKey, in3d: true })); },
click(e) { const P = ceilingPoint(pick, e); wipe(); if (!P) return; click(pick.editor, P, { alt: e.altKey, in3d: true }); if (on()) this.move(e); },
};
}
