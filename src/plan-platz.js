import { roomAt, floorZ } from './rooms.js';
import { obstaclesFor, itemPolys, itemPoly, itemSolid, mtv } from './collision.js';
import { leuchteOf } from './furniture-leuchten.js';
import { tueren, bogenVon } from './aufschlag.js';
import { openingType } from './model.js';
import { isNiche, nischenSeite } from './nische.js';
import { notePurlins, lowPurlins } from './pfetten.js';
import { pointInPoly } from './geom2d.js';
import { problems } from './plan-pruefen.js';
import { artVon, istDoppelbett, istBeweglich } from './moebel-art.js';
import { schutzflaechen, schutzHinweise, verboten } from './plan-schutz.js';
import { RICHTWERTE, wegeKarte, zusammen, hindernisse, platzVor, benutzung, streifen, himmel, zelle, punkt } from './plan-wege.js';
import { box, mid, wallGeo, r1 } from './plan-ref.js';

const TOR = 60;        // cm: vor Türen und Durchgängen bleibt frei
const FENSTER = 45;    // cm: davor steht nichts, was höher als die Brüstung ist
const HUELLE = 5;      // cm: so viel darf ein Möbel über die Brüstung ragen
const rad = (v) => (v * Math.PI) / 180;
const rot360 = (v) => ((Math.round(v * 100) / 100 % 360) + 360) % 360;
const rueckenRot = (n) => rot360((Math.atan2(-n.y, -n.x) * 180) / Math.PI + 90);
const lokal = (it, x, y) => { const c = Math.cos(rad(it.rot || 0)); const s = Math.sin(rad(it.rot || 0)); return { x: it.x + x * c - y * s, y: it.y + x * s + y * c }; };
const HIMMEL = [['Ost', 1, 0], ['Süd', 0, 1], ['West', -1, 0], ['Nord', 0, -1]];
const wandName = (n) => HIMMEL.reduce((m, q) => (-n.x * q[1] - n.y * q[2] > -n.x * m[1] - n.y * m[2] ? q : m))[0];
const nenne = (it) => `„${it.name}“`;
const LICH = { east: 'östlich', west: 'westlich', north: 'nördlich', south: 'südlich' };
const daneben = (o, s) => `${LICH[himmel(o, s < 0 ? 'links' : 'rechts')]} neben ${nenne(o)}`;

export function wandflaechen(p, d, rid, hoch = 80) {
const r = d.rooms[rid]; const list = [];
r.loop.forEach((h, i) => {
const w = p.walls[h.wid]; const g = wallGeo(p, w); const s = h.fwd ? 1 : -1;   // Kanten an Absätzen laufen schräg: auf die wirkliche Wandfläche legen
const [a, b] = r.faces[i].map((q) => { const v = (q.x - g.A.x) * g.n.x + (q.y - g.A.y) * g.n.y - s * g.half; return { x: q.x - g.n.x * v, y: q.y - g.n.y * v }; }); const len = Math.hypot(b.x - a.x, b.y - a.y); const fest = !w.hidden && !(w.height > 0 && w.height < hoch) && !((w.z0 || 0) > 20);
if (len < 0.5) return; const u = { x: (b.x - a.x) / len, y: (b.y - a.y) / len }; const n = { x: -u.y, y: u.x }; const v = list.at(-1);
if (v && v.fest && fest && Math.abs(u.x * v.u.y - u.y * v.u.x) < 0.01 && Math.abs((a.x - v.A.x) * v.n.x + (a.y - v.A.y) * v.n.y) < 0.6) { v.len = (b.x - v.A.x) * v.u.x + (b.y - v.A.y) * v.u.y; v.wids.push(h.wid); } else list.push({ A: a, u, n, len, wids: [h.wid], fest });
});
if (list.length > 1) { const v = list.at(-1); const f = list[0]; if (v.fest && f.fest && Math.abs(f.u.x * v.u.y - f.u.y * v.u.x) < 0.01 && Math.abs((f.A.x - v.A.x) * v.n.x + (f.A.y - v.A.y) * v.n.y) < 0.6) { v.len += f.len; v.wids.push(...f.wids); list.shift(); } }
return list.map((f, i) => { const v = list[(i - 1 + list.length) % list.length]; const q = list[(i + 1) % list.length]; const innen = (a, b) => a.fest && b.fest && a.u.x * b.u.y - a.u.y * b.u.x > 0.3; return { ...f, name: wandName(f.n), ecke: [innen(v, f) ? wandName(v.n) : null, innen(f, q) ? wandName(q.n) : null] }; }).filter((f) => f.fest);
}

const sektor = (H, R, a0, a1) => { const out = []; const n = Math.ceil(Math.abs(a1 - a0) / (Math.PI / 2) - 0.01); for (let i = 0; i < n; i++) { const v = a0 + ((a1 - a0) * i) / n; const w = a0 + ((a1 - a0) * (i + 1)) / n; out.push([H, ...[0, 1, 2, 3].map((k) => { const a = v + ((w - v) * k) / 3; return { x: H.x + Math.cos(a) * R, y: H.y + Math.sin(a) * R }; })]); } return out; };
function zonenVon(p, d, rid) {
const out = []; const rids = d.rooms[rid].open || [rid];
for (const o of Object.values(p.openings)) {
const w = p.walls[o.wallId]; if (!w) continue; const g = wallGeo(p, w); const s = d.wallSides[w.id] || {};
for (const [seite, k] of [['L', 1], ['R', -1]]) {
if (!rids.includes(s[seite])) continue; const P = (t, n) => ({ x: g.A.x + g.u.x * t + g.n.x * k * n, y: g.A.y + g.u.y * t + g.n.y * k * n }); const vor = (tief) => [P(o.pos, g.half - 1), P(o.pos + o.width, g.half - 1), P(o.pos + o.width, g.half + tief), P(o.pos, g.half + tief)];
if (isNiche(o)) { if (nischenSeite(o) === seite) out.push({ poly: vor(20), z0: o.sill, z1: o.sill + o.height, was: 'nische', id: o.id }); continue; }
if (o.kind === 'window') { out.push({ poly: vor(FENSTER), z0: (o.sill || 0) + HUELLE, z1: (o.sill || 0) + o.height, was: 'fenster', id: o.id, wid: w.id }); continue; }
out.push({ poly: vor(TOR), z0: 0, z1: o.height || 201, was: 'tür', id: o.id, name: openingType(o) === 'open' ? 'dem Durchgang' : 'der Tür', glas: !!o.slide, wid: w.id });
if (o.kind === 'door' && !o.slide && (o.swing >= 0 ? 1 : -1) === k) {
const t = o.hinge ? o.pos + o.width : o.pos; const H = P(t, g.half); const c = o.hinge ? -1 : 1; const a0 = Math.atan2(g.u.y * c, g.u.x * c); const nx = g.n.x * k; const ny = g.n.y * k; const dreh = Math.sign(g.u.x * c * ny - g.u.y * c * nx) || 1;
for (const poly of sektor(H, o.width + 1, a0, a0 + (dreh * Math.PI) / 2)) out.push({ poly, z0: 0, z1: o.height || 201, was: 'tür', id: o.id, name: 'der Tür' });
}
}
}
for (const it of Object.values(p.items)) {
if (it.walk === 'stair') { out.push({ poly: itemPoly(it), z0: 0, z1: 200, was: 'treppe', name: 'der Treppe' }, { poly: streifen(it, 'vorn', TOR), z0: 0, z1: 200, was: 'treppe', name: 'der Treppe' }); if (it.h <= 120) out.push({ poly: streifen(it, 'hinten', TOR), z0: 0, z1: 200, was: 'treppe', name: 'der Treppe' }); continue; }
const z = itemSolid(it); if (!z) continue;
for (const l of tueren(it)) { const b = bogenVon(l, it.w, it.d); const a = rad(it.rot || 0); for (const poly of sektor(lokal(it, b.x, b.y), b.R, b.a0 + a, b.a1 + a)) out.push({ poly, ...z, was: 'schranktür', name: nenne(it), item: it }); }
}
return out;
}

