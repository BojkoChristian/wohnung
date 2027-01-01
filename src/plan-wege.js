import { roomAt, floorZ, wallZ } from './rooms.js';
import { itemPolys, itemSolid } from './collision.js';
import { tueren } from './aufschlag.js';
import { surfaceOffset, itemFloor, itemBase, STEP_MAX, isWalk } from './levels.js';
import { lowPurlins } from './pfetten.js';
import { linked } from './dividers.js';
import { OPENING_NAMES, openingType } from './model.js';
import { isNiche } from './nische.js';
import { pointInPoly } from './geom2d.js';
import { artVon, istBeweglich, istDoppelbett } from './moebel-art.js';
import { schutzHinweise } from './plan-schutz.js';
import { wallGeo, box, DIR_DE } from './plan-ref.js';


export const RICHTWERTE = {
weg: 60,          // Breite eines Wegs zwischen Türen, Durchgängen und Treppen
gebueckt: 150,    // darunter geht man nicht mehr, bis 190 gebückt
kopf: 190,        // was höher hängt, stört nicht
davor: {
schrank: { knapp: 50, gut: 80, anteil: 0.6 }, kommode: { knapp: 45, gut: 75, anteil: 0.6 }, garderobe: { knapp: 50, gut: 75, anteil: 0.6 },
kueche: { knapp: 60, gut: 95, anteil: 0.6 }, geraet: { knapp: 50, gut: 80, anteil: 0.8 },
wc: { knapp: 45, gut: 60, anteil: 0.9 }, waschtisch: { knapp: 45, gut: 65, anteil: 0.6 }, schreibtisch: { knapp: 50, gut: 80, anteil: 0.4 },
regal: { gut: 65, anteil: 0.6 }, sofa: { gut: 80, anteil: 0.6 }, tvboard: { gut: 90, anteil: 0.6 }, dusche: { gut: 60, anteil: 0.5 },
sessel: { gut: 50, anteil: 0.8 }, standspiegel: { gut: 80, anteil: 0.8 }, konsole: { gut: 60, anteil: 0.6 }, bank: { gut: 60, anteil: 0.6 }, moebel: { gut: 50, anteil: 0.6 },
},
dusche: { tief: 120, breite: 90, nah: 75, eingang: 55 },   // Duschfläche vor der Armatur: höchste Tiefe, Breite ohne Wände, Wände so nah (ab Mitte) begrenzen sie; Platz davor (nur Platzsuche)
feuer: { moebel: 80, teppich: 50, seite: 20 },      // vor der Feuerraumtür: Abstand für Brennbares, seitlich über die Tür hinaus
wannenseite: { knapp: 45, gut: 65, anteil: 0.6 },   // Einstieg in die Badewanne: mindestens eine lange Seite
bettseite: { knapp: 45, gut: 60, anteil: 0.4 },     // neben dem Bett: eine lange Seite, beim Doppelbett beide
tischseite: { knapp: 45, gut: 70, anteil: 0.6 },    // am Esstisch: mindestens eine lange Seite
};
const W = RICHTWERTE;
const CELL = 5;
const r0 = (v) => Math.round(v);
const deg = (it) => ((it.rot || 0) * Math.PI) / 180;

const imWeg = (it) => {
const z = itemSolid(it); if (!z || istBeweglich(it)) return false;
return z.z0 < W.kopf && z.z1 > STEP_MAX;
};
const wandStueck = (g, t0, t1, h = g.half) => [[t0, h], [t1, h], [t1, -h], [t0, -h]].map(([t, n]) => ({ x: g.A.x + g.u.x * t + g.n.x * n, y: g.A.y + g.u.y * t + g.n.y * n }));
const niedrig = (d, w) => w.height > 0 && w.height <= Math.max(0, wallZ(d, w).open) + STEP_MAX;
export const begehbar = (o) => !isNiche(o) && o.kind !== 'window';

