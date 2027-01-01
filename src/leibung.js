import { wallLen } from './model.js';   // Importkreis (rooms, collision -> leibung -> model): nur in Funktionen benutzen
import { wallFace } from './wallspan.js';
import { pointInPoly, polyOverlap, clamp } from './geom2d.js';
import { werkstoff } from './werkstoff-data.js';

export const STANDARD = { depth: 40, splay: 15, top: 8, sill: 'wand' };
export const SPOT = { on: true, lumen: 250, kelvin: 2700 };
export const GRENZEN = { depth: [10, 100], splay: [0, 60], top: [0, 60] };
const RAHMEN = 5;       // cm: Tiefe des Fensterrahmens
const AUSSEN = 1;       // cm: so weit springt das Mauerwerk außen vor den Rahmen
export const BANK_VOR = 1.4;   // cm: so weit steht eine Fensterbank aus Holz oder Stein vor die Wand
const HAUT = 9;         // cm: Mauer des Kastens rund um den Trichter
const STURZ = 3;        // cm: so viel Wand bleibt oben stehen (LINTEL in openings.js)
const ECKE = 3;         // cm: so weit bleibt der Trichter von Raumecke und Nachbaröffnung weg
const r2 = (v) => Math.round(v * 100) / 100;

export const BAENKE = { wand: ['wie die Wand', null], eiche: ['Eiche', 'eiche_natur'], naturstein: ['Naturstein', 'travertin'], weiss: ['weiß', 'lack-weiss'] };
export const bankWerk = (sill) => (BAENKE[sill] ? BAENKE[sill][1] : gueltig(sill) ? sill : null);
const gueltig = (s) => { const [a, b] = String(s || '').split('@'); return !!werkstoff(a) && (b === undefined || /^#[0-9a-f]{6}$/i.test(b)); };
export const bankName = (sill) => (BAENKE[sill] ? BAENKE[sill][0] : werkstoff(String(sill).split('@')[0])?.name || BAENKE.wand[0]);
export const kennt = (sill) => !!BAENKE[sill] || gueltig(sill);

export const hatTrichter = (o) => o?.kind === 'window' && !!o.reveal;
export function angaben(o) {
const r = { ...STANDARD, ...(o.reveal || {}) }; const out = { sill: kennt(r.sill) ? r.sill : 'wand' };
for (const [k, [lo, hi]] of Object.entries(GRENZEN)) out[k] = Number.isFinite(r[k]) ? clamp(r[k], lo, hi) : STANDARD[k];
if (r.spot) out.spot = { ...SPOT, ...r.spot };
return out;
}
export function setzeTrichter(o, ch) {
if (!ch) { delete o.reveal; if (o.kind === 'window') delete o.side; return o; }
const { spot, ...rest } = ch; o.reveal = { ...STANDARD, ...(o.reveal || {}), ...rest };
if (spot === false) delete o.reveal.spot; else if (spot) o.reveal.spot = { ...SPOT, ...(o.reveal.spot || {}), ...(spot === true ? { on: true } : spot) };
const { spot: licht, ...a } = angaben(o); o.reveal = { ...a, ...(licht ? { spot: licht } : {}) };
return o;
}

function dachUeber(derived, d, P) {
if (derived.roof && d?.follows) return derived.roof.shape.fn(P.x, P.y);
const c = d?.ceilingAt; if (!c) return Infinity;
return c.planes.reduce((h, q) => Math.min(h, q.base + ((P.x - q.P.x) * q.n.x + (P.y - q.P.y) * q.n.y) * q.tan), c.cap);
}
const boden = (derived, wid) => { const zs = Object.values(derived.wallSides[wid] || {}).map((r) => derived.rooms[r]?.room.floor?.z || 0); return zs.length ? Math.max(...zs) : 0; };

function rechne(p, derived, o) {
const w = p.walls[o.wallId]; const A = p.nodes[w?.a]; const B = p.nodes[w?.b]; if (!A || !B || w.hidden) return null;
const len = wallLen(p, w) || 1; const ux = (B.x - A.x) / len; const uy = (B.y - A.y) / len; const sides = derived.wallSides[w.id] || {};
const side = o.side === 'R' ? 'R' : 'L'; const K = side === 'L' ? 'R' : 'L'; const s = side === 'L' ? 1 : -1; const d = derived.rooms[sides[side]];
const T = w.thick || 12; const th = T / 2; const oz = boden(derived, w.id); const a = angaben(o); const pos = o.pos; const W = o.width; const sill = o.sill || 0;
const P = (t, n) => ({ x: A.x + ux * t - uy * s * (th - n), y: A.y + uy * t + ux * s * (th - n) });
const decke = (t) => { const q = P(t, 0); return (d ? d.ceilingAt.fn(q.x, q.y) : p.meta?.height || 250) - oz; };
const dach = (t, n) => { const q = P(t, n); return dachUeber(derived, d, q) - oz; };
const oben = (t) => (w.height > 0 ? w.height : decke(t)) - STURZ;
const head = Math.min(sill + o.height, oben(pos), oben(pos + W)); if (head - sill < 5) return null;
const notes = [];

const f = wallFace(p, w.id, side); const nachbarn = Object.values(p.openings).filter((q) => q.wallId === w.id && q.id !== o.id);
const luecke = (dir) => { let best = null; for (const q of nachbarn) { const g = dir < 0 ? pos - q.pos - q.width : q.pos - pos - W; if (g >= -0.01 && (!best || g < best.g)) best = { g, q }; } return best; };
const platz = (dir, rand) => { const l = luecke(dir); return Math.max(0, Math.min(rand, l ? (hatTrichter(l.q) ? (l.g - ECKE) / 2 : l.g - ECKE) : Infinity)); };
const unter = (sp, t) => { while (sp > 0 && oben(t(sp)) < head) sp = Math.max(0, sp - 0.5); return sp; };   // fällt die Schräge zur Seite hin ab: nur so weit, wie die Decke über dem Glas bleibt
const sl = unter(Math.min(a.splay, platz(-1, pos - Math.max(0, f.lo) - ECKE)), (v) => pos - v); const sr = unter(Math.min(a.splay, platz(1, Math.min(len, f.hi) - pos - W - ECKE)), (v) => pos + W + v);
if (Math.min(sl, sr) < a.splay - 0.05) notes.push(`Seitlich ist nur Platz für ${zahl(Math.min(sl, sr))} cm.`);

const dick = RAHMEN + AUSSEN; let D = a.depth; const kastenbreite = [Math.max(sl, HAUT), Math.max(sr, HAUT)];
if (D + dick > T) {
const frei = (n) => { const Q = [P(pos - kastenbreite[0], T), P(pos + W + kastenbreite[1], T), P(pos + W + kastenbreite[1], n), P(pos - kastenbreite[0], n)]; return !Object.values(derived.rooms).some((q) => polyOverlap(Q, q.inner) > 1); };
let N = D + dick; let grund = '';
if (sides[K] || !frei(N)) { N = T; grund = 'Dahinter liegt ein Raum'; } else while (N > T && Math.min(dach(pos, N), dach(pos + W, N)) < head + 0.5) { N = Math.max(T, N - 0.5); grund = 'Weiter außen stößt das Fenster ans Dach'; }
D = Math.max(1, N - dick); if (grund) notes.push(`Nur ${zahl(D)} cm tief: ${grund}.`);
}
const N = Math.max(T, D + dick);

const hoch = Math.min(oben(pos - sl), oben(pos + W / 2), oben(pos + W + sr)); const hi = Math.max(head, Math.min(head + a.top, hoch));
if (hi < head + a.top - 0.05) notes.push(`Oben nur ${zahl(hi - head)} cm höher: Darüber ist die Decke.`);

const g = { id: o.id, wid: w.id, side, K, s, rid: sides[side] || null, zimmer: !!sides[K], A: { x: A.x, y: A.y }, ux, uy, th, T, len, oz, pos, W, sl, sr, D, N, rahmen: RAHMEN, sill, head, hi, sash: [1, 2, 3].includes(o.sash) ? o.sash : 0, bank: a.sill, spot: a.spot || null, note: notes.join(' ') };
if (N > T + 0.05) {
const fa = wallFace(p, w.id, K); const an = (1 - T / D) || 0;
const m = (dir, sp, rand) => { const l = luecke(dir); return r2(Math.max(1, Math.min(Math.max(0, sp * an) + HAUT, rand, l ? (hatTrichter(l.q) ? l.g / 2 : l.g - 1) : Infinity))); };
const b0 = pos - m(-1, sl, pos - fa.lo); const b1 = pos + W + m(1, sr, fa.hi - pos - W); const wunsch = Math.max(head, hi - ((hi - head) * T) / D) + HAUT;
const h = (t, n) => r2(Math.max(head + 0.2, Math.min(wunsch, dach(t, n) - 0.25)));
g.kasten = { b0, b1, lo: sill - HAUT, h: [[h(b0, T), h(b1, T)], [h(b0, N), h(b1, N)]] };   // h[innen, außen][Anfang, Ende]
}
g.umriss = [ort(g, pos - sl, 0), ort(g, pos + W + sr, 0), ort(g, pos + W, D), ort(g, pos, D)];
return g;
}
const zahl = (v) => (Math.round(v * 10) / 10).toLocaleString('de-DE');

const haus = new WeakMap();   // Projekt -> zuletzt Berechnetes, für Stellen, die nur das Projekt kennen
export function leibungen(p, derived) {
let out = null;
for (const o of Object.values(p.openings || {})) {
if (!hatTrichter(o) || !p.walls[o.wallId]) continue;
const s = derived.wallSides[o.wallId] || {}; const da = o.side && s[o.side];
const side = da ? o.side : s.L && s.R ? (derived.rooms[s.R].area > derived.rooms[s.L].area ? 'R' : 'L') : s.R ? 'R' : 'L'; if (o.side !== side) o.side = side;
const g = rechne(p, derived, o); if (g) (out ||= {})[o.id] = g;
}
haus.set(p, out); return out;
}
export const dasProjekt = (p) => haus.get(p) || {};
export const trichterFuer = (p, derived, o) => { const s = derived.wallSides[o.wallId] || {}; return rechne(p, derived, { ...o, side: s[o.side] ? o.side : s.R && !s.L ? 'R' : 'L' }); };

export const ort = (g, t, n) => ({ x: g.A.x + g.ux * t - g.uy * g.s * (g.th - n), y: g.A.y + g.uy * t + g.ux * g.s * (g.th - n) });
export const lage = (g, P) => { const x = P.x - g.A.x; const y = P.y - g.A.y; return { t: x * g.ux + y * g.uy, n: g.th - g.s * (-x * g.uy + y * g.ux) }; };
export const rand = (g, n) => { const k = 1 - clamp(n / g.D, 0, 1); return [g.pos - g.sl * k, g.pos + g.W + g.sr * k]; };
export const obenBei = (g, n) => g.hi - (g.hi - g.head) * clamp(n / g.D, 0, 1);
export const aussen = (g) => ({ x: g.uy * g.s, y: -g.ux * g.s });
export const kastenUmriss = (g) => g.kasten && [ort(g, g.kasten.b0, g.T - 0.5), ort(g, g.kasten.b1, g.T - 0.5), ort(g, g.kasten.b1, g.N), ort(g, g.kasten.b0, g.N)];
export function trichterBei(liste, P) { for (const g of Object.values(liste || {})) if (pointInPoly(P, g.umriss)) return g; return null; }

const TIEF = 2;     // cm: ab so weit hinter der Wandfläche gehört ein Möbel auf die Fensterbank
const LUFT = 0.5;   // cm: Abstand zu Glas und Leibung
function halb(g, it) {
const r = ((it.rot || 0) * Math.PI) / 180; const c = Math.cos(r); const s = Math.sin(r); const q = Math.abs(g.ux * c + g.uy * s); const v = Math.abs(g.uy * c - g.ux * s);
return [(q * it.w + v * it.d) / 2, (v * it.w + q * it.d) / 2];
}
const stellbar = (it, art) => !it.walk && !it.cab && !it.onWall && !it.bau?.bauteil && it.h > 0 && Math.min(it.w, it.d) > 4 && (!it.light || art === 'tisch');
export function bankAn(p, P) {
for (const g of Object.values(dasProjekt(p))) { const { t, n } = lage(g, P); if (n < TIEF || n > g.N) continue; const [a, b] = rand(g, n); if (t >= a - 2 && t <= b + 2) return g; }
return null;
}
export function bankStelle(g, it, P = it) {
const [a, b] = halb(g, it); const h = g.sill + it.h; if (h > g.hi + 0.01) return null;
const hinten = Math.min(g.D, g.hi - g.head > 0.01 ? (g.D * (g.hi - Math.max(h, g.head))) / (g.hi - g.head) : g.D) - LUFT; if (2 * b > hinten + 0.01) return null;
const q = lage(g, P); const passt = (n) => { const [l, r] = rand(g, n + b); return [l + a + LUFT, r - a - LUFT]; };
let n = clamp(q.n, b, hinten - b); let [lo, hi] = passt(n);
if (lo > hi) { n = b; [lo, hi] = passt(n); if (lo > hi) return null; }   // weiter vorn ist mehr Platz
const t = clamp(q.t, lo, hi); return { ...ort(g, t, n), t, n };
}
export function aufBank(p, it, { art = null, frei = () => true } = {}) {
const g = stellbar(it, art) && bankAn(p, it); if (!g) return null;
const auf = (P) => { const s = bankStelle(g, it, P); return s && { ...it, x: r2(s.x), y: r2(s.y), y0: g.sill }; };
let best = null; const start = lage(g, it);
for (let r = 0; r <= g.W + g.sl + g.sr; r += 2) {   // steht schon etwas da: daneben, so nah wie möglich
for (const [dt, dn] of r ? [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [r, -r], [-r, r], [-r, -r]] : [[0, 0]]) { const q = auf(ort(g, start.t + dt, start.n + dn)); if (q && frei(q)) { best = q; break; } if (!r && !q) return null; }
if (best) break;
}
return best && { x: best.x, y: best.y, rot: it.rot || 0, y0: g.sill, bank: { id: g.id } };
}

export function leibungTeile(p, w, it, z, enden) {
const g = Object.values(dasProjekt(p)).find((q) => q.wid === w.id && z.z0 >= q.sill - 0.5 && z.z1 <= q.hi + 0.5 && (it.bank?.id === q.id || innen(q, it))); if (!g) return null;
const eck = (t0, n0, t1, n1) => [ort(g, t0, n0), ort(g, t1, n0), ort(g, t1, n1), ort(g, t0, n1)]; const [l, r] = rand(g, 0); const tief = g.N + 20; const out = [];
if (l + enden[0] > 0.01) out.push(eck(-enden[0], 0, l, g.T));
if (g.len + enden[1] - r > 0.01) out.push(eck(r, 0, g.len + enden[1], g.T));
out.push([ort(g, l, 0), ort(g, g.pos, g.D), ort(g, g.pos, tief), ort(g, l - 1, tief)], [ort(g, r, 0), ort(g, r + 1, tief), ort(g, g.pos + g.W, tief), ort(g, g.pos + g.W, g.D)], eck(l, g.D, r, tief));
return out;
}
const innen = (g, P) => lage(g, P).n > 0 && pointInPoly(P, g.umriss);

function herunter(p, derived, it) {
delete it.bank; it.y0 = 0; let best = null;
for (const w of Object.values(p.walls)) {
const A = p.nodes[w.a]; const B = p.nodes[w.b]; const s = derived.wallSides[w.id]; if (w.hidden || !A || !B || !s) continue; const len = wallLen(p, w) || 1; const ux = (B.x - A.x) / len; const uy = (B.y - A.y) / len;
const t = (it.x - A.x) * ux + (it.y - A.y) * uy; const off = -(it.x - A.x) * uy + (it.y - A.y) * ux; if (t < 0 || t > len || Math.abs(off) > w.thick / 2 + 100) continue;
if (!best || Math.abs(off) < best.m) best = { m: Math.abs(off), g: { A, ux, uy, s: s.L && (off >= 0 || !s.R) ? 1 : -1, th: w.thick / 2 }, t, off };
}
if (!best || (best.off * best.g.s > best.g.th)) return;
const q = ort(best.g, best.t, -halb(best.g, it)[1]); it.x = r2(q.x); it.y = r2(q.y);
}
export function syncBaenke(p, derived) {
const liste = derived.leibungen;
for (const it of Object.values(p.items || {})) {
if (!it.bank && !liste) continue;
let g = liste?.[it.bank?.id];
if (it.bank && !g) { if (hatTrichter(p.openings[it.bank.id])) continue; herunter(p, derived, it); }   // Trichter weg; ist er nur gerade nicht zu berechnen, bleibt alles
if (!it.bank) { g = !it.walk && Object.values(liste || {}).find((q) => Math.abs((it.y0 || 0) - q.sill) < 0.6 && it.h > 3 && innen(q, it)); if (!g) continue; it.bank = { id: g.id }; }   // genau dorthin gestellt (Planbefehle, eingetippt)
const b = it.bank; const mitte = g.pos + g.W / 2; let P = it;
if (b.x === it.x && b.y === it.y) P = ort(g, mitte - g.s * b.t, b.n);
else if (lage(g, it).n < 0 || !bankAn(p, it)) { delete it.bank; if (Math.abs((it.y0 || 0) - g.sill) < 0.6) it.y0 = 0; if (lage(g, it).n >= -halb(g, it)[1]) herunter(p, derived, it); continue; }   // von Hand weggestellt
const s = bankStelle(g, it, P) || { ...P, ...lage(g, P) }; const x = r2(s.x); const y = r2(s.y); if (it.x !== x) it.x = x; if (it.y !== y) it.y = y; if (it.y0 !== g.sill) it.y0 = g.sill;
const neu = b.x === x && b.y === y && Math.abs(b.t - g.s * (mitte - s.t)) < 0.02 && Math.abs(b.n - s.n) < 0.02 ? null : { id: g.id, t: r2(g.s * (mitte - s.t)), n: r2(s.n), x, y }; if (neu) it.bank = neu;
}
}

const NEIG = (9 * Math.PI) / 180;   // eine Spur zum Glas geneigt: Das Licht bleibt auf der Fensterbank, in den Raum fällt nur ein zarter Schein
export function trichterLampen(derived) {
return Object.values(derived.leibungen || {}).filter((g) => g.spot && g.spot.on !== false && g.rid).map((g) => {
const n = g.D / 2; const q = ort(g, g.pos + g.W / 2, n);
return { id: g.id, rid: g.rid, x: q.x, y: g.oz + obenBei(g, n) - 1.5, z: q.y, lumen: g.spot.lumen, kelvin: g.spot.kelvin, art: 'spot', strahl: 44, legacy: false, form: true, body: 0, schein: 0, dir: [Math.sin(NEIG) * aussen(g).x, -Math.cos(NEIG), Math.sin(NEIG) * aussen(g).y], half: [0, 0], trichter: g };
});
}
export function trichterFlaechen(g) {
const seite = (sp) => (Math.hypot(sp, g.D) * (g.hi + g.head - 2 * g.sill)) / 2; const breit = (2 * g.W + g.sl + g.sr) / 2;
return { loch: (g.W + g.sl + g.sr) * (g.hi - g.sill), leibung: seite(g.sl) + seite(g.sr) + breit * Math.hypot(g.hi - g.head, g.D), bank: breit * g.D };
}
export const trichterText = (o, g = null) => { const a = angaben(o); return [`Trichter ${zahl(g ? g.D : a.depth)} tief`, `Fensterbank ${bankName(a.sill)}`, ...(a.spot ? [`Spot${a.spot.on === false ? ' aus' : ''}`] : [])].join(', '); };