function imStreifen(f, poly, tief) {
const q = poly.map((c) => ({ t: (c.x - f.A.x) * f.u.x + (c.y - f.A.y) * f.u.y, n: (c.x - f.A.x) * f.n.x + (c.y - f.A.y) * f.n.y })); let lo = Infinity; let hi = -Infinity; const nimm = (t) => { if (t < lo) lo = t; if (t > hi) hi = t; };
const n0 = 0.7; const n1 = Math.max(n0 + 0.3, tief - 0.7);
for (let i = 0; i < q.length; i++) { const a = q[i]; const b = q[(i + 1) % q.length]; if (a.n >= n0 && a.n <= n1) nimm(a.t); for (const n of [n0, n1]) if ((a.n - n) * (b.n - n) < 0) nimm(a.t + ((b.t - a.t) * (n - a.n)) / (b.n - a.n)); }
return hi - lo > 0.6 ? [lo, hi] : null;
}
function stuecke(f, tief, sperren) {
const zu = sperren.map((h) => ({ h, v: imStreifen(f, h.poly, tief) })).filter((q) => q.v && q.v[1] > 0 && q.v[0] < f.len).sort((a, b) => a.v[0] - b.v[0]);
const out = []; let at = 0; let l = f.ecke[0] ? { ecke: f.ecke[0] } : null;
for (const { h, v } of zu) { if (v[0] - at > 0.5) out.push({ s0: at, s1: v[0], l, r: h }); if (v[1] > at) { at = v[1]; l = h; } }
if (f.len - at > 0.5) out.push({ s0: at, s1: f.len, l, r: f.ecke[1] ? { ecke: f.ecke[1] } : null });
for (const s of out) for (const k of ['l', 'r']) if (s[k]?.wall) { const nr = k === 'l' ? 0 : 1; if (f.ecke[nr] && Math.abs((nr ? f.len - s.s1 : s.s0)) < 3) s[k] = { ecke: f.ecke[nr] }; }
return out;
}

const ortVon = (it) => leuchteOf(it)?.ort || (it.light && it.y0 > 180 ? 'decke' : null);
function aufgabe(p, d, it, rid, ohne) {
const weg = new Set([it.id, ...ohne]); const q = { ...p, items: Object.fromEntries(Object.entries(p.items).filter(([id]) => !weg.has(id))) }; notePurlins(q, d);
const fern = (y0) => ({ ...it, y0, x: 1e6, y: 1e6, ...(ortVon(it) ? { leuchte: undefined, light: false } : {}) }); const boden = floorZ(d.rooms[rid].room);
const hoehen = {}; const K = { p: q, d, rid, it, art: artVon(it), ort: ortVon(it), boden, zonen: zonenVon(q, d, rid), obs: obstaclesFor(q, ortVon(it) === 'wand' ? { ...fern(Math.max(0, (it.y0 || 0) - 15)), h: it.h + 30 } : fern(it.y0 || 0)), obsAb: (y0) => (hoehen[y0] ||= obstaclesFor(q, fern(y0))), liste: hindernisse(q, d), gruende: new Map(), geprueft: 0 };
const z0 = it.y0 || 0; const z1 = z0 + it.h; K.flach = it.h <= 3 && !K.ort; const probe = { ...it, y0: z0 }; K.schutz = schutzflaechen(q, d).filter((s) => s.rid === rid); for (const s of K.schutz) { const poly = verboten(s, probe); K.zonen.push({ poly: poly || s.poly, z0: 0, z1: 220, was: s.art, name: s.art === 'dusche' ? 'der Dusche' : nenne(s.item), item: s.item, aus: !poly }); if (s.eingang && it.h > 3 && it.d > 15) K.zonen.push({ poly: s.eingang, z0: 0, z1: 200, was: 'duscheingang', name: 'der Dusche', aus: !poly }); }
if ((K.ort && K.ort !== 'decke') || K.art === 'leuchte' || K.art === 'fernseher') {   // Strom: 60 cm weg von Dusche und Wanne
const nass = [...K.schutz.filter((s) => s.art === 'dusche').map((s) => s.poly), ...Object.values(q.items).filter((o) => artVon(o) === 'wanne').flatMap((o) => itemPolys(o))];
for (const poly of nass) { const m = { x: poly.reduce((s, v) => s + v.x, 0) / poly.length, y: poly.reduce((s, v) => s + v.y, 0) / poly.length }; const e = poly.map((v, i) => { const w = poly[(i + 1) % poly.length]; const l = Math.hypot(w.x - v.x, w.y - v.y) || 1; const n = { x: (w.y - v.y) / l, y: -(w.x - v.x) / l }; const s = (v.x - m.x) * n.x + (v.y - m.y) * n.y < 0 ? -1 : 1; return { x: n.x * s * 60, y: n.y * s * 60 }; }); K.zonen.push({ poly: poly.map((v, i) => { const a = e[i]; const b = e[(i - 1 + e.length) % e.length]; return { x: v.x + a.x + b.x, y: v.y + a.y + b.y }; }), z0: 0, z1: 225, was: 'nass', name: 'der Dusche' }); }
}
K.sperren = K.flach ? K.zonen.filter((z) => K.schutz.some((s) => s.item === z.item && s.art === z.was)) : K.zonen.filter((z) => z.z0 < z1 - 0.5 && z.z1 > z0 + 0.5); K.sperren = K.sperren.filter((z) => !z.aus);
if (K.art === 'vorhang') K.sperren = K.sperren.filter((z) => z.was !== 'fenster' && !z.glas);
K.da = (...arten) => Object.values(q.items).filter((o) => arten.includes(artVon(o)) && roomAt(d, o) === rid);
K.flaechen = wandflaechen(p, d, rid, Math.min(80, z1));
return K;
}
const fuelleKasten = (k, b, fn) => { for (let y = b.y0 + 2.5; y < b.y1; y += 5) for (let x = b.x0 + 2.5; x < b.x1; x += 5) { const c = zelle(k, { x, y }); if (c >= 0) fn(c, { x, y }); } };
const karteVon = (K) => {
if (K.karte) return K.karte; const k = wegeKarte(K.p, K.d, K.rid); K.karte = k;
K.nutz = []; for (const o of Object.values(K.p.items)) { const b = benutzung(o); if (!b) continue; for (const s of b.seiten) for (const t of [30, 45]) { const S = streifen(o, s, t); const c = zelle(k, { x: (S[2].x + S[3].x) / 2, y: (S[2].y + S[3].y) / 2 }); if (c >= 0 && !k.zu[c] && k.weit[c] >= 22) { K.nutz.push({ zellen: [c], name: nenne(o), item: o }); break; } } }
for (const z of K.schutz.filter((s) => s.art === 'dusche')) { const m = mid(box(z.poly)); let best = -1; fuelleKasten(k, box(z.poly), (c, P) => { if (!k.zu[c] && pointInPoly(P, z.poly) && (best < 0 || k.weit[c] > k.weit[best] + 2.5 || (k.weit[c] > k.weit[best] - 2.5 && Math.hypot(P.x - m.x, P.y - m.y) < Math.hypot(punkt(k, best).x - m.x, punkt(k, best).y - m.y)))) best = c; }); if (best >= 0 && k.weit[best] >= 22) K.nutz.push({ zellen: [best], name: 'die Dusche', item: { ...z.item, wort: 'die Dusche' } }); }
K.vorher = { breit: zusammen(k, [...k.tore, ...k.ziele], RICHTWERTE.weg), schmal: zusammen(k, [...k.tore, ...k.ziele, ...K.nutz], 40) };
return k;
};