export function hindernisse(p, d, { ohne = null, moebel = true } = {}) {
const out = [];
for (const w of Object.values(p.walls)) {
if (w.hidden || (w.z0 || 0) >= W.kopf || niedrig(d, w)) continue; const g = wallGeo(p, w); let at = -g.half;
for (const o of Object.values(p.openings).filter((q) => q.wallId === w.id && begehbar(q)).sort((a, b) => a.pos - b.pos)) { if (o.pos - at > 0.5) out.push({ poly: wandStueck(g, at, o.pos), wall: w }); at = o.pos + o.width; }
if (g.len + g.half - at > 0.5) out.push({ poly: wandStueck(g, at, g.len + g.half), wall: w });
}
if (moebel) for (const it of Object.values(p.items)) if (!ohne?.has(it.id) && imWeg(it)) for (const poly of itemPolys(it, true)) out.push({ poly, item: it });
return out;
}

function fuelle(k, poly, fn) {
const b = box(poly); const j0 = Math.max(0, Math.floor((b.y0 - k.y0) / CELL)); const j1 = Math.min(k.ny - 1, Math.ceil((b.y1 - k.y0) / CELL));
for (let j = j0; j <= j1; j++) {
const y = k.y0 + (j + 0.5) * CELL; const xs = [];
for (let i = 0; i < poly.length; i++) { const a = poly[i]; const c = poly[(i + 1) % poly.length]; if ((a.y > y) !== (c.y > y)) xs.push(a.x + ((c.x - a.x) * (y - a.y)) / (c.y - a.y)); }
xs.sort((a, c) => a - c);
for (let q = 0; q + 1 < xs.length; q += 2) { const i1 = Math.min(k.nx - 1, Math.ceil((xs[q + 1] - k.x0) / CELL - 0.5) - 1); for (let i = Math.max(0, Math.ceil((xs[q] - k.x0) / CELL - 0.5)); i <= i1; i++) fn(j * k.nx + i); }
}
}
export const zelle = (k, P) => { const i = Math.floor((P.x - k.x0) / CELL); const j = Math.floor((P.y - k.y0) / CELL); return i < 0 || j < 0 || i >= k.nx || j >= k.ny ? -1 : j * k.nx + i; };
export const punkt = (k, c) => ({ x: k.x0 + ((c % k.nx) + 0.5) * CELL, y: k.y0 + (Math.floor(c / k.nx) + 0.5) * CELL });

function abstaende(nx, ny, zu) {
const INF = 1e9; const g = new Float64Array(nx * ny); const out = new Float32Array(nx * ny);
for (let i = 0; i < nx; i++) {
let v = 1e4; for (let j = 0; j < ny; j++) { v = zu[j * nx + i] ? 0 : v + 1; g[j * nx + i] = v; }
v = 1e4; for (let j = ny - 1; j >= 0; j--) { v = zu[j * nx + i] ? 0 : v + 1; if (v < g[j * nx + i]) g[j * nx + i] = v; }
}
const s = new Int32Array(nx); const t = new Float64Array(nx + 1);
for (let j = 0; j < ny; j++) {
const f = j * nx; let q = 0; s[0] = 0; t[0] = -INF; t[1] = INF;
for (let i = 1; i < nx; i++) {
const a = g[f + i] ** 2 + i * i; let x;
for (;;) { const u = s[q]; x = (a - g[f + u] ** 2 - u * u) / (2 * (i - u)); if (x <= t[q] && q > 0) q--; else break; }
q++; s[q] = i; t[q] = x; t[q + 1] = INF;
}
q = 0; for (let i = 0; i < nx; i++) { while (t[q + 1] < i) q++; out[f + i] = Math.min(1e4, Math.sqrt((i - s[q]) ** 2 + g[f + s[q]] ** 2)) * CELL; }
}
return out;
}

const gruppen = (p, d) => (d.wegGruppen ||= linked(p, d, () => true, (w) => w.hidden || niedrig(d, w)));

