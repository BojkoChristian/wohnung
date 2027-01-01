import * as THREE from 'three';
import { pointInPoly } from './geom2d.js';
import { floorZ } from './rooms.js';
import { roofBase as baseOf } from './roof.js';
import { roofFrame, roofFaces, facePlane, normRoof } from './daylight.js';
import { skyPose, skyCorners, skyFrame, skyRoom } from './skylights.js';
import { placing, preview, place } from './sky-edit.js';

const M = 0.01;
const LIFT = 14;      // Tiefe der Laibung (cm)
const FRAME = { up: 5, out: 4, in: 5 };   // Rahmen: Dicke, Überstand außen, Ansicht innen
const TRIM = { w: 2.4, down: 1.2, up: 1.5 };   // Einfassung an der Deckenkante: Ansicht, Überstand unter die Laibung, Tiefe in sie. Liegt im Loch: trifft nie auf Wände, Knick oder Nachbarfenster
const GAP = 0.2;      // Loch und Laibung minimal kleiner als das Maß: liegt nie auf Wandflächen oder Nachbarfenstern (Flimmern)
const DEEP = 40;      // bis zu diesem Abstand Decke–Dach geht die Laibung durch

export function skyHole(sk, d) {
const o = skyPose(d, sk);
return { cx: sk.x, cy: sk.y, t: o.t, n: o.n, hw: o.hw - GAP, hd: o.hd - GAP };
}
export function skyHoleAbove(sk, d, up) {
const o = skyPose(d, sk); const k = up * o.cos;
return { cx: sk.x + o.ay.x * k, cy: sk.y + o.ay.z * k, t: o.t, n: o.n, hw: o.hw + 1, hd: o.hd + 1 };
}
const holeCorners = (sk, d, more = 0) => { const o = skyPose(d, sk); return skyCorners(sk, { ...o, hw: o.hw - GAP + more, hd: o.hd - GAP + more }); };

export function roofBase(p, derived) {
return baseOf(p, derived.rooms);
}
function flush(derived, d, pts) {
const { shape } = derived.roof; return pts.every((P) => d.ceilingAt.fn(P.x, P.y) > shape.fn(P.x, P.y) - 0.5);
}
export function skyHoles(p, derived) {
const out = [];
for (const sk of Object.values(p.skylights || {})) {
const d = derived.rooms[skyRoom(derived, sk)]; if (!d) continue;
const low = holeCorners(sk, d); const { ay } = skyPose(d, sk); const k = flush(derived, d, low) ? derived.roof.roof.thick : 0;
out.push({ low, high: holeCorners(sk, d, k ? 1 : 0).map((P) => ({ x: P.x + ay.x * k, y: P.y + ay.z * k })) });
}
return out;
}
function roofOver(p, derived) {
if (derived.roof) {
const { shape, t } = derived.roof;
return (pts) => { const h = pts.map((P) => shape.fn(P.x, P.y) + t); return new Set(pts.map((P) => shape.faceAt(P))).size === 1 ? h : { top: Math.max(...h, shape.fn((pts[0].x + pts[2].x) / 2, (pts[0].y + pts[2].y) / 2) + t), low: Math.min(...h) }; };
}
const roof = normRoof(p.roof); const fr = roofFrame(p, roof); if (!fr) return () => null;
const H = roofBase(p, derived); const c = Math.cos((fr.theta * Math.PI) / 180); const s = Math.sin((fr.theta * Math.PI) / 180);
const faces = roofFaces(fr, roof).top.map((f) => ({ poly: f.map((q) => ({ x: q.u, y: q.v })), at: facePlane(f) }));
return (pts) => {
const q = pts.map((P) => ({ x: (P.x - fr.cx) * c + (P.y - fr.cy) * s, y: -(P.x - fr.cx) * s + (P.y - fr.cy) * c }));
const f = faces.find((g) => q.every((a) => pointInPoly(a, g.poly)));
if (f) return q.map((a) => H + f.at(a.x, a.y));
let top = -Infinity; let low = Infinity;
for (let i = 0; i <= 8; i++) for (let j = 0; j <= 8; j++) {
const a = { x: q[0].x + ((q[1].x - q[0].x) * i + (q[3].x - q[0].x) * j) / 8, y: q[0].y + ((q[1].y - q[0].y) * i + (q[3].y - q[0].y) * j) / 8 };
const g = faces.find((e) => pointInPoly(a, e.poly)); if (g) { const h = H + g.at(a.x, a.y); top = Math.max(top, h); low = Math.min(low, h); }
}
return Number.isFinite(top) ? { top, low } : null;
};
}
export function roofHoles(p, derived, project, sun = null) {
const out = [];
for (const sk of Object.values(p.skylights || {})) {
const d = derived.rooms[skyRoom(derived, sk)]; if (!d) continue;
out.push((plane) => holeCorners(sk, d).map((P) => {
if (!sun || sun.y < 0.02) return project(P.x, P.y);
const f = (k) => { const q = project(P.x + sun.x * k, P.y + sun.z * k); return d.ceilingAt.fn(P.x, P.y) + sun.y * k - plane(q.u, q.v); };
const f0 = f(0); const k = f0 / (f0 - f(1)); const K = Number.isFinite(k) && k > 0 ? k : 0;
return project(P.x + sun.x * K, P.y + sun.z * K);
}));
}
return out;
}

