import { itemPoly, wallPoly, mtv, DOCK } from './collision.js';
import { itemBase } from './levels.js';
import { roomAt, wallZ } from './rooms.js';
import { pointInPoly } from './geom2d.js';
import { kamine } from './kamin.js';
import { purlinOrder } from './pfetten.js';
import { optionenVon } from './engine/bauplan.js';
import { rundQuader } from './engine/netz.js';
import { kappen, ZUGABE } from './engine/kappen.js';

export const isStuetze = (it) => it?.bau?.bauteil === 'saeule';
export const stuetzen = (p) => Object.values(p.items || {}).filter(isStuetze);
export const STUETZE = 'bau_stuetze';            // Schlüssel im Katalog
export const STAERKEN = [12, 14, 16, 20];        // cm: schnelle Auswahl
export const MATERIAL = { holz: 'Holz', putz: 'Weiß verputzt', stahl: 'Stahl schwarz', beton: 'Beton' };
const UNTER = 5;                                 // cm: so weit neben der Pfette rastet die Mitte noch unter ihr ein
const FREI = 100;                                // cm: so hoch muss eine schwebende Wand hängen, damit man eine Stütze darunter stellt
const r2 = (v) => Math.round(v * 100) / 100;
const rad = (g) => (g * Math.PI) / 180;
const haus = new WeakMap();                      // Projekt -> zuletzt Berechnetes: Beim Ziehen und Einsetzen (placeItem) ist nur das Projekt da

const wahl = (it) => (it.bau?.optionen?.form ? optionenVon(it.bau, it.opt) : null);
export const istRund = (it) => wahl(it)?.form === 'rund';
export const materialVon = (it) => wahl(it)?.material || 'holz';   // ältere Säulen sind aus Holz

function balken(p, d, rid) {
const out = []; const R = d.roof;
for (const q of d.purlins || []) for (const t of q.parts) if (t.room === rid) out.push({ art: 'pfette', i: q.i, u: R.u, v: R.v, c: q.c, s0: t.s0, s1: t.s1, b: R.roof.purlins.width, uk: q.z - R.roof.purlins.height });
for (const w of Object.values(p.walls)) {
if (w.hidden || !(w.z0 >= FREI) || !p.nodes[w.a] || !p.nodes[w.b]) continue;
const A = p.nodes[w.a]; const B = p.nodes[w.b]; const l = Math.hypot(B.x - A.x, B.y - A.y) || 1; const u = { x: (B.x - A.x) / l, y: (B.y - A.y) / l }; const v = { x: -u.y, y: u.x }; const s0 = A.x * u.x + A.y * u.y;
out.push({ art: 'wand', u, v, c: A.x * v.x + A.y * v.y, s0, s1: s0 + l, b: w.thick, uk: wallZ(d, w).open + w.z0 });
}
return out;
}
const auf = (P, r) => P.x * r.x + P.y * r.y;
const sichtbar = (d, rid, q, s) => q.uk < d.rooms[rid].ceilingAt.fn(q.u.x * s + q.v.x * q.c, q.u.y * s + q.v.y * q.c) - 0.5;
const raumVon = (d, it) => roomAt(d, it) || itemPoly(it).map((q) => roomAt(d, q)).find(Boolean) || null;

