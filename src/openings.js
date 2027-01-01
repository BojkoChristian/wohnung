import { wallLen, freeOpeningPos, openingDefaults } from './model.js';
import { wallTopAt, topBreaks, wallZ } from './rooms.js';
import { wallFace, chainAt, growSpan, clearPos, clearGap, snapSpan } from './wallspan.js';
import { maxTiefe, isNiche, MIN_TIEFE, MIN_REST } from './nische.js';

export const LINTEL = 3;     // so viel Wand bleibt über einer Öffnung stehen (wie in view3d.js)
export const MIN_SIZE = 20;  // kleinste Breite und Höhe

export const OPENING_SIZES = {
window: [[60, 60, 140], [90, 120, 90], [120, 120, 90], [150, 130, 90], [200, 130, 90], [100, 220, 0]],
door: [[80, 201, 0], [90, 201, 0], [100, 201, 0]],
slide: [[180, 220, 0], [200, 220, 0], [250, 220, 0], [300, 220, 0]],
open: [[90, 0, 0], [100, 0, 0], [150, 0, 0], [200, 0, 0]],
niche: [[40, 40, 110], [54, 45, 75], [60, 40, 100], [90, 30, 110]],
};
export const hasSill = (o) => o.kind === 'window' || o.kind === 'niche';
export const SASHES = { '': 'ohne Angabe', 0: 'fest verglast', 1: '1 Flügel', 2: '2 Flügel', 3: '3 Flügel' };
export const sashOf = (o) => (o.kind === 'window' && [0, 1, 2, 3].includes(o.sash) ? o.sash : null);
export function setSash(o, v) { if (v === '' || v == null) delete o.sash; else o.sash = Number(v); return o; }

const cm = (v) => (Math.round(v * 10) / 10).toLocaleString('de-DE');
export const sizeText = (o) => (o.height ? `${cm(o.width)} × ${cm(o.height)}` : `${cm(o.width)} breit`);
export const sillText = (o) => `BRH ${cm(o.sill || 0)}`;

export function freeSpan(p, wid, t0, t1 = t0, skip = null) {
let lo = 0; let hi = wallLen(p, p.walls[wid]);
for (const q of Object.values(p.openings)) {
if (q.wallId !== wid || q.id === skip) continue;
if (q.pos + q.width <= t0 + 0.01) lo = Math.max(lo, q.pos + q.width); else if (q.pos >= t1 - 0.01) hi = Math.min(hi, q.pos);
}
return { lo, hi };
}
export function widestGap(p, wid) {
let at = 0; let best = 0;
for (const o of Object.values(p.openings).filter((q) => q.wallId === wid).sort((a, b) => a.pos - b.pos)) { best = Math.max(best, o.pos - at); at = Math.max(at, o.pos + o.width); }
return Math.max(best, wallLen(p, p.walls[wid]) - at);
}

export function clearAt(p, derived, w, t0, t1) {
const { base, open } = wallZ(derived, w);
const lo = w.z0 > 0 ? Math.max(0, Math.max(base, open + w.z0) - open) : 0;
let wall = w.height;
if (!(wall > 0)) wall = Math.min(...[t0, t1, ...topBreaks(p, derived, w).filter((t) => t > t0 && t < t1)].map((t) => wallTopAt(p, derived, w, t))) - open;
return { lo, hi: wall - LINTEL, wall };
}

export function fitsWall(p, derived, o) {
const w = p.walls[o.wallId]; if (!w || !hasSill(o)) return true;
const c = clearAt(p, derived, w, o.pos, o.pos + o.width);
return o.sill >= c.lo - 0.01 && o.sill + o.height <= c.hi + 0.01;
}

export function fitHeight(clear, height, sill) {
const room = clear.hi - clear.lo; if (room < MIN_SIZE) return null;
const h = Math.min(height, room); const s = Math.min(Math.max(sill, clear.lo), clear.hi - h);
const notes = [];
if (Math.abs(s - sill) > 0.05) notes.push(`Brüstung auf ${cm(s)} cm ${s < sill ? 'gesenkt' : 'angehoben'}`);
if (h < height - 0.05) notes.push(`Höhe auf ${cm(h)} cm gekürzt`);
return { height: h, sill: s, note: notes.length ? `${notes.join(', ')}: Die Wand ist hier ${clear.lo > 0 ? `nur von ${cm(clear.lo)} bis ${cm(clear.wall)} cm da` : `nur ${cm(clear.wall)} cm hoch`}.` : '' };
}