const V = (a, b, k) => ({ x: a.x + b.x * k, y: a.y + b.y * k, z: a.z + b.z * k });
const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const unit = (a) => { const l = Math.hypot(a.x, a.y, a.z) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l, l }; };
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const m = (a) => ({ x: a.x * M, y: a.y * M, z: a.z * M });
const neg = (a) => [-a.x, -a.y, -a.z];
const arr = (a) => [a.x, a.y, a.z];

function rails(batch, key, a, b, normal, at = 0) {
for (let i = 0; i < 4; i++) {
const j = (i + 1) % 4; const e = unit(sub(a[j], a[i])); const across = unit(cross(e, normal(i)));
const dot = (p, k) => (p.x - a[i].x) * k.x + (p.y - a[i].y) * k.y + (p.z - a[i].z) * k.z;
const uv = (p) => ({ ...m(p), u: (at + i * 19 + dot(p, across)) * M, v: (i * 37 + dot(p, e)) * M });
batch.poly(key, [a[i], a[j], b[j], b[i]].map(uv), arr(normal(i)));
}
}
function rectOf(q) {
const ex = unit(sub(q[1], q[0])); const ez = unit(sub(q[3], q[0]));
let up = unit(cross(ez, ex)); if (up.y < 0) up = { x: -up.x, y: -up.y, z: -up.z };
const ring = (k, h) => q.map((P, i) => V(V(V(P, ex, i === 1 || i === 2 ? k : -k), ez, i > 1 ? k : -k), up, h));
const side = (i, s = 1) => { const n = i % 2 ? ex : ez; const k = i === 0 || i === 3 ? -s : s; return { x: n.x * k, y: n.y * k, z: n.z * k }; };
return { ex, ez, up, down: { x: -up.x, y: -up.y, z: -up.z }, ring, side };
}
function trim(batch, lo, dir, key) {
const { up, down, ring, side } = rectOf(lo); const oB = ring(0, -TRIM.down); const iB = ring(-TRIM.w, -TRIM.down); const iT = ring(-TRIM.w, 0).map((P) => V(P, dir, TRIM.up));
rails(batch, key, oB, iB, () => down);
rails(batch, key, oB, lo, (i) => side(i), 6);
rails(batch, key, iB, iT, (i) => side(i, -1), 6);
rails(batch, key, lo.map((P) => V(P, dir, TRIM.up)), iT, () => up, 6);
}

function pane(batch, q, below = 0, wood = 'frame') {
const { ex, ez, up, down, ring, side } = rectOf(q);
const oB = ring(FRAME.out, 0); const oT = ring(FRAME.out, FRAME.up); const iB = ring(-FRAME.in, 0); const iT = ring(-FRAME.in, FRAME.up); const iM = ring(-FRAME.in, FRAME.up / 2);
const c = q.reduce((s, P) => V(s, P, 0.25), { x: 0, y: 0, z: 0 });
for (let i = 0; i < 4; i++) {
const j = (i + 1) % 4; const n = side(i);
batch.poly('frame', [oT[i], oT[j], iT[j], iT[i]].map(m), arr(up));
batch.poly('frame', [oB[i], oB[j], q[j], q[i]].map(m), neg(up));
batch.poly('frame', [oB[i], oB[j], oT[j], oT[i]].map(m), arr(n));
batch.poly('frame', [iM[i], iM[j], iT[j], iT[i]].map(m), neg(n));
}
rails(batch, wood, q, iB, () => down);
rails(batch, wood, iB, iM, (i) => side(i, -1), 6);
batch.poly('skyglass', ring(-FRAME.in, FRAME.up / 2 + 0.3).map(m), arr(up));
batch.poly('skyglass', ring(-FRAME.in, FRAME.up / 2 - 0.3).map(m), neg(up));
return { c: V(c, up, (FRAME.up - below) / 2), ax: ex, ay: up, az: ez, sx: ex.l + 2 * FRAME.out, sy: FRAME.up + below, sz: ez.l + 2 * FRAME.out };
}