export function bisOben(p, d, it) {
const rid = raumVon(d, it); if (!rid) return null;
const base = itemBase(p, d, it) + (it.y0 || 0); const C = d.rooms[rid].ceilingAt; const c = Math.cos(rad(it.rot || 0)); const s = Math.sin(rad(it.rot || 0)); const ecken = itemPoly(it);
const ebene = (a, b, k, an) => { const x = a * c + b * s; const z = b * c - a * s; return { x, z, k: a * it.x + b * it.y + k - base - (x * it.w + z * it.d) / 2, an }; };
const wert = (e, x, z) => e.x * x + e.z * z + e.k;
const raster = Array.from({ length: 25 }, (_, i) => [((i % 5) * it.w) / 4, (Math.floor(i / 5) * it.d) / 4]);
const plan = ([x, z]) => { const l = x - it.w / 2; const q = z - it.d / 2; return { x: it.x + l * c - q * s, y: it.y + l * s + q * c }; };
const flaechen = new Set(raster.map((q) => C.faceAt(plan(q)))); const schraeg = [...flaechen].some((f) => f.plane);
let e = [...flaechen].filter((f) => !(f.foot && schraeg)).map((f) => ebene(f.a, f.b, f.c, f.flat ? 'decke' : 'schraege'));
for (const q of balken(p, d, rid)) {
const [S, V] = [q.u, q.v].map((r) => ecken.map((k) => auf(k, r))); const ueber = (l, a, b) => Math.min(Math.max(...l), b) - Math.max(Math.min(...l), a);
if (ueber(S, q.s0, q.s1) > 0.5 && ueber(V, q.c - q.b / 2, q.c + q.b / 2) > 0.5) e.push(ebene(0, 0, q.uk, q.art));
}
const tiefste = ([x, z]) => e.reduce((m, q) => (wert(q, x, z) < wert(m, x, z) - 1e-6 ? q : m));
const oben = raster.map((q) => { const t = tiefste(q); return { t, h: wert(t, ...q) }; }); const h = Math.max(...oben.map((q) => q.h)); if (!(h >= 10) || !Number.isFinite(h)) return null;
const an = oben[12].t.an; e = [...new Set(oben.map((q) => q.t))];
const r5 = (v) => Math.round(v * 1e5) / 1e5 + 0;
return { h: r2(h), schnitt: e.map((q) => [r5(q.x), r5(q.z), r2(q.k) + 0]), an, tief: Math.min(...oben.map((q) => q.h)) };
}

export function syncStuetzen(p, derived) {
haus.set(p, derived);
for (const it of stuetzen(p)) {
if (istRund(it) && it.d !== it.w) it.d = it.w;
if (!it.bisOben) { if (it.lage) delete it.lage; continue; }
const o = bisOben(p, derived, it); if (!o) continue;
if (it.h !== o.h) it.h = o.h;
const lage = { schnitt: o.schnitt }; if (JSON.stringify(it.lage) !== JSON.stringify(lage)) it.lage = lage;
}
}

const feste = (p) => [...Object.values(p.walls).filter((w) => !w.hidden && !(w.z0 > 0) && !(w.height > 0 && w.height <= 5) && p.nodes[w.a] && p.nodes[w.b]).map((w) => wallPoly(p, w)), ...kamine(p).map(itemPoly)];
function seite(poly, it) {
const m = { x: poly.reduce((a, q) => a + q.x, 0) / 4, y: poly.reduce((a, q) => a + q.y, 0) / 4 }; const P = itemPoly(it);
const seiten = poly.map((A, i) => { const B = poly[(i + 1) % 4]; const l = Math.hypot(B.x - A.x, B.y - A.y) || 1; let n = { x: (B.y - A.y) / l, y: (A.x - B.x) / l }; if (auf(n, { x: A.x - m.x, y: A.y - m.y }) < 0) n = { x: -n.x, y: -n.y }; return { n, gap: Math.min(...P.map((q) => auf({ x: q.x - A.x, y: q.y - A.y }, n))) }; });
const best = seiten.reduce((a, b) => (b.gap > a.gap ? b : a)); const quer = seiten.filter((q) => Math.abs(auf(q.n, best.n)) < 0.5);
return { ...best, deckt: -Math.max(...quer.map((q) => q.gap)) };
}
const parallel = (rot, r) => { const w = (Math.atan2(r.y, r.x) * 180) / Math.PI; return (((Math.round((rot - w) / 90) * 90 + w) % 360) + 360) % 360; };