export function wegeKarte(p, d, rid, { ohne = null, moebel = true } = {}) {
const rids = gruppen(p, d).get(rid) || [rid]; const b = box(rids.flatMap((q) => d.rooms[q].center)); const RAND = 90;
const k = { rids, x0: b.x0 - RAND, y0: b.y0 - RAND }; k.nx = Math.ceil((b.x1 - b.x0 + 2 * RAND) / CELL); k.ny = Math.ceil((b.y1 - b.y0 + 2 * RAND) / CELL);
const N = k.nx * k.ny; const innen = new Uint8Array(N); const zu = new Uint8Array(N); const wer = new Int16Array(N); const boden = new Float32Array(N); const raum = new Int8Array(N).fill(-1);
const inGruppe = (w) => Object.values(d.wallSides[w.id] || {}).filter((r) => rids.includes(r));
for (const w of Object.values(p.walls)) if (!w.hidden && niedrig(d, w) && inGruppe(w).length) { const g = wallGeo(p, w); const z = wallZ(d, w).open; fuelle(k, wandStueck(g, 0, g.len), (c) => { innen[c] = 1; boden[c] = z; }); }
rids.forEach((q, i) => { const z = floorZ(d.rooms[q].room); fuelle(k, d.rooms[q].inner, (c) => { innen[c] = 1; boden[c] = z; raum[c] = i; }); });
k.tore = [];
for (const o of Object.values(p.openings)) {
const w = p.walls[o.wallId]; if (!w || !begehbar(o)) continue; const da = inGruppe(w); if (!da.length) continue;
const g = wallGeo(p, w); const z = wallZ(d, w).open; const s = d.wallSides[w.id]; const beide = da.length > 1; const seite = beide ? 0 : rids.includes(s.L) ? -1 : 1;   // Stück auf der anderen Seite der Wand
const quer = (n0, n1) => [[o.pos, n0], [o.pos + o.width, n0], [o.pos + o.width, n1], [o.pos, n1]].map(([t, n]) => ({ x: g.A.x + g.u.x * t + g.n.x * n, y: g.A.y + g.u.y * t + g.n.y * n }));
fuelle(k, quer(-g.half - (seite < 0 ? 60 : 1), g.half + (seite > 0 ? 60 : 1)), (c) => { if (!innen[c]) { innen[c] = 1; boden[c] = z; } });
if (beide) continue;
const zellen = []; for (let t = o.pos + 2.5; t < o.pos + o.width; t += CELL) { const c = zelle(k, { x: g.A.x + g.u.x * t, y: g.A.y + g.u.y * t }); if (c >= 0 && !zellen.includes(c)) zellen.push(c); }
const anders = s.L && s.R ? (rids.includes(s.L) ? s.R : s.L) : null;
k.tore.push({ id: o.id, rid: da[0], zellen, name: `${OPENING_NAMES[openingType(o)]} ${o.id}${anders ? ` (${p.rooms[anders].name})` : ''}` });
}
for (const it of Object.values(p.items)) if (isWalk(it) && !ohne?.has(it.id)) for (const poly of itemPolys(it)) { const z = itemFloor(d, it, p); fuelle(k, poly, (c) => { if (!innen[c]) return; const P = punkt(k, c); const o = surfaceOffset(it, P.x, P.y); if (o !== null && z + o > boden[c]) boden[c] = z + o; }); }
const fn = rids.map((q) => d.rooms[q].ceilingAt.fn);
for (let c = 0; c < N; c++) {
if (!innen[c]) { zu[c] = 1; continue; }
if ((innen[c + 1] && Math.abs(boden[c] - boden[c + 1]) > STEP_MAX) || (innen[c + k.nx] && Math.abs(boden[c] - boden[c + k.nx]) > STEP_MAX)) zu[c] = 1;
if (raum[c] >= 0) { const P = punkt(k, c); if (fn[raum[c]](P.x, P.y) - boden[c] < W.gebueckt) zu[c] = 1; }
}
for (const q of lowPurlins(p)) if (rids.includes(q.room) && q.clear < W.gebueckt) fuelle(k, q.poly, (c) => { zu[c] = 1; });
k.hindernisse = hindernisse(p, d, { ohne, moebel }); k.items = [];
for (const h of k.hindernisse) {
if (h.wall) { if (!d.wallSides[h.wall.id]) fuelle(k, h.poly, (c) => { zu[c] = 1; }); continue; }
let nr = 0; fuelle(k, h.poly, (c) => { if (!innen[c]) return; if (!nr) { nr = k.items.indexOf(h.item) + 1 || k.items.push(h.item); } zu[c] = 1; wer[c] = nr; });
}
Object.assign(k, { innen, zu, wer, raum, boden, weit: abstaende(k.nx, k.ny, zu) });
k.ziele = rids.map((q, i) => { let best = -1; for (let c = 0; c < N; c++) if (raum[c] === i && !zu[c] && (best < 0 || k.weit[c] > k.weit[best])) best = c; return best >= 0 && k.weit[best] >= 25 ? { id: q, zellen: [best], name: `in ${p.rooms[q].name}`, raum: true } : null; }).filter(Boolean);
return k;
}