function wallsUp(batch, lo, hi, sk, key, side) {
for (let i = 0; i < 4; i++) {
const j = (i + 1) % 4; const mid = V(V(lo[i], sub(lo[j], lo[i]), 0.5), { x: sk.x, y: 0, z: sk.y }, -1);
batch.poly(key, [lo[i], lo[j], hi[j], hi[i]].map(m), [mid.x * side, 0, mid.z * side]);
}
}

export function buildSkylights(batch, p, derived, { roof = false } = {}) {
const boxes = new Map(); boxes.tubes = []; let over = null;
for (const sk of Object.values(p.skylights || {})) {
const d = derived.rooms[skyRoom(derived, sk)]; if (!d) continue;
const o = skyPose(d, sk);
const lo = holeCorners(sk, d).map((P) => ({ x: P.x, y: d.ceilingAt.fn(P.x, P.y) - 0.3, z: P.y }));
let deep = LIFT; let hi = lo.map((P) => V(P, o.ay, deep)); let onRoof = null;
if (roof && derived.roof && flush(derived, d, lo.map((P) => ({ x: P.x, y: P.z })))) { deep = derived.roof.roof.thick + 1.3; hi = lo.map((P) => V(P, o.ay, deep)); } else if (roof) {
over = over || roofOver(p, derived);
const h = over(lo.map((P) => ({ x: P.x, y: P.z })));
if (h && !Array.isArray(h) && h.low > Math.max(...lo.map((P) => P.y)) + LIFT) {
onRoof = lo.map((P) => ({ x: P.x, y: h.top + 6, z: P.z }));
wallsUp(batch, lo.map((P) => ({ ...P, y: h.low - 4 })), onRoof, sk, 'frame', 1);
} else if (Array.isArray(h) && h.every((y, i) => y > lo[i].y + 2)) { onRoof = lo.map((P, i) => ({ x: P.x, y: h[i] + 1, z: P.z })); const gap = h.map((y, i) => y - lo[i].y); if (Math.max(...gap) < DEEP || Math.min(...gap) < LIFT + FRAME.up + 6) { hi = onRoof; onRoof = null; } }
}
wallsUp(batch, lo, hi, sk, 'edge', -1);   // Laibung
const wood = skyFrame(sk) === 'weiss' ? 'frame' : 'front:eiche_hell';
trim(batch, lo, unit(sub(hi[0], lo[0])), wood);
const inner = pane(batch, hi, deep, wood);
boxes.tubes.push({ C: { x: sk.x, y: d.ceilingAt.fn(sk.x, sk.y) - 0.3, z: sk.y }, ex: o.ax, ey: o.ay, ez: o.az, hw: o.hw - GAP - 0.05, hl: (o.hd - GAP) / o.cos - 0.05, top: deep + FRAME.up / 2 - 0.4 });
boxes.set(sk.id, onRoof ? pane(batch, onRoof, 0) : inner);
if (onRoof) boxes.get(sk.id).inner = inner;
}
return boxes;
}
function clip(poly, g) {
const out = [];
for (let i = 0; i < poly.length; i++) {
const a = poly[i]; const b = poly[(i + 1) % poly.length]; const fa = g(a); const fb = g(b);
if (fa >= 0) out.push(a);
if ((fa >= 0) !== (fb >= 0)) { const k = fa / (fa - fb); const q = {}; for (const key in a) q[key] = a[key] + (b[key] - a[key]) * k; out.push(q); }
}
return out;
}
export function wallsToGlass(view, batch, walls, tubes) {
for (const T of tubes) for (const q of walls) {
const { w, A, ux, uy, nL, th, z, u0 } = q;
const point = (t, y, off) => ({ x: A.x + ux * t + nL.x * off, y, z: A.y + uy * t + nL.y * off });
const coord = (P, e) => (P.x - T.C.x) * e.x + (P.y - T.C.y) * e.y + (P.z - T.C.z) * e.z;
const inTube = (poly, at, above = true) => {
let out = poly;
for (const g of [(P) => T.hw - coord(P, T.ex), (P) => T.hw + coord(P, T.ex), (P) => T.hl - coord(P, T.ez), (P) => T.hl + coord(P, T.ez), ...(above ? [(P) => coord(P, T.ey) + 0.6, (P) => T.top - coord(P, T.ey)] : [])]) out = out.length < 3 ? [] : clip(out, (v) => g(at(v)));
return out;
};
const far = T.hw + T.hl + T.top + 50; const y0 = T.C.y - far; const y1 = T.C.y + far;
for (const [a, b] of q.reach) {
const ends = (off) => [a < 0.5 ? q.lo(off) : a, b > q.len - 0.5 ? q.hi(off) : b];
for (const [side, off, k] of [['L', th, 1], ['R', -th, -1]]) {
const [t0, t1] = ends(off);
const quad = inTube([{ t: t0, y: y0 }, { t: t1, y: y0 }, { t: t1, y: y1 }, { t: t0, y: y1 }], (v) => point(v.t, v.y, off));
if (quad.length < 3) continue;
const f = { wallId: w.id, side, quad, nrm: { x: nL.x * k, y: nL.y * k }, z: z[side], base: z[side], u: (t) => t + u0, P: (t, y) => { const P = point(t, y, off); return { x: P.x * M, y: P.y * M, z: P.z * M }; } };
view.faces.push(f); view.paintFace(batch, w.sides[side], f, 0.05);   // einen Hauch davor: liegt sauber vor der Wandfläche darunter
}
const yTop = (t, off) => { const P = point(t, T.C.y, off); return T.C.y + (T.top - coord(P, T.ey)) / T.ey.y; };
const [l0, l1] = ends(th); const [r0, r1] = ends(-th);
const lid = inTube([{ t: l0, off: th }, { t: l1, off: th }, { t: r1, off: -th }, { t: r0, off: -th }], (v) => point(v.t, yTop(v.t, v.off), v.off), false);
if (lid.length >= 3) batch.poly('edge', lid.map((v) => m(point(v.t, yTop(v.t, v.off), v.off))), [0, 1, 0]);
for (const [tl, tr, k] of [[l0, r0, -1], [l1, r1, 1]]) {
const end = (v) => point(tr + (tl - tr) * ((v.off + th) / (2 * th)), v.y, v.off);
const cap = inTube([{ off: -th, y: y0 }, { off: th, y: y0 }, { off: th, y: y1 }, { off: -th, y: y1 }], end);
if (cap.length >= 3) batch.poly('edge', cap.map((v) => m(end(v))), [ux * k, 0, uy * k]);
}
}
}
}
export function boxGeometry(b) {
const g = new THREE.BoxGeometry(b.sx * M, b.sy * M, b.sz * M);
const X = new THREE.Vector3(b.ax.x, b.ax.y, b.ax.z); const Y = new THREE.Vector3(b.ay.x, b.ay.y, b.ay.z); const Z = new THREE.Vector3(b.az.x, b.az.y, b.az.z);
if (X.clone().cross(Y).dot(Z) < 0) X.negate();
return g.applyMatrix4(new THREE.Matrix4().makeBasis(X, Y, Z));
}