const steht = (K, c) => ({ ...K.it, x: c.x, y: c.y, rot: c.rot, ...(c.w ? { w: c.w } : {}), ...(c.h ? { h: c.h } : {}), ...(c.y0 !== undefined ? { y0: c.y0 } : {}) });
const nein = (K, grund) => { K.gruende.set(grund, (K.gruende.get(grund) || 0) + 1); return false; };
function passt(K, c) {
const { d, rid } = K; const it = steht(K, c); const polys = itemPolys(it); const ganz = itemPoly(it); const r = d.rooms[rid];
const klein = itemPoly({ ...it, w: Math.max(1, it.w - 2), d: Math.max(1, it.d - 2) }); 
if (!pointInPoly(it, r.inner)) return nein(K, 'raum');
if (klein.some((q) => !pointInPoly(q, r.inner))) return nein(K, 'raum');
if (!K.flach) for (const h of c.y0 === undefined ? K.obs : K.obsAb(c.y0)) if ((h.wall && polys[0] !== ganz && polys.length === 1 ? [ganz] : polys).some((a) => { const m = mtv(a, h.poly); return m && Math.hypot(m.x, m.y) > 0.6; }) && !(c.auf && h.item?.id === c.auf)) { K.an = h.item || K.an; return nein(K, 'stoss'); }
for (const z of K.sperren) if (!(c.auf && z.was === 'fenster') && !(c.y0 !== undefined && c.y0 >= z.z1) && polys.some((a) => { const m = mtv(a, z.poly); return m && Math.hypot(m.x, m.y) > 0.6; })) return nein(K, z.was);
if (K.art === 'teppich' && !liegtGut(K, c)) return false;
if (!c.auf && !K.haengt) { const k = karteVon(K); const z = klein.map((q) => zelle(k, q)); if ([...z, zelle(k, it)].some((q) => q >= 0 && k.innen[q] && Math.abs(k.boden[q] - K.boden) > 1)) return nein(K, 'stufe'); }
if (!it.cab?.full && K.ort !== 'decke') { const top = K.boden + (it.y0 || 0) + it.h; for (const q of [...klein, it]) if (r.ceilingAt.fn(q.x, q.y) < top - 0.5) return nein(K, 'decke'); }
for (const q of lowPurlins(K.p)) if ((it.y0 || 0) + it.h > q.clear && polys.some((a) => mtv(a, q.poly))) return nein(K, 'decke');
return true;
}
const VOLL = new Set(['schrank', 'kommode', 'kueche', 'geraet']);
const teppichPoly = (it) => (/rund/i.test(it.name) && Math.abs(it.w - it.d) < 5 ? [22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5].map((a) => ({ x: it.x + Math.cos(rad(a)) * (it.w / 2) * 1.04, y: it.y + Math.sin(rad(a)) * (it.w / 2) * 1.04 })) : itemPoly(it));
const SITZ = new Set(['bett', 'sofa', 'couchtisch', 'esstisch', 'sessel']);
function liegtGut(K, c) {
const t = teppichPoly(steht(K, c));
return Object.values(K.p.items).every((o) => { if (!itemSolid(o) || (o.y0 || 0) >= 20 || istBeweglich(o)) return true; const art = artVon(o); const max = c.unter && SITZ.has(art) ? 1e4 : ['bett', 'sofa'].includes(art) ? 45 : 6; return itemPolys(o).every((q) => { const m = mtv(q, t); return !m || Math.hypot(m.x, m.y) <= max; }); }) || nein(K, 'teppich');
}
function platzDa(K, c, streng = true) {
const it = steht(K, c); const b = c.auf || K.haengt || K.flach ? null : benutzung(it); c.davor = null;
if (b) {
const werte = b.seiten.map((s) => platzVor(K.p, K.d, it, s, K.liste, b.werte).tief); const alle = b.alle && streng; c.davor = alle ? Math.min(...werte) : Math.max(...werte); c.seiten = werte;
const min = b.werte.knapp || Math.min(50, b.werte.gut * 0.6); if (c.davor < min) return nein(K, 'davor'); c.gut = b.werte.gut;
}
if (K.flach || c.auf || c.beweglich || (K.haengt && istBeweglich(it)) || (it.y0 || 0) >= RICHTWERTE.kopf) return true;
const neu = itemPolys(it).map((poly) => ({ poly, item: it }));
for (const o of Object.values(K.p.items)) {
const n = benutzung(o); if (!n) continue; const knapp = n.werte.knapp || 40;
const trifft = n.seiten.filter((s) => { const S = streifen(o, s, n.werte.gut); return neu.some((h) => mtv(h.poly, S)); }); if (!trifft.length) continue;
const art = artVon(o); const werte = { ...n.werte, anteil: VOLL.has(art) ? 0.95 : n.werte.anteil };   // alle Türen und Laden sollen aufgehen
const vor = (s, liste) => platzVor(K.p, K.d, o, s, liste, werte).tief; const seiten = n.alle ? trifft : n.seiten;
const nachher = seiten.map((s) => vor(s, [...K.liste, ...neu])); const v = n.alle ? Math.min(...nachher) : Math.max(...nachher);
if (v < n.werte.gut) c.stoert = (c.stoert || 0) + (n.werte.gut - v) / 8;
if (v < knapp && !(c.zu === o.id)) { const vorher = seiten.map((s) => vor(s, K.liste)); if (v < (n.alle ? Math.min(...vorher) : Math.max(...vorher)) - 1) { K.wem = o; return nein(K, 'nutzen'); } }
}
return true;
}
function wegeFrei(K, c) {
const it = steht(K, c); if (K.flach || c.auf || c.beweglich || (it.y0 || 0) >= RICHTWERTE.kopf || leuchteOf(it)?.ort === 'tisch') return true;
const k = karteVon(K); const weit = Float32Array.from(k.weit); const polys = itemPolys(it, true); const R = 45;
for (const poly of polys) {   // nur in der Nähe wird es enger
const b = box(poly); const i0 = Math.max(0, Math.floor((b.x0 - R - k.x0) / 5)); const i1 = Math.min(k.nx - 1, Math.ceil((b.x1 + R - k.x0) / 5)); const j0 = Math.max(0, Math.floor((b.y0 - R - k.y0) / 5)); const j1 = Math.min(k.ny - 1, Math.ceil((b.y1 + R - k.y0) / 5));
const e = poly.map((a, i) => { const q = poly[(i + 1) % poly.length]; const l = Math.hypot(q.x - a.x, q.y - a.y) || 1; return { a, l, ux: (q.x - a.x) / l, uy: (q.y - a.y) / l }; });
for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
const f = j * k.nx + i; if (!weit[f]) continue; const x = k.x0 + (i + 0.5) * 5; const y = k.y0 + (j + 0.5) * 5; let v = Infinity; let in_ = true;
for (const q of e) { const dx = x - q.a.x; const dy = y - q.a.y; const t = Math.max(0, Math.min(q.l, dx * q.ux + dy * q.uy)); v = Math.min(v, Math.hypot(dx - q.ux * t, dy - q.uy * t)); if (dx * -q.uy + dy * q.ux < 0) in_ = false; }
const w = in_ ? 0 : v + 2.5; if (w < weit[f]) weit[f] = w;
}
}
const eigen = []; const b = benutzung(it); if (b) for (const s of b.seiten) { const S = streifen(it, s, 30); const z = zelle(k, { x: (S[2].x + S[3].x) / 2, y: (S[2].y + S[3].y) / 2 }); if (z >= 0 && weit[z] >= 22) eigen.push({ zellen: [z] }); }
const raeume = k.ziele.map((z) => { const nr = k.rids.indexOf(z.id); let best = z.zellen[0]; for (let f = 0; f < weit.length; f++) if (k.raum[f] === nr && weit[f] > weit[best]) best = f; return { ...z, zellen: [best] }; });
const vergleich = (vorher, ziele, breite, frei = []) => { const n = zusammen(k, [...ziele, ...frei], breite, weit); for (let a = 0; a < ziele.length; a++) for (let q = a + 1; q < ziele.length; q++) if (vorher[a] >= 0 && vorher[a] === vorher[q] && (n[a] < 0 || n[a] !== n[q]) && !(ziele[a].item?.id === c.zu && c.zu) && !(ziele[q].item?.id === c.zu && c.zu)) { if (ziele[q].item) K.wem = (ziele[a].item?.wort && ziele[a].item) || ziele[q].item; return ziele[q].item ? 'nutzen' : 'weg'; } if (frei.length && ziele.length && !frei.some((_, i) => n[ziele.length + i] >= 0 && n.slice(0, k.tore.length + raeume.length).includes(n[ziele.length + i]))) return 'hin'; return null; };
const g = vergleich(K.vorher.breit, [...k.tore, ...raeume], RICHTWERTE.weg) || vergleich(K.vorher.schmal, [...k.tore, ...raeume, ...K.nutz], 40, eigen);
return g ? nein(K, g) : true;
}