export function rasten(p, it, { frei = false } = {}) {
const q = { ...it, rot: it.rot || 0 }; const fertig = () => ({ x: r2(q.x), y: r2(q.y), rot: r2(q.rot) });
if (frei) return fertig();
const d = haus.get(p); const waende = feste(p); const rid = d && roomAt(d, it); let laengs = null;   // laengs: nur noch in dieser Richtung verschieben
if (rid) {
const nah = balken(p, d, rid).map((b) => ({ b, s: auf(it, b.u), quer: Math.abs(auf(it, b.v) - b.c) })).filter(({ b, s, quer }) => quer <= b.b / 2 + UNTER && s > b.s0 && s < b.s1 && sichtbar(d, rid, b, s)).sort((a, b) => a.quer - b.quer);
for (const { b, s } of nah) {
const t = { ...q, x: b.u.x * s + b.v.x * b.c, y: b.u.y * s + b.v.y * b.c, rot: parallel(q.rot, b.u) };
if (waende.some((w) => mtv(itemPoly(t), w) && Math.abs(auf(seite(w, t).n, b.u)) < 0.7)) continue;   // die Pfette liegt dort auf einer Wand
Object.assign(q, t); laengs = b.u; break;
}
}
for (let n = laengs ? 1 : 0; n < 2; n++) {
let best = null;
for (const w of waende) {
const gerade = laengs ? q : { ...q, rot: parallel(q.rot, { x: w[1].x - w[0].x, y: w[1].y - w[0].y }) }; const k = seite(w, gerade); if (k.gap > DOCK || k.deckt <= 0.5) continue;
const mit = laengs ? auf(laengs, k.n) : 1; if (Math.abs(mit) < 0.3) continue;   // liegt schon an dieser Richtung an
if (!best || k.gap < best.gap) best = { ...k, mit, rot: gerade.rot };
}
if (!best) break;
const r = laengs || best.n; q.x -= (r.x * best.gap) / best.mit; q.y -= (r.y * best.gap) / best.mit; q.rot = best.rot;
laengs ||= { x: -best.n.y, y: best.n.x };
}
for (let n = 0; n < 12; n++) { const m = waende.map((w) => mtv(itemPoly(q), w)).filter(Boolean)[0]; if (!m) return fertig(); q.x += m.x; q.y += m.y; }
return null;
}

const AN = { pfette: 'unter der Pfette', wand: 'unter der Wand darüber', schraege: 'bis zur Dachschräge', decke: 'bis zur Decke' };
export function hinweis(p, d, it) {
const o = bisOben(p, d, it); if (!o) return '';
const an = feste(p).filter((w) => { const k = seite(w, it); return Math.abs(k.gap) < 0.3 && k.deckt > 0.5; }).map((w) => seite(w, it).n);
const ecke = an.some((a) => an.some((b) => Math.abs(auf(a, b)) < 0.7)); const wo = ecke ? 'in der Ecke' : an.length ? 'an der Wand' : '';
return `${[AN[o.an], wo].filter(Boolean).join(', ')}, ${hoehe(it.bisOben ? o.h : it.h)} cm hoch`;
}
const hoehe = (v) => Math.round(v);
export const endetAn = (p, d, it) => { const o = bisOben(p, d, it); return o ? { text: AN[o.an], h: o.h, tief: o.tief } : null; };

export function daneben(p, it) {
const d = haus.get(p); const weit = Math.max(40, it.w + 20); const c = Math.cos(rad(it.rot || 0)); const s = Math.sin(rad(it.rot || 0)); const rid = d && roomAt(d, it);
const unter = (q) => (d && bisOben(p, d, q)?.an) || null; const soll = unter(it);
const orte = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => { const x = it.x + (a * c - b * s) * weit; const y = it.y + (a * s + b * c) * weit; const r = rasten(p, { ...it, x, y }); return r && { ...r, ab: Math.hypot(r.x - x, r.y - y) }; })
.filter((q) => q && Math.hypot(q.x - it.x, q.y - it.y) > it.w && (!d || roomAt(d, q) === rid));
const { x, y, rot } = orte.find((q) => q.ab < 0.1 && unter({ ...it, ...q }) === soll) || orte[0] || { x: it.x + 20, y: it.y + 20, rot: it.rot || 0 };
return { x, y, rot };
}