export function zusammen(k, ziele, breite, weit = k.weit) {
const min = (breite + CELL) / 2 - 0.01; const seen = new Int16Array(k.nx * k.ny).fill(-1); const out = ziele.map(() => -1); const stack = [];
ziele.forEach((z, n) => {
for (const s of z.zellen) {
if (weit[s] < min) continue; if (seen[s] >= 0) { if (out[n] < 0) out[n] = seen[s]; continue; }
seen[s] = n; stack.push(s); if (out[n] < 0) out[n] = n;
while (stack.length) { const c = stack.pop(); for (const q of [c - 1, c + 1, c - k.nx, c + k.nx]) if (seen[q] < 0 && weit[q] >= min) { seen[q] = n; stack.push(q); } }
}
});
return out;
}

function engstellen(k, ziele) {
const N = k.nx * k.ny; const up = new Int32Array(N + ziele.length).map((_, i) => i); const find = (i) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
const zu = new Map(); ziele.forEach((z, n) => zu.set(N + n, [n])); const von = new Map(); ziele.forEach((z, n) => z.zellen.forEach((c) => von.set(c, [...(von.get(c) || []), n])));
const eimer = []; for (let c = 0; c < N; c++) if (!k.zu[c]) { const e = Math.round(Math.min(300, k.weit[c])); (eimer[e] ||= []).push(c); }
const an = new Uint8Array(N); const out = [];
const eins = (a, b, c) => {
const x = find(a); const y = find(b); if (x === y) return; const X = zu.get(x); const Y = zu.get(y); up[y] = x; zu.delete(y);
if (X && Y) out.push({ a: X, b: Y, c, breit: 2 * k.weit[c] - CELL }); if (X || Y) zu.set(x, [...(X || []), ...(Y || [])]);
};
for (let e = eimer.length - 1; e >= 1; e--) for (const c of eimer[e] || []) { an[c] = 1; for (const n of von.get(c) || []) eins(N + n, c, c); for (const q of [c - 1, c + 1, c - k.nx, c + k.nx]) if (an[q]) eins(c, q, c); }
return { stellen: out, teile: [...zu.values()] };
}

