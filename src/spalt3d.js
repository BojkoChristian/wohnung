import * as THREE from 'three';
import { gapOf, gapEdge, gapCavity, hollowTop, PLATE } from './spalt.js';
import { floorZ, wallZ } from './rooms.js';
import { wallLen } from './model.js';
import { lampColor } from './lampfield.js';
import { stripShine } from './lichtband.js';

const M = 0.01;
const REACH = 45;                                   // cm: so weit fällt der Schein unter der Decke auf die Wand
const FALL = [[0, 0.72], [0.1, 0.45], [0.3, 0.22], [0.55, 0.08], [1, 0]];   // Anteil von REACH, Deckkraft
const GLOW = { tag: 0.5, abend: 0.9, nacht: 1, sonne: 0.5 };
const SHADE = { tag: [0.5, 0.75], abend: [0.45, 0.7], nacht: [0.4, 0.65], sonne: [0.5, 0.75] };   // Schatten unten und oben
const EDGE = 0.6;                                   // cm: feine Schattenlinie an der Plattenkante, damit man den Schnitt auch auf Weiß sieht
const V = (P, y) => ({ x: P.x * M, y: y * M, z: P.y * M });
const lightColors = (kelvin) => ({ line: new THREE.Color(stripShine(kelvin)).toArray(), wash: lampColor(kelvin).map((v) => v + (1 - v) * 0.5) });

const rooms = (p, derived) => Object.values(derived.rooms).flatMap((d) => { const g = gapOf(p, d); return g ? [{ d, g }] : []; });
const triangles = (poly) => THREE.ShapeUtils.triangulateShape(poly.map((q) => new THREE.Vector2(q.x, q.y)), []).map((t) => t.map((i) => poly[i]));

export function buildGaps(view, batch, p, derived) {
for (const { d, g } of rooms(p, derived)) {
const ceil = d.room.ceilingMat || 'putz-weiss';
for (const { a, b } of gapEdge(derived, d, g)) {
const h = [a, b].map((P) => d.ceilingAt.fn(P.x, P.y));
batch.poly(ceil, [V(a, h[0] - 0.3), V(b, h[1] - 0.3), V(b, h[1] + PLATE), V(a, h[0] + PLATE)], [-g.n.x, 0, -g.n.y]);
}
const { poly, sides } = gapCavity(p, derived, d, g);
for (const q of sides) {
if (q.hi[0] - q.lo[0] < 0.1 && q.hi[1] - q.lo[1] < 0.1) continue;   // die Wand reicht schon so hoch
const hi = [Math.max(q.hi[0], q.lo[0]), Math.max(q.hi[1], q.lo[1])];
const face = q.wall && view.faces.find((f) => f.wallId === q.wall.wid && f.side === q.wall.side);
if (!face) { batch.poly('hohl', [V(q.a, q.lo[0]), V(q.b, q.lo[1]), V(q.b, hi[1]), V(q.a, hi[0])], [q.n.x, 0, q.n.y]); continue; }
const w = p.walls[q.wall.wid]; const A = p.nodes[w.a]; const B = p.nodes[w.b]; const len = wallLen(p, w) || 1;
const t = [q.a, q.b].map((P) => ((P.x - A.x) * (B.x - A.x) + (P.y - A.y) * (B.y - A.y)) / len);
const [i, j] = t[0] <= t[1] ? [0, 1] : [1, 0];
view.paintFace(batch, w.sides[q.wall.side], { ...face, quad: [{ t: t[i], y: q.lo[i] - 0.05 }, { t: t[j], y: q.lo[j] - 0.05 }, { t: t[j], y: hi[j] }, { t: t[i], y: hi[i] }] });
}
for (const tri of poly.length ? triangles(poly) : []) for (const part of d.ceilingAt.split(tri)) batch.poly('hohl', part.map((c) => V(c, hollowTop(derived, d, c))), [0, -1, 0]);
}
}