const LAGE = {
schrank: { ecke: 16, mitte: 6 }, regal: { ecke: 12, mitte: 9, fenster: 2 }, kommode: { ecke: 3, mitte: 13, fenster: 9 }, tvboard: { ecke: -4, mitte: 14 }, sofa: { ecke: 0, mitte: 14, fenster: 4 }, sessel: { ecke: 6, mitte: 6, fenster: 4 },
bett: { ecke: 12, mitte: 5 }, doppelbett: { ecke: -20, mitte: 18 }, schreibtisch: { ecke: 4, mitte: 5, fenster: 18 }, garderobe: { ecke: 6, mitte: 7 }, konsole: { ecke: 0, mitte: 11, fenster: 5 }, bank: { ecke: 0, mitte: 8, fenster: 6 },
wc: { ecke: -3, mitte: 8 }, waschtisch: { ecke: -2, mitte: 10 }, wanne: { ecke: 10, mitte: 6, fenster: 4 }, dusche: { ecke: 20, mitte: 0 }, geraet: { ecke: 12, mitte: 0 }, kueche: { ecke: 8, mitte: 4 },
heizkoerper: { ecke: -6, mitte: 6, fenster: 24 }, bild: { ecke: -10, mitte: 14 }, spiegel: { ecke: -10, mitte: 12 }, esstisch: { ecke: -4, mitte: 6, fenster: 5 }, insel: { ecke: -20, mitte: -10 }, leuchte: { ecke: 8, mitte: 4 }, pflanze: { ecke: 16, mitte: 2, fenster: 5 }, staender: { ecke: 10, mitte: 2 }, box: { ecke: 6, mitte: 0 }, klein: { ecke: 12, mitte: 0 },
};
const ALLGEMEIN = { ecke: 6, mitte: 8, fenster: 3 };
const HAENGT = new Set(['bild', 'spiegel', 'wandschrank', 'haenge', 'haken', 'heizkoerper', 'teil']);
const UEBER = { bild: ['sofa', 'bett', 'kommode', 'konsole', 'schreibtisch', 'bank'], spiegel: ['waschtisch', 'konsole', 'kommode'], wandschrank: ['waschtisch'], haenge: ['kueche'], teil: ['wc', 'waschtisch', 'wanne', 'dusche'], fernseher: ['tvboard'] };

function mitName(h) { return h?.ecke ? `der ${h.ecke}wand` : h?.was && h.name ? h.name : h?.item ? nenne(h.item) : h?.name || (h?.was === 'fenster' ? 'dem Fenster' : null); }
function anWaenden(K, { flaechen = K.flaechen, gap = 0, seitlich = false } = {}) {
const { it, art } = K; const out = []; const L0 = LAGE[istDoppelbett(it) ? 'doppelbett' : K.ort === 'wand' ? 'bild' : art] || ALLGEMEIN; const drunter = K.ort === 'wand' ? (/spiegel/i.test(it.name) ? K.da('spiegel', 'wandschrank') : K.da('nachttisch')) : /dunst/i.test(it.name) ? K.da('kueche').filter((o) => /herd|kochfeld/i.test(o.name)) : UEBER[art] ? K.da(...UEBER[art]) : []; const lagen = [{ L: it.w, D: it.d, dreh: 0 }]; if (seitlich) lagen.push({ L: it.d, D: it.w, dreh: 90, minus: 3 }, { L: it.d, D: it.w, dreh: 270, minus: 3 });
if (leuchteOf(it)?.fuss) lagen.push({ L: it.d, D: it.w, dreh: 90, tief: 40 });   // Fuß an der Wand, der Bogen reicht in den Raum
const hart = [...K.obs, ...K.sperren]; const davor = (welche) => (K.haengt ? [] : Object.values(K.p.items).flatMap((o) => { const b = benutzung(o); return b?.werte[welche] ? b.seiten.map((s) => ({ poly: streifen(o, s, b.werte[welche] + 1), name: nenne(o), was: 'platz' })) : []; }));
const fenster = K.zonen.filter((z) => z.was === 'fenster');
for (const f of flaechen) for (const { L, D, dreh, minus = 0, tief = D } of lagen) {
if (L > f.len + 0.5) continue; const rot = rot360(rueckenRot(f.n) + dreh); const gesehen = new Set();
const dazu = (t, punkte, text, extra = {}) => { const key = Math.round(t); if (gesehen.has(key) && !extra.immer) return; gesehen.add(key); const e = gap + D / 2; out.push({ x: f.A.x + f.u.x * t + f.n.x * e, y: f.A.y + f.u.y * t + f.n.y * e, rot, f, t, punkte: 50 + punkte - minus, text: `an der ${f.name}wand${text ? `, ${text}` : ''}`, ...extra }); };
for (const o of drunter) { const q = (o.x - f.A.x) * f.u.x + (o.y - f.A.y) * f.u.y; const n = (o.x - f.A.x) * f.n.x + (o.y - f.A.y) * f.n.y; if (q < L / 2 || q > f.len - L / 2 || n < 0 || n > Math.max(o.w, o.d) / 2 + 12) continue; const oben = (o.y0 || 0) + o.h; const y0 = art === 'teil' || (it.y0 || 0) >= oben + 3 ? undefined : oben + (art === 'bild' ? 20 : 5); dazu(q, 34, `mittig über ${nenne(o)}`, { ...(y0 !== undefined ? { y0 } : {}), immer: true }); }
for (const [sperren, plus] of [[[...hart, ...davor('gut')], 4], [[...hart, ...davor('knapp')], 2], [hart, 0]]) for (const s of stuecke(f, gap + tief, sperren)) {
const frei = s.s1 - s.s0; if (frei < L - 0.3) continue; const m = (s.s0 + s.s1) / 2; const rest = (frei - L) / 2; const links = mitName(s.l); const rechts = mitName(s.r);
const rand = (h, seite) => { const t = seite ? s.s1 - L / 2 : s.s0 + L / 2; let q = plus; let text;
if (h?.ecke) { q += L0.ecke; text = `in der Ecke zur ${h.ecke}wand`; const bein = it.lform && (Math.cos(rad(rot)) * f.u.x + Math.sin(rad(rot)) * f.u.y > 0) === !!seite; if (bein) q += 25; if (istDoppelbett(it) && !dreh) q -= 5; } else if (h?.item && !h.was) { q += art === 'kueche' && artVon(h.item) === 'kueche' ? 22 : 2; text = `direkt neben ${nenne(h.item)}`; } else { const v = seite ? f.u : { x: -f.u.x, y: -f.u.y }; text = mitName(h) ? `neben ${mitName(h)}` : `ganz ${LICH[Math.abs(v.x) > Math.abs(v.y) ? (v.x > 0 ? 'east' : 'west') : v.y > 0 ? 'south' : 'north']}`; }
if (seitlich && dreh) { const kopf = (Math.sin(rad(rot)) * f.u.x - Math.cos(rad(rot)) * f.u.y > 0) === !!seite; q += kopf && h?.ecke ? 6 : -8; }   // liegt längs an der Wand: Kopf in die Ecke
dazu(t, q, text); };
if (rest < 4) { dazu(m, plus + 6 + Math.max(0, h2(L0, s)), s.l?.ecke && s.r?.ecke ? 'von Wand zu Wand' : links && rechts ? `genau zwischen ${links} und ${rechts}` : 'genau eingepasst'); } else {
dazu(m, plus + L0.mitte - (rest < 25 ? 8 : 0), links && rechts ? (s.l.ecke && s.r.ecke ? 'mittig' : `mittig zwischen ${links} und ${rechts}`) : 'mittig im freien Stück'); rand(s.l, 0); rand(s.r, 1);
}
for (const z of fenster) { if (!f.wids.includes(z.wid)) continue; const v = imStreifen(f, z.poly, 20); if (!v) continue; const t = (v[0] + v[1]) / 2; if (t - L / 2 >= s.s0 - 0.3 && t + L / 2 <= s.s1 + 0.3) dazu(t, plus + (L0.fenster ?? 0) + (art === 'vorhang' ? 40 + (v[1] - v[0]) / 20 : 0), art === 'vorhang' ? `am Fenster ${z.id}` : `mittig unter dem Fenster ${z.id}`, { immer: true }); }
if (f.len / 2 - L / 2 >= s.s0 && f.len / 2 + L / 2 <= s.s1) dazu(f.len / 2, plus + L0.mitte - 1, 'in der Wandmitte');
}
}
return out;
}
const h2 = (L0, s) => (s.l?.ecke || s.r?.ecke ? L0.ecke / 2 : 0);