function naechster(poly, P) {
let best = null; if (pointInPoly(P, poly)) return { d: 0, Q: P };
for (let i = 0; i < poly.length; i++) { const a = poly[i]; const b = poly[(i + 1) % poly.length]; const ex = b.x - a.x; const ey = b.y - a.y; const t = Math.max(0, Math.min(1, ((P.x - a.x) * ex + (P.y - a.y) * ey) / (ex * ex + ey * ey || 1))); const Q = { x: a.x + ex * t, y: a.y + ey * t }; const v = Math.hypot(P.x - Q.x, P.y - Q.y); if (!best || v < best.d) best = { d: v, Q }; }
return best;
}
function messen(liste, P) {
const nah = liste.map((h) => ({ h, ...naechster(h.poly, P) })).filter((q) => q.d < 60).sort((a, b) => a.d - b.d); const a = nah[0]; if (!a) return null;
const u = { x: P.x - a.Q.x, y: P.y - a.Q.y }; const b = nah.find((q) => q.h !== a.h && (q.Q.x - P.x) * u.x + (q.Q.y - P.y) * u.y > 0.35 * q.d * a.d); if (!b) return { breit: 2 * a.d, a: a.h, b: null };
let Q = b.Q; let v = Infinity; for (let i = 0; i < 6; i++) { const x = naechster(a.h.poly, Q); const y = naechster(b.h.poly, x.Q); Q = y.Q; v = y.d; }
return { breit: v, a: a.h, b: b.h };
}

const SEITEN = { vorn: [0, 1], hinten: [0, -1], rechts: [1, 0], links: [-1, 0] };
export function streifen(it, seite, tief, rand = 0) {
const [lx, ly] = SEITEN[seite]; const c = Math.cos(deg(it)); const s = Math.sin(deg(it)); const quer = (lx ? it.d : it.w) / 2 - rand; const weg = (lx ? it.w : it.d) / 2;
return [[-quer, weg], [quer, weg], [quer, weg + tief], [-quer, weg + tief]].map(([t, n]) => { const x = lx ? lx * n : t; const y = lx ? t : ly * n; return { x: it.x + x * c - y * s, y: it.y + x * s + y * c }; });
}
export function himmel(it, seite) {
const [lx, ly] = SEITEN[seite]; const c = Math.cos(deg(it)); const s = Math.sin(deg(it)); const x = lx * c - ly * s; const y = lx * s + ly * c;
return Math.abs(x) > Math.abs(y) ? (x > 0 ? 'east' : 'west') : y > 0 ? 'south' : 'north';
}
export function platzVor(p, d, it, seite, liste, { anteil = 0.6, bis = 200 } = {}) {
const A = streifen(it, seite, bis); const len = Math.hypot(A[1].x - A[0].x, A[1].y - A[0].y); const n = Math.max(3, Math.round(len / CELL));
const u = { x: (A[1].x - A[0].x) / len, y: (A[1].y - A[0].y) / len }; const v = { x: (A[3].x - A[0].x) / bis, y: (A[3].y - A[0].y) / bis };
const b = box(A); const nah = liste.filter((h) => { if (h.item && (h.item.id === it.id || h.item.y0 >= (it.y0 || 0) + it.h)) return false; const q = box(h.poly); return q.x0 < b.x1 && q.x1 > b.x0 && q.y0 < b.y1 && q.y1 > b.y0; });
const lokal = nah.map((h) => ({ h, pts: h.poly.map((q) => ({ t: (q.x - A[0].x) * u.x + (q.y - A[0].y) * u.y, n: (q.x - A[0].x) * v.x + (q.y - A[0].y) * v.y })) }));
const tiefe = Array.from({ length: n }, (_, i) => {
const t = (len * (i + 0.5)) / n; let best = { tief: bis, h: null };
for (const { h, pts } of lokal) { let lo = Infinity; let hi = -Infinity; for (let j = 0; j < pts.length; j++) { const a = pts[j]; const c = pts[(j + 1) % pts.length]; if ((a.t > t) !== (c.t > t)) { const m = a.n + ((c.n - a.n) * (t - a.t)) / (c.t - a.t); lo = Math.min(lo, m); hi = Math.max(hi, m); } } if (hi > 1 && lo < best.tief) best = { tief: Math.max(0, lo), h }; }
return best;
});
const rid = roomAt(d, { x: A[0].x + u.x * len / 2 + v.x * 10, y: A[0].y + u.y * len / 2 + v.y * 10 }); const z = rid ? floorZ(d.rooms[rid].room) : 0;
if (rid) for (const [i, q] of tiefe.entries()) for (let m = 10; m < q.tief; m += 10) { const P = { x: A[0].x + (u.x * len * (i + 0.5)) / n + v.x * m, y: A[0].y + (u.y * len * (i + 0.5)) / n + v.y * m }; if (d.rooms[rid].ceilingAt.fn(P.x, P.y) - z < W.gebueckt) { tiefe[i] = { tief: m, h: { decke: true } }; break; } }
const L = Math.max(1, Math.ceil(n * anteil)); let best = null;
for (let i = 0; i + L <= n; i++) { const q = tiefe.slice(i, i + L).reduce((m, x) => (x.tief < m.tief ? x : m)); if (!best || q.tief > best.tief) best = q; }
return best;
}

