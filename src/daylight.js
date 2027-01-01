import { normPurlins } from './pfetten.js';
import { candela, lumenOf, itemLamps, coneOf, coneCandela, fade } from './lighting.js';
import { pointInPoly } from './geom2d.js';
import { isGlazed } from './model.js';
import { skyPose, skyShares, skyOverWall } from './skylights.js';
import { partsOf, wholeLen } from './dividers.js';
import { stripLamps } from './lichtband.js';
import { gapLamps } from './spalt.js';
import { ort, trichterLampen } from './leibung.js';

const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export const DEFAULT_SITE = { lat: 50, north: 0, month: 6, hour: 14 };
export const DEFAULT_ROOF = { type: 'sattel', pitch: 35, overhang: 40, axis: 'auto', thick: 20, follow: false, wallHeight: null, flatHeight: null };
export const ROOF_TYPES = [['sattel', 'Satteldach'], ['walm', 'Walmdach'], ['pult', 'Pultdach'], ['flach', 'Flachdach']];
export const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export const WORK_PLANE = 85;   // cm: Nutzebene (Tischhöhe) für die Helligkeitswerte

export const normSite = (s) => ({ ...DEFAULT_SITE, ...(s || {}), lat: clamp(Number(s?.lat ?? DEFAULT_SITE.lat) || 0, -66, 66), month: clamp(Math.round(Number(s?.month ?? 6)) || 6, 1, 12), hour: clamp(Number(s?.hour ?? 14), 0, 24), north: Number(s?.north) || 0 });
const heightOr = (v) => (v !== null && v !== undefined && Number.isFinite(Number(v)) ? clamp(Number(v), 20, 1000) : null);
export const normRoof = (r) => ({ ...DEFAULT_ROOF, ...(r || {}), pitch: clamp(Number(r?.pitch ?? 35) || 35, 3, 70), overhang: clamp(Number(r?.overhang ?? 40), 0, 150), follow: !!r?.follow, wallHeight: heightOr(r?.wallHeight), flatHeight: heightOr(r?.flatHeight), purlins: normPurlins(r?.purlins) });

export const dayOfYear = (month) => [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334][clamp(month, 1, 12) - 1] + 21;

export function sunPosition(lat, month, hour) {
const decl = rad(23.44) * Math.sin(rad((360 / 365) * (284 + dayOfYear(month))));
const phi = rad(lat); const w = rad(15 * (hour - 12));
const sinEl = Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(w);
const el = Math.asin(clamp(sinEl, -1, 1));
const cosAz = (Math.sin(decl) - sinEl * Math.sin(phi)) / (Math.cos(el) * Math.cos(phi) || 1e-9);
let az = deg(Math.acos(clamp(cosAz, -1, 1)));
if (w > 0) az = 360 - az;
return { elevation: deg(el), azimuth: az };
}

export function sunDir(pos, north = 0) {
const b = rad(pos.azimuth + north); const e = rad(pos.elevation);
return { x: Math.sin(b) * Math.cos(e), y: Math.sin(e), z: -Math.cos(b) * Math.cos(e) };
}

export function skyLux(elevation) {
const s = Math.sin(rad(Math.max(0, elevation)));
return { direct: elevation <= 0 ? 0 : 90000 * (1 - Math.exp(-s * 8)), diffuse: elevation < -6 ? 0 : 800 + 14000 * s };
}

const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const hex = (c) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
export function skyColor(el) {
const stops = [[-8, [13, 18, 36]], [-1, [52, 56, 92]], [3, [240, 166, 120]], [12, [200, 214, 232]], [40, [190, 220, 250]]];
if (el <= stops[0][0]) return hex(stops[0][1]);
for (let i = 1; i < stops.length; i++) if (el <= stops[i][0]) return hex(mix(stops[i - 1][1], stops[i][1], (el - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0])));
return hex(stops[stops.length - 1][1]);
}