function beiPartner(K) {
const { it, art } = K; const out = []; const dazu = (P, rot, punkte, text, extra = {}) => out.push({ ...P, rot: rot360(rot), punkte: 50 + punkte, text, ...extra });
const fuss = leuchteOf(it)?.fuss;
if (art === 'nachttisch') for (const o of K.da('bett')) for (const s of [-1, 1]) dazu(lokal(o, s * (o.w / 2 + it.w / 2 + 3), -o.d / 2 + it.d / 2), o.rot || 0, 40, `${daneben(o, s)} am Kopfende`, { zu: o.id });
if (art === 'couchtisch') for (const o of K.da('sofa')) { const l = o.lform; const cx = l ? -(l.leg * o.w) / 2 : 0; const vorn = l ? -o.d / 2 + l.back * o.d : o.d / 2; for (const g of [42, 35]) dazu(lokal(o, cx, vorn + g + it.d / 2), o.rot || 0, 40 + (g === 42 ? 1 : 0), `vor ${nenne(o)}`, { zu: o.id }); }
if (art === 'couchtisch' && !out.length) for (const o of K.da('sessel')) dazu(lokal(o, 0, o.d / 2 + 40 + it.d / 2), o.rot || 0, 30, `vor ${nenne(o)}`, { zu: o.id });
if (art === 'beistelltisch') for (const o of K.da('sofa', 'sessel', 'bett')) for (const s of [-1, 1]) dazu(lokal(o, s * (o.w / 2 + it.w / 2 + 3), -o.d / 2 + it.d / 2 + 12), o.rot || 0, artVon(o) === 'bett' ? 15 : 30, daneben(o, s), { zu: o.id });
if (art === 'stuhl' || art === 'bank') {
const hoch = /barhocker/i.test(it.name);
for (const o of hoch ? K.da('insel', 'kueche') : K.da('esstisch', 'schreibtisch')) {
const tisch = artVon(o) === 'esstisch'; const n = (len) => (art === 'bank' ? 1 : Math.max(1, Math.floor((len - 10) / Math.max(56, it.w + 4))));
const platz = (len) => { const c = n(len); return Array.from({ length: c }, (_, i) => ((i + 0.5) / c - 0.5) * len * (c > 1 ? 0.96 : 1)); };
for (const s of hoch && artVon(o) === 'kueche' ? [1] : [-1, 1]) for (const x of platz(o.w)) dazu(lokal(o, x, s * (o.d / 2 + it.d / 2 + 2)), (o.rot || 0) + (s < 0 ? 0 : 180), (tisch ? 40 : hoch ? 36 : 28) - Math.abs(x) / 60 - (s > 0 ? 0.5 : 0), `an ${nenne(o)}`, { zu: o.id, beweglich: true });
if (tisch) for (const s of [-1, 1]) for (const y of platz(o.d).slice(0, 2)) dazu(lokal(o, s * (o.w / 2 + it.d / 2 + 2), y), (o.rot || 0) + (s < 0 ? 270 : 90), 25, `an der Stirnseite von ${nenne(o)}`, { zu: o.id, beweglich: true });
}
}
if (art === 'buerostuhl') for (const o of K.da('schreibtisch', 'esstisch')) for (const s of [1, -1]) { const l = o.lform; const y = l && s > 0 ? -o.d / 2 + l.back * o.d : (s * o.d) / 2; dazu(lokal(o, l ? -(l.leg * o.w) / 2 : 0, y + s * (it.d / 2 + 3)), (o.rot || 0) + (s < 0 ? 0 : 180), artVon(o) === 'schreibtisch' ? 40 : 15, `am ${nenne(o)}`, { zu: o.id, beweglich: true }); }
if (art === 'sessel') for (const o of K.da('sofa')) {
const t = K.da('couchtisch').sort((a, b) => Math.hypot(a.x - o.x, a.y - o.y) - Math.hypot(b.x - o.x, b.y - o.y))[0]; const M = t || { ...o, ...lokal(o, 0, o.d / 2 + 75), w: 100, d: 60 }; const R = { ...M, rot: o.rot || 0 };
for (const [dx, dy, dr, q] of [[-1, 0, 270, 30], [1, 0, 90, 30], [0, 1, 180, 26]]) for (const w of [0, 25]) dazu(lokal(R, dx * (M.w / 2 + 45 + it.d / 2), dy * (M.d / 2 + 45 + it.d / 2)), (o.rot || 0) + dr + (dx ? dx * w : 0), q - (w ? 1 : 0), `${dy ? 'gegenüber von' : 'schräg neben'} ${nenne(o)}`, { zu: o.id });
}
if (K.ort === 'boden' || (art === 'leuchte' && !K.ort)) for (const o of K.da('sofa', 'sessel', 'bett', 'schreibtisch')) {
const plus = { sofa: 32, sessel: 26, bett: 18, schreibtisch: 14 }[artVon(o)] - (K.da('leuchte').some((l) => l.y0 < 20 && Math.hypot(l.x - o.x, l.y - o.y) < Math.max(o.w, o.d) / 2 + 60) ? 18 : 0);
if (o.lform && o.lform.leg < 1) for (const [x, dr] of [[0.5 - o.lform.leg / 2, 180], [0.5 - o.lform.leg / 2, 270]]) {   // vor dem Ende des langen Schenkels
if (!fuss) { if (dr === 180) dazu(lokal(o, x * o.w, o.d / 2 + it.d / 2 + 6), o.rot || 0, plus - 2, `am Ende von ${nenne(o)}`, { zu: o.id }); continue; }
const F = lokal(o, dr === 180 ? o.w / 2 - ((fuss[1] - fuss[0]) * it.w) / 2 - 8 : x * o.w, o.d / 2 + it.d / 2 + (dr === 270 ? 6 : 2)); const rot = (o.rot || 0) + dr; const v = lokal({ x: 0, y: 0, rot }, ((fuss[0] + fuss[1]) / 2) * it.w, 0); dazu({ x: F.x - v.x, y: F.y - v.y }, rot, plus + (dr === 270 ? 3 : 0), `am Ende von ${nenne(o)}`, { zu: o.id });
}
for (const s of [-1, 1]) for (const vor of artVon(o) === 'bett' ? [0] : [0, 25, 50]) {
if (fuss) { const f = ((fuss[0] + fuss[1]) / 2) * it.w; const F = lokal(o, s * (o.w / 2 + ((fuss[1] - fuss[0]) * it.w) / 2 + 5), -o.d / 2 + it.d / 2 + 6 + vor); const rot = (o.rot || 0) + (s < 0 ? 0 : 180); const v = lokal({ x: 0, y: 0, rot }, f, 0); dazu({ x: F.x - v.x, y: F.y - v.y }, rot, plus + 4 - vor / 10, `${daneben(o, s)}, der Schirm darüber`, { zu: o.id }); } else dazu(lokal(o, s * (o.w / 2 + it.w / 2 + 6), -o.d / 2 + it.d / 2 + 8 + vor), o.rot || 0, plus - vor / 10, daneben(o, s), { zu: o.id });
}
}
if (art === 'pflanze' || art === 'box') for (const o of K.da(art === 'box' ? 'tvboard' : 'sofa', 'tvboard', 'kommode')) for (const s of [-1, 1]) dazu(lokal(o, s * (o.w / 2 + it.w / 2 + 6), -o.d / 2 + it.d / 2 + 3), o.rot || 0, art === 'box' ? 30 : 6, daneben(o, s), { zu: o.id });
if (art === 'teppich') {
for (const o of K.da('sofa')) { const t = K.da('couchtisch').sort((a, b) => Math.hypot(a.x - o.x, a.y - o.y) - Math.hypot(b.x - o.x, b.y - o.y))[0]; const vorn = o.lform ? -o.d / 2 + o.lform.back * o.d : o.d / 2; const P = t || lokal(o, o.lform ? -(o.lform.leg * o.w) / 2 : 0, vorn + it.d / 2 - 25); dazu({ x: P.x, y: P.y }, o.rot || 0, 40, `unter der Sitzgruppe bei ${nenne(o)}`, { unter: true }); }
for (const o of K.da('esstisch')) if (it.w >= o.w + 60 && it.d >= o.d + 60) dazu({ x: o.x, y: o.y }, o.rot || 0, 22, `unter ${nenne(o)}`, { unter: true });
for (const o of K.da('bett').filter(istDoppelbett)) for (const v of [10, -5, -20, -40]) dazu(lokal(o, 0, it.d / 2 + v), o.rot || 0, 30 + v / 10, `unter dem Fußende von ${nenne(o)}`, { unter: true });
}
return out;
}