export function planOpening(p, derived, wid, spec, center, { alt = false, sill = null, side = null } = {}) {
const w = p.walls[wid]; const len = wallLen(p, w);
const left = center - spec.width / 2;
const pos = side ? clearPos(p, wid, spec.width, snapSpan(p, wallFace(p, wid, side), spec.width, left, alt ? 0.1 : 5), null, true) : freeOpeningPos(p, wid, spec.width, alt ? Math.round(left * 10) / 10 : Math.round(left / 5) * 5);
if (pos === null) return { ok: false, wallId: wid, pos: null, spec, note: `Kein Platz: ${cm(spec.width)} cm breit, frei sind höchstens ${cm(Math.floor(side ? clearGap(p, wid) : widestGap(p, wid)))} cm.` };
if (!hasSill(spec)) return { ok: true, wallId: wid, pos, spec, note: '' };
let note = '';
if (isNiche(spec)) {   // die Nische liegt auf der Seite, von der aus gesetzt wird
if (maxTiefe(w) < MIN_TIEFE) return { ok: false, wallId: wid, pos: null, spec, note: `Kein Platz: Die Wand ist nur ${cm(w.thick)} cm dick, hinter einer Nische bleiben ${MIN_REST} cm stehen.` };
if (spec.depth > maxTiefe(w)) note = `Nur ${cm(maxTiefe(w))} cm tief: Hinter der Nische bleiben ${MIN_REST} cm Wand.`;
spec = { ...spec, side: side || spec.side || 'L', depth: Math.min(spec.depth, maxTiefe(w)) };
}
const c = clearAt(p, derived, w, pos, Math.min(len, pos + spec.width));
let want = spec.sill;
if (sill !== null) { want = alt ? Math.round(sill) : Math.abs(sill - spec.sill) <= 20 ? spec.sill : Math.round(sill / 5) * 5; if (want !== spec.sill) want = Math.max(c.lo, Math.min(want, Math.max(c.lo, c.hi - spec.height))); }
const f = fitHeight(c, spec.height, want);
if (!f) return { ok: false, wallId: wid, pos: null, spec, note: `Kein Platz: Die Wand ist hier nur ${cm(c.wall)} cm hoch.` };
return { ok: true, wallId: wid, pos, spec: { ...spec, height: f.height, sill: f.sill }, note: [note, f.note].filter(Boolean).join(' ') };
}

export function changeOpening(p, derived, id, ch, { side = null } = {}) {
const o = p.openings[id]; const notes = [];
if (side && ch.pos !== undefined) {
const at = chainAt(wallFace(p, o.wallId, side), ch.pos, o.width);
if (at.id !== o.wallId && clearPos(p, at.id, o.width, at.pos, id, true) !== null) { ch = { ...ch, pos: at.pos }; o.wallId = at.id; if (!at.same) { o.hinge = o.hinge ? 0 : 1; o.swing = -(o.swing || 1); if (o.side) o.side = o.side === 'R' ? 'L' : 'R'; } }
}
const w = p.walls[o.wallId];
if (isNiche(o)) {
if (ch.side !== undefined) o.side = ch.side === 'R' ? 'R' : 'L';
if (ch.depth !== undefined) {
o.depth = Math.max(MIN_TIEFE, Math.min(ch.depth, maxTiefe(w)));
if (o.depth < ch.depth) notes.push(`Höchstens ${cm(o.depth)} cm tief: Hinter der Nische bleiben ${MIN_REST} cm Wand.`);
}
}
if (ch.width !== undefined) {
const { lo, hi } = (side ? growSpan : freeSpan)(p, w.id, o.pos, o.pos + o.width, id);
const v = Math.min(Math.max(ch.width, MIN_SIZE), Math.max(MIN_SIZE, hi - lo));
if (v < ch.width) notes.push(`Höchstens ${cm(v)} cm breit: Daneben ist kein Platz mehr.`);
o.width = v; o.pos = Math.min(Math.max(o.pos, lo), Math.max(lo, hi - v));
}
if (ch.pos !== undefined) {
const at = (side ? clearPos : freeOpeningPos)(p, w.id, o.width, ch.pos, id);
if (at === null) notes.push('Kein Platz auf dieser Wand.');
else { if (Math.abs(at - ch.pos) > 0.5) notes.push(side ? 'Dort ist kein Platz, an die nächste freie Stelle gesetzt.' : `Dort ist kein Platz, nächste freie Stelle: ${cm(at)} cm.`); o.pos = at; }
}
if (o.kind === 'open') return notes.join(' ');
const c = clearAt(p, derived, w, o.pos, o.pos + o.width);
if (o.kind === 'door') {   // Türen stehen auf dem Boden; nur die eingetippte Höhe wird begrenzt
if (ch.height !== undefined) { o.height = Math.max(MIN_SIZE, Math.min(ch.height, Math.max(MIN_SIZE, c.hi))); if (o.height < ch.height) notes.push(`Höchstens ${cm(o.height)} cm hoch: Die Wand ist hier nur ${cm(c.wall)} cm hoch.`); }
return notes.join(' ');
}
const only = (ch.height !== undefined) !== (ch.sill !== undefined);
if (only && ch.height !== undefined && c.hi - o.sill >= MIN_SIZE) {
o.height = Math.max(MIN_SIZE, Math.min(ch.height, c.hi - o.sill));
if (o.height < ch.height) notes.push(`Höchstens ${cm(o.height)} cm hoch: Über der Brüstung (${cm(o.sill)} cm) endet die Wand bei ${cm(c.wall)} cm. Für mehr Höhe zuerst die Brüstung senken.`);
} else if (only && ch.sill !== undefined && c.hi - c.lo >= o.height) {
o.sill = Math.min(Math.max(ch.sill, c.lo), c.hi - o.height);
if (Math.abs(o.sill - ch.sill) > 0.05) notes.push(o.sill < ch.sill ? `Brüstung höchstens ${cm(o.sill)} cm: ${isNiche(o) ? 'Die Nische' : 'Das Fenster'} ist ${cm(o.height)} cm hoch, die Wand hier ${cm(c.wall)} cm.` : `Brüstung mindestens ${cm(o.sill)} cm: Darunter ist keine Wand.`);
} else {
if (ch.height !== undefined) o.height = Math.max(MIN_SIZE, ch.height);
if (ch.sill !== undefined) o.sill = Math.max(0, ch.sill);
const f = fitHeight(c, o.height, o.sill);
if (f) { o.height = f.height; o.sill = f.sill; if (f.note) notes.push(f.note); } else notes.push(`Die Wand ist hier nur ${cm(c.wall)} cm hoch, zu niedrig für ${isNiche(o) ? 'eine Nische' : 'ein Fenster'}.`);
}
return notes.join(' ');
}

