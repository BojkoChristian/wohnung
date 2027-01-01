import { normRoof, roofFrame } from './daylight.js';
import { Ceiling } from './ceiling.js';
import { halfOf } from './dividers.js';
import { purlinLayout, purlinCap, followWalls, roomJoints } from './pfetten.js';

const MAIN = 1 / 3;       // Anteil der Hauslänge, ab dem eine Außenwand als Traufwand gilt
const FOOT = 20;          // cm: tiefer als so viel über ihrem Boden reicht die Decke eines Raums nie
const FAR = 1e5;

const dot = (a, b) => a.x * b.x + a.y * b.y;
const zOf = (r) => (Number.isFinite(r?.floor?.z) ? r.floor.z : 0);

export function roofBase(p, rooms) {
const rs = Object.values(rooms); return rs.length ? Math.max(...rs.map((d) => zOf(d.room) + (d.room.height || 250))) : (p.meta?.height || 250);
}

export function houseRoof(p, rooms, wallSides) {
const roof = normRoof(p.roof); if (!roof.follow) return null;
const fr = roofFrame(p, roof); const list = Object.values(rooms); if (!fr || !list.length) return null;
const a = (fr.theta * Math.PI) / 180; const u = { x: Math.cos(a), y: Math.sin(a) }; const v = { x: -u.y, y: u.x }; const neg = (q) => ({ x: -q.x, y: -q.y });
const edges = [];   // Außenwände: Innenkante AB, n zeigt in den Raum, th ganze Dicke
for (const d of list) d.loop.forEach((h, i) => { const s = wallSides[h.wid] || {}; if (!(s.L && s.R)) edges.push({ A: d.faces[i][0], B: d.faces[i][1], n: d.lines[i].n, th: 2 * halfOf(p.walls[h.wid]) }); });
const side = (m) => {   // m zeigt von der Seite ins Haus
const w = { x: -m.y, y: m.x }; const at = (q) => dot(q, m);
const ws = edges.flatMap((e) => [dot(e.A, w), dot(e.B, w)]); const need = (Math.max(...ws) - Math.min(...ws)) * MAIN;
const row = edges.filter((e) => dot(e.n, m) > 0.7).map((e) => ({ at: (at(e.A) + at(e.B)) / 2, len: Math.abs(dot(e.A, w) - dot(e.B, w)) })).sort((x, y) => x.at - y.at);
let sum = 0; let e = null; for (const q of row) { sum += q.len; if (sum >= need) { e = q.at; break; } }
const inner = Math.min(...edges.flatMap((q) => [at(q.A), at(q.B)]));
return { m, e: e ?? row[0]?.at ?? inner, inner, outer: Math.min(...edges.flatMap((q) => [q.A, q.B].map((P) => at(P) - (dot(q.n, m) > 0 ? dot(q.n, m) * q.th : 0)))) };
};
const S = [side(v), side(neg(v)), side(u), side(neg(u))];
const flat = roof.type === 'flach'; const tan = flat ? 0 : Math.tan((roof.pitch * Math.PI) / 180);
const H = (flat ? roof.flatHeight : roof.wallHeight) ?? roofBase(p, rooms);
const eaves = flat ? [] : S.slice(0, roof.type === 'pult' ? 1 : roof.type === 'walm' ? 4 : 2);
const mid = { x: 0, y: 0 }; for (const s of S) { mid.x += (s.m.x * s.inner) / 2; mid.y += (s.m.y * s.inner) / 2; }   // Hausmitte
const planes = eaves.map((s) => { const k = s.inner - dot(mid, s.m); return { P: { x: mid.x + s.m.x * k, y: mid.y + s.m.y * k }, n: s.m, tan, base: H - (s.e - s.inner) * tan }; });
const shape = new Ceiling(planes.map((q) => ({ ...q, P: { x: q.P.x - q.n.x * FAR, y: q.P.y - q.n.y * FAR }, base: q.base - FAR * tan })), flat ? H : Infinity);
const [lo, hi, le, ri] = S.map((s) => s.outer - roof.overhang); const at = (x, y) => ({ x: u.x * x + v.x * y, y: u.y * x + v.y * y });
const rect = [at(le, lo), at(-ri, lo), at(-ri, -hi), at(le, -hi)];
const faces = shape.split(rect);
const span = { v, lo: S[0].e, hi: -S[1].e };   // zwischen den Innenseiten der beiden Traufwände
const purlins = purlinLayout({ ...span, planes: planes.slice(0, 2), cap: flat ? H : Infinity, cfg: roof.purlins, bound: followWalls(p, v) });
const joint = purlins.length ? Math.min(...purlins.map((q) => q.z)) : null;
const joints = roomJoints({ ...span, purlins, two: !flat && roof.type !== 'pult', rooms: list });
return { roof, H, t: roof.thick / Math.cos(Math.atan(tan)), shape, planes, faces, rect, eaves: eaves.map(({ m, e }) => ({ m, e })), axis: fr.theta, u, ...span, purlins, joint, joints };
}

export function roofCeiling(R, room) {
const z = zOf(room); const low = z + FOOT;
const beam = room.toPurlin ? purlinCap(R, room) : null;
const cap = room.open ? Infinity : beam !== null ? Math.max(low, beam) : z + room.height;
if (R.roof.type === 'flach') return [[], Math.max(low, Math.min(cap, R.H))];
return [R.planes.map((q) => { const up = Math.max(0, low - q.base) / q.tan; return up ? { ...q, P: { x: q.P.x + q.n.x * up, y: q.P.y + q.n.y * up }, base: q.base + up * q.tan } : q; }), cap];
}

export function clipBy(poly, f) {
const out = [];
for (let i = 0; i < poly.length; i++) {
const a = poly[i]; const b = poly[(i + 1) % poly.length]; const fa = f(a); const fb = f(b);
if (fa >= 0) out.push(a);
if (fa >= 0 !== fb >= 0) { const k = fa / (fa - fb); out.push({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }); }
}
return out;
}
const area2 = (q) => q.reduce((s, a, i) => { const b = q[(i + 1) % q.length]; return s + a.x * b.y - b.x * a.y; }, 0);
export function subtractConvex(poly, hole) {
const s = Math.sign(area2(hole)) || 1; const out = []; let rest = poly;
for (let i = 0; i < hole.length && rest.length >= 3; i++) {
const a = hole[i]; const b = hole[(i + 1) % hole.length]; const l = Math.hypot(b.x - a.x, b.y - a.y); if (l < 1e-6) continue;
const f = (q) => (s * ((b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x))) / l;   // > 0: innen
const off = clipBy(rest, (q) => -f(q)); if (off.length >= 3 && Math.abs(area2(off)) > 0.01) out.push(off);
rest = clipBy(rest, f);
}
return rest.length >= 3 && Math.abs(area2(rest)) > 0.01 ? out : [poly];
}