const TRAEGT = [[/monitor|laptop/i, ['schreibtisch', 'esstisch']], [/mikrowelle|toaster|kaffee|siebträger/i, ['kueche', 'insel']], [/aufsatzbecken/i, ['waschtisch', 'kommode']], [/nachttischleuchte/i, ['nachttisch']], [/leuchte|lampe/i, ['nachttisch', 'beistelltisch', 'kommode', 'konsole', 'schreibtisch', 'regal']], [/fernseher/i, ['tvboard', 'kommode']], [/./, ['kommode', 'konsole', 'couchtisch', 'esstisch', 'regal', 'tvboard', 'schreibtisch', 'beistelltisch']]];
function aufMoebel(K) {
const { it, p } = K; const out = []; const arten = TRAEGT.find(([r]) => r.test(it.name))[1];
for (const o of K.da(...arten)) {
const oben = (o.y0 || 0) + o.h; const spuele = /spüle|kochfeld|herd|hochschrank|kühlschrank|einbauwand/i.test(o.name); if (oben < 25 || oben > 125 || spuele || it.w > o.w + 4 || it.d > o.d + 4) continue;
const kopf = -o.d / 2 + it.d / 2 + 3;   // hinten an der Wand
for (const [x, q] of [[0, 3], [-o.w / 2 + it.w / 2 + 5, 1], [o.w / 2 - it.w / 2 - 5, 0]]) {
const P = lokal(o, x, Math.min(kopf, 0)); const neu = itemPoly({ ...it, ...P, rot: o.rot });
if (Object.values(p.items).some((v) => v.id !== o.id && (v.y0 || 0) < oben + it.h - 0.5 && (v.y0 || 0) + v.h > oben + 0.5 && itemPolys(v).some((a) => mtv(a, neu)))) continue;
out.push({ ...P, rot: o.rot || 0, y0: oben, auf: o.id, punkte: 90 - arten.indexOf(artVon(o)) * 5 + (/laptop|monitor|fernseher/i.test(it.name) ? q * 2 : -q), text: `auf ${nenne(o)}` });
}
}
return out;
}

const UEBLICH = [[/fernseher/i, 'TV-Board, Sideboard oder Kommode'], [/monitor|laptop/i, 'ein Schreibtisch'], [/mikrowelle|toaster|kaffee|siebträger/i, 'Unterschrank oder Kücheninsel'], [/aufsatzbecken/i, 'Waschtisch oder Kommode'], [/nachttischleuchte/i, 'ein Nachttisch'], [/leuchte|lampe/i, 'Nachttisch, Beistelltisch, Kommode, Sideboard oder Schreibtisch'], [/./, 'Kommode, Sideboard, Couchtisch oder Regal']];
function ohneTraeger(K) {
const was = UEBLICH.find(([r]) => r.test(K.it.name))[1]; const tv = K.art === 'fernseher';
return `${nenne(K.it)} braucht ein Möbel mit freier Fläche, üblich: ${was}. In ${K.p.rooms[K.rid].name} ist keines frei. Erst eines hinstellen${tv ? ', an die Wand hängen (wall)' : ''} oder die Lage selbst angeben (x, y).`;
}

function vorhaenge(K, flaechen, fest) {
const { it, d, rid } = K; const out = []; const frei = K.zonen.filter((z) => z.was === 'fenster' || z.glas); const r = d.rooms[rid];
for (const f of flaechen) {
const fen = frei.filter((z) => f.wids.includes(z.wid)).map((z) => ({ id: z.id, v: imStreifen(f, z.poly, 20) })).filter((q) => q.v).map((q) => ({ ids: [q.id], a: q.v[0], b: q.v[1], flaeche: ((q.v[1] - q.v[0]) * K.p.openings[q.id].height) })).sort((x, y) => x.a - y.a); const gruppen = [];
for (const q of fen) { const v = gruppen.at(-1); if (v && q.a - v.b < 80) { v.ids.push(...q.ids); v.b = q.b; v.flaeche += q.flaeche; } else gruppen.push({ ...q, ids: [...q.ids] }); }   // so nah, dass sich zwei Vorhänge träfen
for (const g of [...gruppen, ...gruppen.filter((q) => q.ids.length > 1).flatMap((q) => fen.filter((x) => q.ids.includes(x.ids[0])).map((x) => ({ ...x, minus: 15 })))]) for (const rand of fest.w ? [0] : [20, 12, 5]) {
const [von, bis] = fest.w ? [(g.a + g.b - it.w) / 2, (g.a + g.b + it.w) / 2] : [Math.max(0, g.a - rand), Math.min(f.len, g.b + rand)]; const w = bis - von; const t = (von + bis) / 2; const P = (u, n) => ({ x: f.A.x + f.u.x * u + f.n.x * n, y: f.A.y + f.u.y * u + f.n.y * n }); const M = P(t, it.d / 2); if (t - w / 2 < -0.5 || t + w / 2 > f.len + 0.5) continue;
const decke = Math.min(...[-1, 0, 1].flatMap((k) => [1, it.d].map((n) => { const q = P(t + (k * (w - 2)) / 2, n); return r.ceilingAt.fn(q.x, q.y); }))) - K.boden; const h = fest.h ? it.h : Math.min(it.h, Math.floor(decke - 3));
out.push({ ...M, rot: rueckenRot(f.n), f, t, w, h, beweglich: true, punkte: 80 + (rand - 20) / 4 - (g.minus || 0) + Math.min(15, g.flaeche / 1000), text: g.ids.length > 1 ? `über den Fenstern ${g.ids.join(' und ')}` : `mittig am Fenster ${g.ids[0]}` });
}
}
return out;
}

function freiImRaum(K) {
const { it, art, d, rid } = K; const k = karteVon(K); const b = box(d.rooms[rid].inner); const out = []; const rand = art === 'esstisch' ? 75 : art === 'teppich' ? 0 : 80; const R = groessteFlaeche(K, art === 'teppich');
const orte = new Map(); const dazu = (x, y, q, text) => { const key = `${Math.round(x / 5)}/${Math.round(y / 5)}`; if (!orte.has(key)) orte.set(key, { x, y, q, text }); };
if (R) dazu((R.x0 + R.x1) / 2, (R.y0 + R.y1) / 2, 14, 'mitten in der freien Fläche'); const m = mid(b); dazu(m.x, m.y, 8, 'in der Raummitte');
for (let y = b.y0 + 20; y < b.y1; y += 25) for (let x = b.x0 + 20; x < b.x1; x += 25) dazu(x, y, 0, null);
const M = R ? { x: (R.x0 + R.x1) / 2, y: (R.y0 + R.y1) / 2 } : m; const solid = art === 'teppich' ? Object.values(K.p.items).filter((o) => itemSolid(o) && (o.y0 || 0) < 20 && !istBeweglich(o)).flatMap((o) => itemPolys(o).map((poly) => ({ poly, k: ['bett', 'sofa', 'couchtisch', 'esstisch', 'schreibtisch'].includes(artVon(o)) ? 0.15 : 1 }))) : [];
if (R && art === 'teppich') for (const [w, t] of [[it.w, it.d], [it.d, it.w]]) for (const x of [R.x0 + w / 2, R.x1 - w / 2, (R.x0 + R.x1) / 2]) for (const y of [R.y0 + t / 2, R.y1 - t / 2, (R.y0 + R.y1) / 2]) dazu(x, y, 12, 'in der freien Fläche');
for (const o of orte.values()) for (const rot of Math.abs(it.w - it.d) < 5 ? [0] : [0, 90]) {
const c = { x: o.x, y: o.y, rot }; const z = zelle(k, c); if (z < 0 || !k.innen[z]) continue; const it1 = steht(K, c); const e = box(itemPoly(it1));
let q = (art === 'teppich' ? 44 : 62) + o.q - Math.hypot(o.x - M.x, o.y - M.y) / 12 + ((b.x1 - b.x0 >= b.y1 - b.y0) === (rot === 0) ? 2 : 0);
if (rand) { const gross = itemPoly({ ...it1, w: it.w + 2 * rand, d: it.d + 2 * rand }); if (K.liste.some((h) => mtv(gross, h.poly))) q -= 32; } else if (solid.length) q -= solid.reduce((s, a) => { const v = mtv(a.poly, itemPoly(it1)); return s + (v ? a.k * (8 + Math.hypot(v.x, v.y) / 3) : 0); }, 0);
const naeher = HIMMEL.map(([n, x, y]) => [n, x > 0 ? b.x1 - e.x1 : x < 0 ? e.x0 - b.x0 : y > 0 ? b.y1 - e.y1 : e.y0 - b.y0]).sort((u, v) => u[1] - v[1])[0];
out.push({ ...c, punkte: q, text: o.text || `frei im Raum, ${Math.round(naeher[1])} cm vor der ${naeher[0]}wand` });
}
return out;
}
export function groessteFlaeche(K, flach = false) {
const k = karteVon(K); const nr = k.rids.indexOf(K.rid); const zu = new Uint8Array(k.nx * k.ny);
const alle = [...K.zonen.filter((z) => !flach && ['tür', 'treppe', 'schranktür', 'dusche', 'duscheingang', 'feuer'].includes(z.was)), ...Object.values(K.p.items).filter((o) => itemSolid(o) && (o.y0 || 0) < 60).flatMap((o) => itemPolys(o).map((poly) => ({ poly })))];
for (const { poly } of alle) { const b = box(poly); for (let y = b.y0 + 2.5; y < b.y1; y += 5) for (let x = b.x0 + 2.5; x < b.x1; x += 5) if (pointInPoly({ x, y }, poly)) { const c = zelle(k, { x, y }); if (c >= 0) zu[c] = 1; } }
const h = new Int32Array(k.nx + 1); let best = null;
for (let j = 0; j < k.ny; j++) {
const stack = [];
for (let i = 0; i <= k.nx; i++) {
const c = j * k.nx + i; if (i < k.nx) h[i] = k.raum[c] === nr && !k.zu[c] && !zu[c] ? h[i] + 1 : 0; const v = i < k.nx ? h[i] : 0; let s = i;
while (stack.length && stack.at(-1)[1] >= v) { const [a, q] = stack.pop(); const F = q * (i - a); if (q && (!best || F > best.F)) best = { F, i0: a, i1: i, j0: j - q + 1, j1: j + 1 }; s = a; }
stack.push([s, v]);
}
}
return best && { x0: k.x0 + best.i0 * 5, x1: k.x0 + best.i1 * 5, y0: k.y0 + best.j0 * 5, y1: k.y0 + best.j1 * 5 };
}