function ceilingPoint(pick, e) {
const { view } = pick; const r = view.renderer.domElement.getBoundingClientRect();
pick.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), view.camera);
const hit = pick.ray.intersectObjects(view.group.children.filter((o) => o.material.colorWrite !== false), false)[0]; if (!hit) return null;
const P = { x: hit.point.x / M, y: hit.point.z / M }; const d = pick.derived.rooms[skyRoom(pick.derived, P)]; if (!d) return null;
if (hit.object.userData.roof) {   // Klick auf die Dachhaut: senkrecht durch die Dicke auf die Decke
const { plane } = d.ceilingAt.faceAt(P); const k = d.follows && plane ? pick.derived.roof.roof.thick * Math.sin(Math.atan(plane.tan)) : 0;
return k ? { x: P.x + plane.n.x * k, y: P.y + plane.n.y * k } : P;
}
return view.opts.ceiling && Math.abs(hit.point.y / M - d.ceilingAt.fn(P.x, P.y)) < 1.5 && hit.point.y / M > floorZ(d.room) + 20 && pointInPoly(P, d.sky.inner) ? P : null;
}
export function placer3d(pick) {
const on = () => !!pick.editor && !pick.view.walk && placing(pick.editor);
const hide = () => { for (const o of [...pick.ghostGroup.children]) { o.geometry.dispose(); o.material.dispose(); pick.ghostGroup.remove(o); } pick.view.dirty(); };
return {
on, hide,
move(e) {
hide(); const P = ceilingPoint(pick, e); const g = P && preview(pick.editor, P, e.altKey);
pick.view.renderer.domElement.style.cursor = g?.ok ? 'copy' : ''; if (!g) return;
const d = pick.derived.rooms[g.room]; const o = skyPose(d, g.sk);
const pts = skyCorners(g.sk, o).map((q) => new THREE.Vector3(q.x * M, (d.ceilingAt.fn(q.x, q.y) - 1) * M, q.y * M));
const l = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: g.ok ? '#2563eb' : '#d92d20', depthTest: false, transparent: true }));
l.renderOrder = 12; pick.ghostGroup.add(l);
},
click(e) {
const v = pick.view; const P = ceilingPoint(pick, e); hide();
if (P) place(pick.editor, P, e.altKey);
else if (!v.opts.ceiling) pick.editor.hooks.toast?.('Zum Einsetzen in 3D zuerst oben „Decke“ einblenden.');
},
};
}