export function specOf(type, own = {}) {
const s = openingDefaults(type); const inside = (v, a, b) => Number.isFinite(v) && v >= a && v <= b;
if (inside(own.width, MIN_SIZE, 1000)) s.width = own.width;
if (type !== 'open' && inside(own.height, MIN_SIZE, 400)) s.height = own.height;
if (hasSill(s)) { if (inside(own.sill, 0, 300)) s.sill = own.sill; }
if (type === 'window') { if ([0, 1, 2, 3].includes(own.sash)) s.sash = own.sash; }
if (type === 'niche' && inside(own.depth, MIN_TIEFE, 100)) s.depth = own.depth;
return s;
}

export function windowParts(o, wd, h, f = 4) {
const out = []; const box = (key, t, y, sx, sy, sz, z = 0) => out.push({ key, t, y, z, sx, sy, sz });
const n = sashOf(o);
box('glass', wd / 2, h / 2, wd, h, 0.6);
box('frame', wd / 2, f / 2, wd, f, 5); box('frame', wd / 2, h - f / 2, wd, f, 5);
box('frame', f / 2, h / 2, f, h, 5); box('frame', wd - f / 2, h / 2, f, h, 5);
if (n === null) { box('frame', wd / 2, h / 2, f * 0.6, h, 5); return out; }   // schlicht, wie in älteren Projekten
if (!n) return out;
const fw = (wd - 2 * f) / n; const s = Math.min(4.5, fw / 5, h / 8);
for (let i = 0; i < n; i++) {   // Flügelrahmen stehen etwas in den Raum vor, dazwischen bleibt eine Fuge
const a = f + i * fw + 0.4; const b = f + (i + 1) * fw - 0.4; const m = (a + b) / 2; const lo = f + 0.4; const hi = h - f - 0.4;
box('frame', m, lo + s / 2, b - a, s, 5, 1.5); box('frame', m, hi - s / 2, b - a, s, 5, 1.5);
box('frame', a + s / 2, h / 2, s, hi - lo, 5, 1.5); box('frame', b - s / 2, h / 2, s, hi - lo, 5, 1.5);
const right = n === 1 || i === 0;   // Griff an der Seite, die sich öffnet
if (h >= 40) { const g = right ? b - s / 2 : a + s / 2; box('#9aa0a6', g, h / 2, 2, 3, 2, 5); box('#9aa0a6', g, h / 2 - Math.min(6, h / 8), 1.8, Math.min(12, h / 4), 1.6, 6.4); }
}
return out;
}
export function sashLines(o) {
const n = sashOf(o); if (n === null) return [];
const f = Math.min(5, o.width / 10); const W = o.width; const out = [];
const post = (t) => out.push({ t0: t, t1: t, off0: -0.6, off1: 0.6, bold: false });
post(f); post(W - f);
for (let i = 0; i < n; i++) {
const a = f + ((W - 2 * f) * i) / n; const b = f + ((W - 2 * f) * (i + 1)) / n; const gap = i ? 2 : 0;
if (i) post(a);
out.push({ t0: a + gap, t1: b - (i < n - 1 ? 2 : 0), off0: 0, off1: 0, bold: true });
}
return out;
}