function bewerten(K, c) {
let q = c.punkte; const { it, art } = K; const st = steht(K, c);
if (c.davor !== null && c.davor !== undefined) { q += Math.min(c.davor, 200) / 20; if (c.davor < c.gut) q -= 40 * (1 - c.davor / c.gut); if (istDoppelbett(it)) q += c.seiten.reduce((s, v) => s + Math.min(v, 90) / 12, 0); }
q -= Math.min(20, c.stoert || 0);
if (c.f && !K.haengt) {   // schmale Ritzen neben großen Möbeln, hohe Möbel am Fenster
const e = box(itemPoly(st)); const fen = it.h > 120 && K.zonen.some((z) => z.was === 'fenster' && c.f.wids.includes(z.wid) && mtv([{ x: e.x0 - 15, y: e.y0 - 15 }, { x: e.x1 + 15, y: e.y0 - 15 }, { x: e.x1 + 15, y: e.y1 + 15 }, { x: e.x0 - 15, y: e.y1 + 15 }], z.poly)); if (fen) q -= 6;
if (art === 'sofa' || art === 'tvboard') for (const o of K.da(art === 'sofa' ? 'tvboard' : 'sofa')) {   // Sofa und Fernseher schauen sich an
const n = { x: -Math.sin(rad(o.rot || 0)), y: Math.cos(rad(o.rot || 0)) }; const dx = c.x - o.x; const dy = c.y - o.y; const weit = dx * n.x + dy * n.y; const quer = Math.abs(dx * n.y - dy * n.x);
if (c.f.n.x * n.x + c.f.n.y * n.y < -0.9 && weit > 120) q += Math.max(0, 34 - quer / 6);
}
const tor = K.zonen.filter((z) => z.was === 'tür'); if ((art === 'bett' || art === 'sofa') && tor.length) q += Math.min(6, Math.min(...tor.map((z) => { const m = mid(box(z.poly)); return Math.hypot(m.x - c.x, m.y - c.y); })) / 80);
if ((art === 'garderobe' || art === 'haken') && tor.length) q += Math.max(0, 8 - Math.min(...tor.map((z) => { const m = mid(box(z.poly)); return Math.hypot(m.x - c.x, m.y - c.y); })) / 40);
}
return q;
}

const NICHT = new Set(['podest', 'treppe', 'bauteil', 'bruestung']);
const FREI = new Set(['esstisch', 'insel', 'teppich']);
export const suchtPlatz = (it) => !NICHT.has(artVon(it)) || !!leuchteOf(it);

export function suchePlatz(p, d, it, { rid, wand = null, gap = 0, ohne = [], anzahl = 4, rot = null, nurDazu = false, fest = {} } = {}) {
const K = aufgabe(p, d, it, rid, ohne); const { art } = K; K.haengt = HAENGT.has(art) || K.ort === 'wand';
let liste = []; K.nurDazu = nurDazu;
if (K.ort === 'decke') return { stellen: [anDerDecke(K)], K };
const flaechen = wand ? K.flaechen.filter((f) => f.wids.some((w) => wand.includes(w))) : K.flaechen;
const amWand = () => anWaenden(K, { flaechen, gap, seitlich: art === 'bett' && !istDoppelbett(it) });
if (art === 'vorhang') { liste = vorhaenge(K, flaechen, fest); if (!liste.length) return { stellen: [], absage: `In ${p.rooms[rid].name} ist ${wand && flaechen[0] ? `an der ${flaechen[0].name}wand ` : ''}kein Fenster für ${nenne(it)}.`, K }; }
else if (wand) liste = [...amWand(), ...(gap ? [] : beiPartner(K).filter((c) => flaechen.some((f) => { const e = itemPoly(steht(K, c)).map((q) => (q.x - f.A.x) * f.n.x + (q.y - f.A.y) * f.n.y); return Math.abs(Math.min(...e)) < 8; })))];
else if (K.ort === 'tisch' || art === 'aufsatz' || art === 'fernseher') { liste = aufMoebel(K); if (!liste.length) return { stellen: [], absage: ohneTraeger(K), K }; } else {
liste = beiPartner(K); if (FREI.has(art)) liste.push(...freiImRaum(K)); if (art !== 'teppich' && !(nurDazu && liste.length)) liste.push(...amWand());
}
if (wand) for (const c of liste) if (c.text.endsWith('in der Wandmitte')) c.punkte += 60;   // wie immer, wenn sie frei ist
if (wand && art === 'fernseher' && !fest.y0) for (const c of liste) if (!c.auf) c.y0 = 95;   // hängt ohne Möbel darunter in Augenhöhe
if (rot !== null) liste = liste.filter((c) => Math.abs(((c.rot - rot + 540) % 360) - 180) < 1);
const gut = liste.filter((c) => passt(K, c)); let stellen = waehle(K, gut, anzahl, true); if (!stellen.length && istDoppelbett(it)) stellen = waehle(K, gut, anzahl, false);
return stellen.length ? { stellen, K } : { stellen, absage: absage(K, flaechen, wand, gut.length), K };
}
function waehle(K, gut, anzahl, streng) {
const da = gut.map((c) => ({ ...c })).filter((c) => platzDa(K, c, streng)); for (const c of da) c.wert = bewerten(K, c); da.sort((a, b) => b.wert - a.wert || a.x - b.x || a.y - b.y);
const out = []; let n = 0; const id = K.it.id || 'neu';
for (const c of da) {
if (out.length >= anzahl || n > 60) break; if (out.some((o) => Math.hypot(o.x - c.x, o.y - c.y) < Math.max(K.art === 'teppich' ? 70 : 40, Math.min(K.it.w, 90)) || o.text === c.text)) continue; n++;
if (!wegeFrei(K, c)) continue; const it = { ...steht(K, c), id };
if (!c.auf && !K.flach && problems({ ...K.p, items: { ...K.p.items, [id]: it } }, K.d, { nur: id }).length) { nein(K, 'stoss'); continue; }
if (schutzHinweise({ ...K.p, items: { ...K.p.items, [id]: it } }, K.d, { nur: id }).length) { nein(K, 'nutzen'); continue; }   // neue Dusche oder neuer Ofen: es darf nichts darin stehen
out.push(c);
}
return out;
}
function anDerDecke(K) {
const l = leuchteOf(K.it); if (l?.schirm || l?.lang) { const belegt = (o) => Object.values(K.p.items).some((v) => leuchteOf(v)?.ort === 'decke' && Math.hypot(v.x - o.x, v.y - o.y) < 60); const o = K.da('esstisch', 'insel').find((q) => !belegt(q)); if (o) return { x: o.x, y: o.y, rot: ((o.rot || 0) + (o.d > o.w ? 90 : 0)) % 360, text: `über ${nenne(o)}` }; }
const r = K.d.rooms[K.rid]; const b = box(r.inner); const m = mid(b); const rot = l?.lang && b.y1 - b.y0 > b.x1 - b.x0 ? 90 : 0;   // Längliches läuft mit dem Raum
if (pointInPoly(m, r.inner)) return { ...m, rot, text: 'in der Raummitte' };
const z = karteVon(K).ziele.find((q) => q.id === K.rid); return { ...(z ? punkt(K.karte, z.zellen[0]) : m), rot, text: 'mitten im Raum' };
}