export function setBisOben(it, an) { if (an) it.bisOben = true; else { delete it.bisOben; delete it.lage; } return it; }
export function setStaerke(it, w, d = w) { it.w = w; it.d = istRund(it) ? w : d; return it; }
export function setForm(it, form) { it.opt = { ...it.opt, form }; if (form === 'rund') it.d = it.w; return it; }
export function angepasst(p, it, fn) {
const gleich = (r) => r && Math.hypot(r.x - it.x, r.y - it.y) < 0.05; const fest = it.fix ?? true; const rastet = !fest && gleich(rasten(p, it)); fn(it);
if (rastet) { const r = rasten(p, it); if (r) Object.assign(it, r); }
return it;
}
export function wiePfetten(p, it) { const q = p.roof?.purlins; if (it.bau?.optionen?.material && q?.on && q.wood && q.wood !== it.bau.werk.holz) it.werk = { ...it.werk, holz: q.wood }; return it; }

export function pfettenPlaetze(p, d) {
if (!d.roof?.purlins.length) return []; const ordnung = purlinOrder(d.roof); const waende = feste(p);
const aufWand = (q) => [0.1, 0.3, 0.5, 0.7, 0.9].every((f) => { const s = q.s0 + (q.s1 - q.s0) * f; const P = { x: q.u.x * s + q.v.x * q.c, y: q.u.y * s + q.v.y * q.c }; return waende.some((w) => pointInPoly(P, w)); });
return Object.keys(d.rooms).flatMap((rid) => balken(p, d, rid).filter((q) => q.art === 'pfette' && sichtbar(d, rid, q, (q.s0 + q.s1) / 2) && !aufWand(q)).map((q) => { const nr = ordnung.findIndex((o) => o.i === q.i); return { ...q, room: rid, nr: nr + 1, first: ordnung[nr].fixed }; }));
}

export function koerper(it) {
const s = it.lage?.schnitt; const g = kappen(rundQuader([it.w, it.h + (s ? ZUGABE : 0), it.d], 0, 1, 0), s); const m = [it.w / 2, it.h / 2, it.d / 2];
return g.idx.flatMap((i) => [0, 1, 2].map((k) => g.pos[i * 3 + k] - m[k]));
}

const DUNKEL = '#2e3440';   // wie die Wände im Plan
export const MINPX = 7;
export function drawStuetze(ctx, it, s, sel = false) {
const w = Math.max(it.w * s, MINPX) / 2; const h = Math.max(it.d * s, MINPX) / 2; const rund = istRund(it); const holz = materialVon(it) === 'holz'; const dick = Math.min(2, Math.max(1, w / 7)) * Math.max(1, s / 2);
const umriss = (e = 0) => { ctx.beginPath(); if (rund) ctx.ellipse(0, 0, w + e, h + e, 0, 0, Math.PI * 2); else ctx.rect(-w - e, -h - e, 2 * (w + e), 2 * (h + e)); };
ctx.fillStyle = '#fff'; umriss(dick + 1); ctx.fill();   // heller Rand: hebt sich von Möbeln und Bodenfarbe ab
ctx.fillStyle = holz ? '#f0dfc0' : sel ? '#3b6ef6' : DUNKEL; umriss(); ctx.fill();
ctx.strokeStyle = sel ? '#3b6ef6' : DUNKEL; ctx.lineWidth = sel ? dick + 1 : dick; ctx.stroke();
if (!holz) return;
const f = rund ? Math.SQRT1_2 : 1; ctx.lineWidth = Math.max(0.8, dick * 0.6); ctx.beginPath(); ctx.moveTo(-w * f, -h * f); ctx.lineTo(w * f, h * f); ctx.moveTo(w * f, -h * f); ctx.lineTo(-w * f, h * f); ctx.stroke();
}
export function drawStuetzen(ctx, p, S, s) { for (const it of stuetzen(p)) { const a = S(it); ctx.save(); ctx.translate(a.x, a.y); ctx.rotate(rad(it.rot || 0)); drawStuetze(ctx, it, s); ctx.restore(); } }

export function mengenName(it) {
const o = isStuetze(it) && wahl(it); if (!o) return it.name;
const mass = o.form === 'rund' ? `Ø ${r2(it.w)}` : `${r2(it.w)} × ${r2(it.d)}`;
return `${it.name} ${{ holz: 'Holz', putz: 'verputzt', stahl: 'Stahl', beton: 'Beton' }[o.material]} ${mass}, ${hoehe(it.h)} cm`.replace(/(\d)\.(\d)/g, '$1,$2');
}