export class GapGlow {
constructor() {
this.group = new THREE.Group();
this.mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false });
this.mode = 'tag';
}
setMode(mode) { this.mode = mode; }
update(p, derived, { ceiling = false } = {}) {
for (const m of [...this.group.children]) { m.geometry.dispose(); this.group.remove(m); }
if (!ceiling) return;
const pos = []; const col = [];
const quad = (pts, color, n) => {
const v = pts.map(([P, y, a]) => ({ p: [P.x * M, y * M, P.y * M], a }));
for (let tri of [[v[0], v[1], v[2]], [v[0], v[2], v[3]]]) {
const e = [1, 2].map((i) => tri[i].p.map((c, k) => c - tri[0].p[k]));
const c = [e[0][1] * e[1][2] - e[0][2] * e[1][1], e[0][2] * e[1][0] - e[0][0] * e[1][2], e[0][0] * e[1][1] - e[0][1] * e[1][0]];
if (c[0] * n[0] + c[1] * n[1] + c[2] * n[2] < 0) tri = [tri[0], tri[2], tri[1]];
for (const q of tri) { pos.push(...q.p); col.push(...color, q.a); }
}
};
for (const { d, g } of rooms(p, derived)) {
const { poly, sides } = gapCavity(p, derived, d, g);
const { line: color, wash } = g.light ? lightColors(g.kelvin) : { line: [0, 0, 0], wash: [0, 0, 0] };
const k = GLOW[this.mode] ?? 1; const [s0, s1] = SHADE[this.mode] || SHADE.tag;
const [foot, head] = g.light ? [1, 1] : [s0, s1];   // mit Licht leuchtet der Spalt selbst, zu jeder Tageszeit
const off = (P, n, by = 0.25) => ({ x: P.x + n.x * by, y: P.y + n.y * by });
for (const q of sides) {
const a = off(q.a, q.n); const b = off(q.b, q.n); const h = [q.a, q.b].map((P) => d.ceilingAt.fn(P.x, P.y));
const from = q.wall ? h : q.lo;
if (q.hi[0] - from[0] > 0.1 || q.hi[1] - from[1] > 0.1) quad([[a, from[0], foot], [b, from[1], foot], [b, Math.max(q.hi[1], from[1]), head], [a, Math.max(q.hi[0], from[0]), head]], color, [q.n.x, 0, q.n.y]);
}
for (const tri of poly.length ? triangles(poly) : []) for (const part of d.ceilingAt.split(tri)) for (let i = 1; i < part.length - 1; i++) {
const pts = [part[0], part[i], part[i + 1]].map((c) => [c, hollowTop(derived, d, c) - 0.25, g.light ? foot : s0]);
quad([...pts, pts[2]], color, [0, -1, 0]);
}
for (const { a, b } of gapEdge(derived, d, g)) {
const h = [a, b].map((P) => d.ceilingAt.fn(P.x, P.y) - 0.45); const a1 = { x: a.x + g.n.x * EDGE, y: a.y + g.n.y * EDGE }; const b1 = { x: b.x + g.n.x * EDGE, y: b.y + g.n.y * EDGE };
const [e0, e1] = g.light ? [0.9, 0.2] : [0.22, 0.06];
quad([[a, h[0], e0], [b, h[1], e0], [b1, h[1], e1], [a1, h[0], e1]], color, [0, -1, 0]);
}
if (!g.light) continue;
for (const i of g.edges) {
const [A, B] = d.faces[i]; const wid = d.loop[i].wid; const w = p.walls[wid]; const N = p.nodes[w.a]; const len = Math.hypot(B.x - A.x, B.y - A.y); if (len < 0.5) continue;
const u = { x: (B.x - A.x) / len, y: (B.y - A.y) / len }; const wl = wallLen(p, w) || 1; const dir = { x: (p.nodes[w.b].x - N.x) / wl, y: (p.nodes[w.b].y - N.y) / wl };
const tAt = (P) => (P.x - N.x) * dir.x + (P.y - N.y) * dir.y; const at = (s) => ({ x: A.x + u.x * s, y: A.y + u.y * s });
const ops = Object.values(p.openings).filter((o) => o.wallId === wid && o.kind !== 'niche'); const { open } = wallZ(derived, w);
const t0 = tAt(A); const sign = Math.sign(tAt(B) - t0) || 1;
const cuts = [0, len, ...d.ceilingAt.breaks(A, B), ...ops.flatMap((o) => [o.pos, o.pos + o.width].map((t) => (t - t0) * sign))].filter((s) => s >= 0 && s <= len).sort((a, b) => a - b);
for (let c = 0; c < cuts.length - 1; c++) {
const [sa, sb] = [cuts[c], cuts[c + 1]]; if (sb - sa < 0.2) continue;
const mid = tAt(at((sa + sb) / 2)); const o = ops.find((x) => mid > x.pos && mid < x.pos + x.width);
const low = o ? open + (o.kind === 'window' ? o.sill : 0) + o.height : floorZ(d.room);
const a = off(at(sa), g.n, 0.3); const b = off(at(sb), g.n, 0.3); const h = [at(sa), at(sb)].map((P) => d.ceilingAt.fn(P.x, P.y));
for (let r = 0; r < FALL.length - 1; r++) {
const [[f0, a0], [f1, a1]] = [FALL[r], FALL[r + 1]];
const y = (hh, f) => Math.max(low, hh - f * REACH);
if (h[0] - f0 * REACH <= low && h[1] - f0 * REACH <= low) break;
quad([[a, y(h[0], f1), a1 * k], [b, y(h[1], f1), a1 * k], [b, y(h[1], f0), a0 * k], [a, y(h[0], f0), a0 * k]], wash, [g.n.x, 0, g.n.y]);
}
}
}
}
if (!pos.length) return;
const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
const m = new THREE.Mesh(geo, this.mat); m.renderOrder = 1; m.raycast = () => {}; this.group.add(m);
}
}