const mass = (a, b) => `${Math.floor(a + 0.5)} × ${Math.floor(b + 0.5)}`;
function bestesStueck(K, flaechen, L, D, sperren) {
let best = null;
for (const f of flaechen) for (let t = 20; t <= Math.max(D, 20) + 0.1; t = t + 5 > D && t < D ? D : t + 5) for (const s of stuecke(f, t, sperren)) { const len = s.s1 - s.s0; if (len < 20) continue; const q = Math.min(1, len / L) * Math.min(1, t / D); if (!best || q > best.q + 0.001) best = { q, len, tief: t, f }; }
return best;
}
const WO = { tür: 'vor Tür', fenster: 'vor Fenster', treppe: 'an der Treppe', dusche: 'in der Dusche', duscheingang: 'vor der Dusche', feuer: 'vor dem Ofen', nass: 'zu nah an Dusche oder Wanne', nische: 'vor einer Nische', schranktür: 'im Schwenkbereich von Schranktüren' };
const sperrText = (K) => { const R = box(K.d.rooms[K.rid].inner); const l = [...new Set(K.sperren.filter((z) => { const b = box(z.poly); return b.x1 > R.x0 + 1 && b.x0 < R.x1 - 1 && b.y1 > R.y0 + 1 && b.y0 < R.y1 - 1; }).map((z) => WO[z.was]).filter(Boolean))].map((t, i, a) => (i && t.startsWith('vor ') && a[i - 1].startsWith('vor ') ? t.slice(4) : t)); return l.length > 1 ? `${l.slice(0, -1).join(', ')} oder ${l.at(-1)}` : l[0] || 'dort'; };
function absage(K, flaechen, wand, passend) {
const { it, d, rid, p } = K; const name = p.rooms[rid].name; const M = `${mass(it.w, it.d)} cm`; const hart = [...K.obs, ...K.sperren]; const wo = wand && flaechen[0] ? ` an der ${flaechen[0].name}wand` : ''; const g = K.gruende;
if (wand && !flaechen.length) return `An dieser Seite hat ${name} keine Wand, an der etwas stehen kann.`;
if (K.art === 'vorhang') return `Kein Platz für ${nenne(it)}${wo} in ${name}: ${K.an ? `${nenne(K.an)} steht am Fenster im Weg` : 'neben den Fenstern ist zu wenig Wand'}. Schmaler mit width.`;
const kopf = `Kein Platz für ${nenne(it)} (${M})${wo} in ${name}`; const s = bestesStueck(K, flaechen, it.w, it.d, hart);
if (!passend && K.nurDazu) return `Am Tisch in ${name} ist kein Platz mehr für ${nenne(it)}.`;
if (!passend) {
const roh = bestesStueck(K, flaechen, it.w, it.d, K.obs); const zone = roh && roh.q > 0.999; const F = FREI.has(K.art) || !s ? groessteFlaeche(K) : null;
const grund = g.get('decke') && zone && s?.q > 0.999 ? `die Decke ist dort zu niedrig für ${r1(it.h)} cm Höhe` : zone && !(s?.q > 0.999) ? `nur ${sperrText(K)} wäre genug frei` : null;
const rest = s && s.q < 0.999 ? `frei sind höchstens ${mass(s.len, s.tief)} cm an der ${s.f.name}wand` : F ? `größte freie Fläche ${mass(F.x1 - F.x0, F.y1 - F.y0)} cm` : null;
return `${kopf}: ${[grund, rest].filter(Boolean).join(', ') || 'alles belegt'}.`;
}
const max = [...g].filter(([k]) => ['davor', 'nutzen', 'weg', 'hin'].includes(k)).sort((a, b) => b[1] - a[1])[0]?.[0];
const text = { davor: 'es passt zwar hin, aber davor bliebe zu wenig Platz', nutzen: `dann käme man nicht mehr an ${K.wem ? K.wem.wort || nenne(K.wem) : 'die Möbel daneben'}`, weg: `dann bliebe kein Weg von ${RICHTWERTE.weg} cm frei`, hin: 'man käme nicht mehr hin' }[max] || 'es stößt überall an';
return `${kopf}: ${text}${s && s.q < 0.999 ? `, frei sind höchstens ${mass(s.len, s.tief)} cm an der ${s.f.name}wand` : ''}.`;
}

export function freieStellen(p, d, rid) {
const K = aufgabe(p, d, { id: 'frei', name: 'Möbel', w: 60, d: 30, h: 30, y0: 0 }, rid, []); const r = d.rooms[rid]; const waende = [];
const fuer = (h) => [...obstaclesFor(K.p, { id: 'frei', w: 60, d: 30, h, y0: 0, x: 1e6, y: 1e6 }), ...K.zonen.filter((z) => z.z0 < h - 0.5 && z.z1 > 0.5)];
const niedrig = fuer(35); const hoch = fuer(200);
for (const f of K.flaechen) for (const s of stuecke(f, 25, niedrig)) {
const len = s.s1 - s.s0; if (len < 30) continue;
let tief = 25; for (let t = 30; t <= 120; t += 5) { if (!stuecke(f, t, niedrig).some((q) => q.s0 <= s.s0 + 6 && q.s1 >= s.s1 - 6)) break; tief = t; }
const P = (t, n) => ({ x: f.A.x + f.u.x * t + f.n.x * n, y: f.A.y + f.u.y * t + f.n.y * n }); let decke = Infinity; for (let t = s.s0 + 2; t < s.s1; t += 20) for (const n of [2, 40]) { const q = P(t, n); if (pointInPoly(q, r.inner)) decke = Math.min(decke, r.ceilingAt.fn(q.x, q.y) - K.boden); }
const grenzen = []; let h = decke;
for (const z of [...K.zonen.filter((q) => q.was === 'fenster').map((q) => ({ poly: q.poly, z0: q.z0 - HUELLE, name: `Fenster ${q.id}` })), ...Object.values(K.p.items).filter((o) => itemSolid(o) && o.y0 > 35).flatMap((o) => itemPolys(o).map((poly) => ({ poly, z0: o.y0, name: nenne(o) })))]) { const v = imStreifen(f, z.poly, 25); if (v && v[1] > s.s0 + 3 && v[0] < s.s1 - 3) { h = Math.min(h, z.z0); grenzen.push(z.name); } }
const hohe = h < 200 && decke > 200 ? stuecke(f, 25, hoch).filter((q) => q.s0 >= s.s0 - 1 && q.s1 <= s.s1 + 1 && q.s1 - q.s0 >= 30).map((q) => q.s1 - q.s0) : [];
waende.push({ wand: f.name, len, tief, hoch: h, von: mitName(s.l), bis: mitName(s.r), grenzen, hohe, mitte: P((s.s0 + s.s1) / 2, 0) });
}
return { waende: waende.sort((a, b) => b.len - a.len), flaeche: groessteFlaeche(K), K };
}
export function freiText(p, d, rid) {
const f = freieStellen(p, d, rid); const m = (v) => String(Math.round(v)); const b = box(d.rooms[rid].inner);
const zeilen = f.waende.map((w) => `  ${w.wand}wand: ${m(w.len)} lang, bis ${w.tief >= 120 ? '120+' : w.tief} tief, bis ${m(w.hoch)} hoch${w.von && w.bis ? `, zwischen ${w.von} und ${w.bis}` : ''}${w.grenzen.length ? ` (darüber ${[...new Set(w.grenzen)].join(', ')}${w.hohe.length ? `; für Hohes ${w.hohe.map(m).join(' und ')} lang` : ''})` : ''}`);
return [`${p.rooms[rid].name} · innen ${m(b.x1 - b.x0)} × ${m(b.y1 - b.y0)} · freie Wandstücke (ohne Tür- und Schranktürbereiche):`, ...(zeilen.length ? zeilen : ['  keine ab 30 cm']), f.flaeche ? `Größte freie Fläche: ${m(f.flaeche.x1 - f.flaeche.x0)} × ${m(f.flaeche.y1 - f.flaeche.y0)} (Mitte ${m((f.flaeche.x0 + f.flaeche.x1) / 2)}/${m((f.flaeche.y0 + f.flaeche.y1) / 2)})` : 'Keine freie Fläche'].join('\n');
}