export const fmtHour = (h) => { const m = Math.round(h * 60); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

export function roofFrame(p, roof) {
const ns = Object.values(p.nodes || {}).filter((n) => Object.values(p.walls).some((w) => w.a === n.id || w.b === n.id));
if (ns.length < 3) return null;
let theta = 0;
let best = 0;
for (const w of Object.values(p.walls)) {
if (w.hidden) continue;   // Raumteiler und die Stücke, in die sie Wände teilen, drehen das Dach nicht
const A = p.nodes[w.a]; const B = p.nodes[w.b]; const l = wholeLen(p, w);
if (l > best + 0.01) { best = l; theta = deg(Math.atan2(B.y - A.y, B.x - A.x)); }
}
theta = ((theta % 90) + 90) % 90;   // Rechteckdach: nur Drehung 0..90
const box = (th) => {
const c = Math.cos(rad(th)); const s = Math.sin(rad(th));
let u0 = Infinity; let u1 = -Infinity; let v0 = Infinity; let v1 = -Infinity;
for (const n of ns) { const u = n.x * c + n.y * s; const v = -n.x * s + n.y * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
const cu = (u0 + u1) / 2; const cv = (v0 + v1) / 2;
return { theta: th, cx: cu * c - cv * s, cy: cu * s + cv * c, a: (u1 - u0) / 2, b: (v1 - v0) / 2 };
};
if (roof.axis !== 'auto' && roof.axis != null) {   // gewählte Richtung: die nächstgelegene der vier Lagen
const off = (th) => Math.abs(((th - Number(roof.axis) + 540) % 360) - 180);
return box([0, 90, 180, 270].map((k) => theta + k).sort((x, y) => off(x) - off(y))[0] % 360);
}
let f = box(theta);
if (f.b > f.a) f = box(theta + 90);   // First immer entlang der langen Seite
return f;
}

export const roofToPlan = (f, u, v) => {
const c = Math.cos(rad(f.theta)); const s = Math.sin(rad(f.theta));
return { x: f.cx + u * c - v * s, y: f.cy + u * s + v * c };
};

export function roofFaces(frame, roofIn) {
const roof = normRoof(roofIn);
const { a: a0, b: b0 } = frame; const ov = roof.overhang; const t = Math.tan(rad(roof.pitch));
const A = a0 + ov; const B = b0 + ov; const he = -ov * t;
const top = []; const gables = [];
if (roof.type === 'flach') {
const th = roof.thick;
top.push([{ u: -A, v: -B, h: th }, { u: A, v: -B, h: th }, { u: A, v: B, h: th }, { u: -A, v: B, h: th }]);
for (const [p, q] of [[[-A, -B], [A, -B]], [[A, -B], [A, B]], [[A, B], [-A, B]], [[-A, B], [-A, -B]]]) gables.push([{ u: p[0], v: p[1], h: 0 }, { u: q[0], v: q[1], h: 0 }, { u: q[0], v: q[1], h: th }, { u: p[0], v: p[1], h: th }]);
return { top, gables, flat: true };
}
if (roof.type === 'pult') {
const hi = he + 2 * B * t;
top.push([{ u: -A, v: -B, h: he }, { u: A, v: -B, h: he }, { u: A, v: B, h: hi }, { u: -A, v: B, h: hi }]);
for (const u of [-a0, a0]) gables.push([{ u, v: -b0, h: 0 }, { u, v: b0, h: 0 }, { u, v: b0, h: 2 * b0 * t }]);
return { top, gables };
}
const hr = b0 * t;
if (roof.type === 'walm') {
const r = Math.max(0, a0 - b0);
top.push([{ u: -A, v: -B, h: he }, { u: A, v: -B, h: he }, { u: r, v: 0, h: hr }, { u: -r, v: 0, h: hr }]);
top.push([{ u: A, v: B, h: he }, { u: -A, v: B, h: he }, { u: -r, v: 0, h: hr }, { u: r, v: 0, h: hr }]);
top.push([{ u: A, v: -B, h: he }, { u: A, v: B, h: he }, { u: r, v: 0, h: hr }]);
top.push([{ u: -A, v: B, h: he }, { u: -A, v: -B, h: he }, { u: -r, v: 0, h: hr }]);
return { top, gables };
}
top.push([{ u: -A, v: -B, h: he }, { u: A, v: -B, h: he }, { u: A, v: 0, h: hr }, { u: -A, v: 0, h: hr }]);
top.push([{ u: A, v: B, h: he }, { u: -A, v: B, h: he }, { u: -A, v: 0, h: hr }, { u: A, v: 0, h: hr }]);
for (const u of [-a0, a0]) gables.push([{ u, v: -b0, h: 0 }, { u, v: b0, h: 0 }, { u, v: 0, h: hr }]);
return { top, gables };
}

export function facePlane(f) {
const [p0, p1, p2] = f;
const det = (p1.u - p0.u) * (p2.v - p0.v) - (p2.u - p0.u) * (p1.v - p0.v);
if (Math.abs(det) < 1e-9) return () => p0.h;
const gu = ((p1.h - p0.h) * (p2.v - p0.v) - (p2.h - p0.h) * (p1.v - p0.v)) / det;
const gv = ((p2.h - p0.h) * (p1.u - p0.u) - (p1.h - p0.h) * (p2.u - p0.u)) / det;
return (u, v) => p0.h + gu * (u - p0.u) + gv * (v - p0.v);
}

export function roofHeightAt(faces, u, v) {
for (const f of faces.top) if (pointInPoly({ x: u, y: v }, f.map((q) => ({ x: q.u, y: q.v })))) return facePlane(f)(u, v);
return null;
}

const RECT_DIV = 4;   // Unterteilung einer Fensterfläche je Richtung

export function daylightApertures(p, derived, d) {
const out = [];
const room = d.room;
for (const o of Object.values(p.openings || {})) {
if (!isGlazed(o) || !room.wallIds.includes(o.wallId)) continue;
const w = p.walls[o.wallId]; const A = p.nodes[w.a]; const B = p.nodes[w.b];
if (!A || !B) continue;
const len = Math.hypot(B.x - A.x, B.y - A.y) || 1;
const tx = (B.x - A.x) / len; const ty = (B.y - A.y) / len;
let nx = -ty; let ny = tx;   // Normale: aus dem Raum heraus
const mid = { x: A.x + tx * (o.pos + o.width / 2), y: A.y + ty * (o.pos + o.width / 2) };
if (pointInPoly({ x: mid.x + nx * 20, y: mid.y + ny * 20 }, d.inner)) { nx = -nx; ny = -ny; }
const base = (derived.rooms[d.room.id] ? room.floor?.z || 0 : 0);
const g = derived.leibungen?.[o.id]; if (g && g.rid !== d.room.id) continue; const tief = g && ort(g, g.pos + g.W / 2, g.D);   // Trichter: Glas weit außen, die Leibung begrenzt den Blick
out.push({ kind: 'window', c: { x: (tief || mid).x, y: base + o.sill + o.height / 2, z: (tief || mid).y }, n: { x: nx, y: 0, z: ny }, ax: { x: tx, y: 0, z: ty }, ay: { x: 0, y: 1, z: 0 }, w: o.width, h: o.height, ...(g ? { tor: { tief: g.D, links: -g.W / 2 - g.sl, rechts: g.W / 2 + g.sr, unten: -o.height / 2, oben: g.hi - g.sill - o.height / 2 } } : {}) });
}
for (const sk of Object.values(p.skylights || {})) {
const share = skyShares(derived, sk).get(d.room.id); if (!share) continue;   // über einer Stufe fällt das Licht in beide Räume
const o = skyPose(d, sk);
const part = share < 0.999 && skyOverWall(p, derived, sk) ? share : 1;   // eine Wand bis zum Dach teilt das Fenster
out.push({ id: sk.id, part, kind: 'sky', c: { x: sk.x, y: o.y, z: sk.y }, n: o.ay, ax: o.ax, ay: o.az, w: sk.w, h: sk.l });
}
return out;
}

const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;

function durchsTor(ap, q, v) {
const t = ap.tor; if (!t) return true; const n = dot(v, ap.n); if (n <= t.tief) return true;   // Punkt selbst in der Leibung
const k = t.tief / n; const x = { x: q.x - v.x * k - ap.c.x, y: q.y - v.y * k - ap.c.y, z: q.z - v.z * k - ap.c.z }; const a = dot(x, ap.ax); const b = x.y;
return a >= t.links && a <= t.rechts && b >= t.unten && b <= t.oben;
}

const LINE_PARTS = 8;    // Punkte, in die eine Lichtlinie zerlegt wird
const CEILING_BACK = 0.7;   // Anteil, den eine helle Decke von nach oben gerichtetem Licht zurückwirft

export function roomLamps(p, derived, d, heightAt) {
const out = [];
for (const it of Object.values(p.items || {})) {
if (!it.light || it.on === false || !pointInPoly(it, d.inner)) continue;
const base = heightAt ? heightAt(it) : 0; const src = itemLamps(it, base, it.kipp ? d.ceilingAt.faceAt(it) : null);
if (src[0].legacy) { out.push({ id: it.id, x: it.x, y: it.y0 > 200 ? Math.max(20, base + it.y0 + it.h * 0.5 - 8) : base + it.y0 + it.h + 5, z: it.y, lumen: lumenOf(it) }); continue; }
for (const s of src) {
const n = s.art === 'linie' ? LINE_PARTS : 1;
for (let i = 0; i < n; i++) {
const k = n > 1 ? ((i + 0.5) / n) * 2 - 1 : 0; const l = { id: it.id, x: s.x + s.half[0] * k, y: s.y, z: s.z + s.half[1] * k, lumen: s.lumen / n };
if (s.art === 'rund') out.push(l);
else if (s.dir[1] > 0) out.push({ ...l, y: Math.max(l.y, d.ceilingAt.fn(l.x, l.z)), dir: [0, -1, 0], cd: (l.lumen * CEILING_BACK) / Math.PI });
else { const cone = coneOf(s.strahl); out.push({ ...l, dir: s.dir, ...cone, cd: coneCandela(l.lumen, cone) }); }
}
}
}
for (const s of [...stripLamps(p, derived), ...gapLamps(p, derived)]) {   // Lichtbänder und Licht im Spalt: das Stück zählt in dem Raum, in dem seine Mitte liegt
if (s.rid !== d.room.id) continue; const cone = coneOf(s.strahl); const lumen = s.lumen / LINE_PARTS;
for (let i = 0; i < LINE_PARTS; i++) { const k = ((i + 0.5) / LINE_PARTS) * 2 - 1; out.push({ id: s.id, x: s.x + s.half[0] * k, y: s.y + s.half[2] * k, z: s.z + s.half[1] * k, lumen, dir: s.dir, ...cone, cd: coneCandela(lumen, cone) }); }
}
for (const s of trichterLampen(derived)) if (s.rid === d.room.id) { const cone = coneOf(s.strahl); out.push({ id: s.id, x: s.x, y: s.y, z: s.z, lumen: s.lumen, dir: s.dir, ...cone, cd: coneCandela(s.lumen, cone) }); }   // Spot über der Fensterbank
for (const e of Object.values(p.elec || {})) {
if (e.on === false || !/^lamp/.test(e.kind || '')) continue;
if (e.kind === 'lampCeiling' && pointInPoly(e, d.inner)) out.push({ id: e.id, x: e.x, y: Math.max(40, d.ceilingAt.fn(e.x, e.y) - 14), z: e.y, lumen: lumenOf(e) });
}
return out;
}
function towards(l, dx, dy, dz, dd) {
if (!l.dir) return candela(l.lumen);
const c = (l.dir[0] * dx + l.dir[1] * dy + l.dir[2] * dz) / dd;
return l.ci === undefined ? l.cd * Math.max(0, c) : l.cd * fade(l.co, l.ci, c);
}

export function luxAt(pt, lamps, apertures, sun) {
let art = 0;
for (const l of lamps) {
const dx = l.x - pt.x; const dy = l.y - pt.y; const dz = l.z - pt.z;
if (dy <= 0) continue;
const dd = Math.hypot(dx, dy, dz);
art += (towards(l, -dx, -dy, -dz, dd) * dy) / dd / (dd / 100) ** 2;   // I cosθ / d², d in Metern
}
let day = 0;
const sl = skyLux(sun.elevation);
const Lz = (9 * sl.diffuse) / (7 * Math.PI);
for (const ap of apertures) {
const area = (ap.w / 100) * (ap.h / 100) * (ap.part ?? 1) * 0.7 * 0.8 / (RECT_DIV * RECT_DIV);
for (let i = 0; i < RECT_DIV; i++) for (let j = 0; j < RECT_DIV; j++) {
const su = ((i + 0.5) / RECT_DIV - 0.5) * ap.w; const sv = ((j + 0.5) / RECT_DIV - 0.5) * ap.h;
const q = { x: ap.c.x + ap.ax.x * su + ap.ay.x * sv, y: ap.c.y + ap.ax.y * su + ap.ay.y * sv, z: ap.c.z + ap.ax.z * su + ap.ay.z * sv };
const v = { x: q.x - pt.x, y: q.y - pt.y, z: q.z - pt.z };
const dd = Math.hypot(v.x, v.y, v.z) || 1;
const u = { x: v.x / dd, y: v.y / dd, z: v.z / dd };
const cosW = dot(u, ap.n); if (cosW <= 0) continue;   // Fenster von hinten
if (!durchsTor(ap, q, v)) continue;
const cosP = u.y; if (cosP <= 0) continue;            // Quelle unter der Nutzebene: kein Licht auf die Oberseite
const lum = (Lz * (1 + 2 * u.y)) / 3;   // Himmelshelligkeit in Blickrichtung durch das Fenster (CIE bedeckt)
day += (lum * area * cosW * cosP) / (dd / 100) ** 2;
}
if (sun.elevation > 0 && sl.direct > 0) {
const s = sun.dir; const cn = dot(s, ap.n);
if (cn > 0.02) {
const tt = dot({ x: ap.c.x - pt.x, y: ap.c.y - pt.y, z: ap.c.z - pt.z }, ap.n) / cn;
if (tt > 0) {
const hit = { x: pt.x + s.x * tt - ap.c.x, y: pt.y + s.y * tt - ap.c.y, z: pt.z + s.z * tt - ap.c.z };
if (Math.abs(dot(hit, ap.ax)) <= ap.w / 2 && Math.abs(dot(hit, ap.ay)) <= ap.h / 2 && durchsTor(ap, { x: pt.x + s.x * tt, y: pt.y + s.y * tt, z: pt.z + s.z * tt }, { x: s.x * tt, y: s.y * tt, z: s.z * tt })) day += sl.direct * s.y * 0.7 * 0.8;
}
}
}
}
return { art, day, total: (art + day) * 1.25 };
}

export function luxMap(p, derived, roomId, sun, { step = 25, heightAt = null, over = [roomId] } = {}) {
const d = derived.rooms[roomId]; if (!d) return null;
const polys = over.map((id) => derived.rooms[id].inner);
const xs = polys.flat().map((q) => q.x); const ys = polys.flat().map((q) => q.y);
const x0 = Math.min(...xs); const y0 = Math.min(...ys); const x1 = Math.max(...xs); const y1 = Math.max(...ys);
const nx = Math.max(1, Math.ceil((x1 - x0) / step)); const ny = Math.max(1, Math.ceil((y1 - y0) / step));
const floor = d.room.floor?.z || 0;
const all = partsOf(p, derived, roomId);   // Licht aus den anderen Teilen des Raums zählt mit
const lamps = all.flatMap((q) => roomLamps(p, derived, q, heightAt)); const aps = all.flatMap((q) => daylightApertures(p, derived, q)).filter((a, i, list) => !a.id || list.findIndex((b) => b.id === a.id) === i);   // ein Fenster über zwei Teilen zählt einmal
const vals = new Float32Array(nx * ny).fill(NaN); const dayV = new Float32Array(nx * ny).fill(NaN);
let sum = 0; let n = 0; let min = Infinity; let max = 0; let dsum = 0; let good = 0;
for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
const x = x0 + (i + 0.5) * step; const z = y0 + (j + 0.5) * step;
if (!polys.some((q) => pointInPoly({ x, y: z }, q))) continue;
const r = luxAt({ x, y: floor + WORK_PLANE, z }, lamps, aps, sun);
vals[j * nx + i] = r.total; dayV[j * nx + i] = r.day * 1.25;
sum += r.total; dsum += r.day * 1.25; n++; min = Math.min(min, r.total); max = Math.max(max, r.total); if (r.total >= 200) good++;
}
return { x0, y0, step, nx, ny, vals, dayV, stats: { mean: n ? sum / n : 0, dayMean: n ? dsum / n : 0, min: n ? min : 0, max, share200: n ? good / n : 0, cells: n, lamps: new Set(lamps.map((l) => l.id)).size, apertures: aps.length, lumen: lamps.reduce((t, l) => t + l.lumen, 0) } };
}

export function windowRatio(p, derived, d) {
let a = 0; const all = partsOf(p, derived, d.room.id); const area = all.reduce((s, q) => s + q.area, 0);   // Teile eines Raums zusammen
for (const o of Object.values(p.openings || {})) if (isGlazed(o) && all.some((q) => q.room.wallIds.includes(o.wallId))) a += (o.width * o.height) / 1e4;
for (const sk of Object.values(p.skylights || {})) { const share = skyShares(derived, sk); a += (all.reduce((s, q) => s + (share.get(q.room.id) || 0), 0) * sk.w * sk.l) / 1e4; }   // über zwei Räumen anteilig
return { glass: a, ratio: area ? a / area : 0 };
}

export function luxColor(v) {
if (!(v > 0)) return [20, 24, 60];
const t = clamp((Math.log10(v) - Math.log10(5)) / (Math.log10(2000) - Math.log10(5)), 0, 1);
const stops = [[0, [25, 30, 90]], [0.25, [30, 120, 200]], [0.45, [40, 180, 120]], [0.65, [240, 220, 60]], [0.85, [245, 140, 40]], [1, [255, 250, 235]]];
for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) return mix(stops[i - 1][1], stops[i][1], (t - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]));
return stops[stops.length - 1][1];
}