export function benutzung(it) {
const art = artVon(it);
if (art === 'bett') { const lang = it.d >= it.w ? ['links', 'rechts'] : ['vorn', 'hinten']; return { seiten: lang, werte: W.bettseite, alle: istDoppelbett(it) }; }
if (art === 'wanne') return { seiten: it.w >= it.d ? ['vorn', 'hinten'] : ['links', 'rechts'], werte: W.wannenseite, alle: false };
if (art === 'esstisch') return { seiten: it.w >= it.d ? ['vorn', 'hinten'] : ['links', 'rechts'], werte: W.tischseite, alle: false };
if (art === 'schreibtisch') return { seiten: ['vorn', 'hinten'], werte: W.davor.schreibtisch, alle: false };   // sieht von beiden Seiten gleich aus
const werte = W.davor[art]; return werte && !((it.y0 || 0) > 90) ? { seiten: ['vorn'], werte, alle: true } : null;
}

export function enge(p, d) {
const out = []; const name = (h) => (h.item ? `${h.item.id} „${h.item.name}“` : h.wall ? `Wand ${h.wall.id}` : 'der Schräge'); const ort = (rid) => (rid ? ` (${p.rooms[rid].name})` : '');
const alle = hindernisse(p, d); const fertig = new Set();
for (const rid of Object.keys(d.rooms)) {
if (fertig.has(rid)) continue; const k = wegeKarte(p, d, rid); k.rids.forEach((q) => fertig.add(q)); const ziele = [...k.tore, ...k.ziele]; if (ziele.length < 2) continue;
const { stellen, teile } = engstellen(k, ziele); const eins = (n) => ziele[[...n].sort((a, b) => !!ziele[a].raum - !!ziele[b].raum)[0]].name;
for (const s of stellen) {
if (s.breit >= W.weg + CELL) continue; const P = punkt(k, s.c); const m = messen(alle, P); if (!m || m.breit >= W.weg - 1) continue;
const im = [m.a, m.b].filter((h) => h?.item); if (!im.length) continue;   // nur Wände: das ist der Bau
out.push({ key: `eng:${im.map((h) => h.item.id).sort().join(':')}`, ids: im.map((h) => h.item.id), rooms: [roomAt(d, P)].filter(Boolean), amount: W.weg - m.breit,
text: `Eng: zwischen ${name(m.a)} und ${m.b ? name(m.b) : 'der Kante'} bleiben nur ${r0(m.breit)} cm, Weg von ${eins(s.a)} nach ${eins(s.b)} (gut sind ${W.weg})${ort(roomAt(d, P))}` });
}
if (teile.length > 1) {   // ganz zu: nur melden, wenn es ohne die Möbel ginge
const leer = wegeKarte(p, d, rid, { moebel: false }); const frei = zusammen(leer, ziele, 40);
for (const t of teile.slice(1)) {
const von = teile[0]; const da = (l) => new Set(l.filter((n) => !ziele[n].raum).map((n) => ziele[n].rid)); const A = da(von); const B = da(t);
if (A.size && B.size && ![...A].some((q) => B.has(q))) continue;   // Raumteiler mit Schränken verstellt, jeder Teil hat seine eigene Tür: Absicht
if (!t.some((a) => von.some((b) => frei[a] >= 0 && frei[a] === frei[b]))) continue;
const wer = imWegZwischen(k, von.flatMap((n) => ziele[n].zellen), t.flatMap((n) => ziele[n].zellen)); if (!wer.length) continue;
out.push({ key: `zu:${wer.map((q) => q.id).sort().join(':')}`, ids: wer.map((q) => q.id), rooms: [...new Set(wer.map((q) => roomAt(d, q)).filter(Boolean))], amount: 100,
text: `Eng: kein Weg von ${eins(von)} nach ${eins(t)}, dazwischen ${wer.length > 1 ? 'stehen' : 'steht'} ${wer.map((q) => name({ item: q })).join(' und ')}` });
}
}
}
for (const it of Object.values(p.items)) {
const b = benutzung(it); if (!b?.werte.knapp || /eck/i.test(it.name)) continue; const rid = roomAt(d, it); if (!rid) continue;
const q = b.seiten.map((seite) => ({ seite, ...platzVor(p, d, it, seite, alle, b.werte) })); const zu = q.filter((x) => x.tief < b.werte.knapp - 0.5); if (!zu.length || (!b.alle && zu.length < q.length)) continue;
const art = artVon(it); const s = zu.reduce((m, x) => (b.alle ? (x.tief < m.tief ? x : m) : x.tief > m.tief ? x : m)); if (art === 'bett' && !s.h?.item) continue;   // Bett an der Wand ist Absicht
const wo = ['bett', 'esstisch', 'wanne'].includes(art) ? `an der ${{ nord: 'Nord', süd: 'Süd', ost: 'Ost', west: 'West' }[DIR_DE[himmel(it, s.seite)]]}seite von` : 'vor';
out.push({ key: `platz:${it.id}:${b.alle ? s.seite : ''}`, ids: [it.id, ...(s.h?.item ? [s.h.item.id] : [])], rooms: [rid], amount: b.werte.knapp - s.tief,
text: `Eng: ${wo} ${name({ item: it })} ${s.tief < 1 ? 'ist kein Platz' : `bleiben nur ${r0(s.tief)} cm`}${s.h ? `, dort ${s.h.decke ? 'ist die Schräge zu niedrig' : s.h.item ? `steht ${name(s.h)}` : `ist ${name(s.h)}`}` : ''} (gebraucht werden ${b.werte.knapp})${ort(rid)}` });
}
out.push(...schutzHinweise(p, d));
return out.filter((q, i) => out.findIndex((x) => x.key === q.key) === i);
}
function imWegZwischen(k, von, nach) {
const N = k.nx * k.ny; const kosten = new Int32Array(N).fill(1e9); const vor = new Int32Array(N).fill(-1); const ziel = new Set(nach); let jetzt = von.filter((c) => k.innen[c]); let spaeter = []; for (const c of jetzt) kosten[c] = 0;
for (let e = 0; jetzt.length || spaeter.length; e++) {
while (jetzt.length) {
const c = jetzt.pop(); if (kosten[c] !== e) continue;
if (ziel.has(c)) { const da = new Set(); for (let q = c; q >= 0; q = vor[q]) if (k.wer[q]) da.add(k.items[k.wer[q] - 1]); return [...da]; }
for (const q of [c - 1, c + 1, c - k.nx, c + k.nx]) { if (!k.innen[q] || (k.zu[q] && !k.wer[q])) continue; const w = e + (k.wer[q] ? 1 : 0); if (w < kosten[q]) { kosten[q] = w; vor[q] = c; (w === e ? jetzt : spaeter).push(q); } }
}
jetzt = spaeter; spaeter = [];
}
return [];
}
export const istDurchgang = (it) => !!it.leaves && !it.bau && tueren(it).length > 0 && (it.y0 || 0) < 20;
export { itemBase };
