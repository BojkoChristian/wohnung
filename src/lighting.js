import { ITEM_PRESETS } from './model.js';   // Importkreis (model -> daylight -> lighting): nur in Funktionen benutzen
import { bauVon } from './engine/moebel.js';

export const KELVIN_OPTIONS = [[2200, '2200 K · sehr warm (Kerze)'], [2700, '2700 K · warmweiß (Glühlampe)'], [3000, '3000 K · warmweiß (Halogen)'], [4000, '4000 K · neutralweiß'], [5000, '5000 K · tageslichtweiß'], [6500, '6500 K · Tageslicht']];
export const DEFAULT_LUMEN = { lampWall: 300, lampCeiling: 800, Deckenleuchte: 800, Stehlampe: 600, Wandleuchte: 300 };
export const DEFAULT_KELVIN = 2700;
export const MAX_SHADOW_LIGHTS = 4;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function lumenOf(o) {
const v = Number(o.lumen);
if (Number.isFinite(v) && v > 0) return clamp(v, 10, 20000);
return DEFAULT_LUMEN[o.kind] ?? DEFAULT_LUMEN[o.name] ?? 600;
}
export const kelvinOf = (o) => (Number.isFinite(Number(o.kelvin)) && Number(o.kelvin) > 0 ? clamp(Number(o.kelvin), 1500, 12000) : DEFAULT_KELVIN);
export const candela = (lumen) => lumen / (4 * Math.PI);
export const lux = (lumen, d) => candela(lumen) / Math.max(0.01, d * d);

export function kelvinToRgb(k) {
const t = clamp(k, 1000, 40000) / 100;
const r = t <= 66 ? 255 : clamp(329.698727446 * (t - 60) ** -0.1332047592, 0, 255);
const g = t <= 66 ? clamp(99.4708025861 * Math.log(t) - 161.1195681661, 0, 255) : clamp(288.1221695283 * (t - 60) ** -0.0755148492, 0, 255);
const b = t >= 66 ? 255 : t <= 19 ? 0 : clamp(138.5177312231 * Math.log(t - 10) - 305.0447927307, 0, 255);
return [Math.round(r), Math.round(g), Math.round(b)];
}
export const kelvinToHex = (k) => `#${kelvinToRgb(k).map((c) => c.toString(16).padStart(2, '0')).join('')}`;
export const bodyColor = (k) => `#${kelvinToRgb(k).map((c, i) => Math.round(c + ([255, 246, 228][i] - c) * 0.85).toString(16).padStart(2, '0')).join('')}`;

export function pickShadowCasters(lumens, max = MAX_SHADOW_LIGHTS, rooms = null) {
const list = lumens.map((l, i) => [l, i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(([, i]) => i);
const seen = new Set(); const first = rooms ? list.filter((i) => !seen.has(rooms[i]) && seen.add(rooms[i])) : [];
return new Set([...first, ...list].filter((i, k, all) => all.indexOf(i) === k).slice(0, max));
}

export function lampSpec(it) {
const t = it.leuchte ? ITEM_PRESETS[it.leuchte]?.lamp : null;
if (t) return { art: 'rund', dir: 'unten', x: 0, y: 0.5, z: 0, n: 1, ...t, strahl: clamp(Number(t.strahl) || (t.art === 'linie' ? 140 : 60), 10, 175) };
return { art: 'rund', dir: 'unten', x: 0, y: it.h > 60 ? 0.9 : 0.5, z: 0, n: 1, strahl: 60, legacy: true };
}
export function lampSpecs(it) {
const q = it.bau?.licht && (bauVon(it)?.quellen || it.bau.licht.quellen);
if (!q?.length) return [{ ...lampSpec(it), anteil: 1 }];
const summe = q.reduce((s, l) => s + (l.anteil ?? 1), 0) || 1;
return q.map((l) => ({ art: 'rund', dir: 'unten', x: 0, y: 0.5, z: 0, n: 1, ...l, strahl: clamp(Number(l.strahl) || (l.art === 'linie' ? 140 : 60), 10, 175), anteil: (l.anteil ?? 1) / summe }));
}
export const coneOf = (strahl) => { const h = (strahl / 2) * (Math.PI / 180); return { ci: Math.cos(h * 0.65), co: Math.cos(Math.min(h * 1.2, 1.6)) }; };
export const fade = (co, ci, c) => { const t = clamp((c - co) / (ci - co), 0, 1); return t * t * (3 - 2 * t); };
export const coneCandela = (lumen, { ci, co }) => lumen / (2 * Math.PI * (1 - (ci + co) / 2));

export function beamDir(it, decke = null) {
if (Number.isFinite(it.neig)) {
const r = ((it.rot || 0) * Math.PI) / 180; const n = (clamp(it.neig, 0, MAX_NEIG) * Math.PI) / 180;
return [-Math.sin(r) * Math.sin(n), -Math.cos(n), Math.cos(r) * Math.sin(n)];
}
if (!it.kipp || !decke || (!decke.a && !decke.b)) return null;
const l = Math.hypot(decke.a, 1, decke.b); return [decke.a / l, -1 / l, decke.b / l];
}
export const MAX_NEIG = 45;   // Grad: weiter lässt sich kein Einbauspot schwenken

export function itemLamps(it, base = 0, decke = null) {
return lampSpecs(it).flatMap((s) => quelle(it, s, base, decke));
}
function quelle(it, s, base, decke) {
const beam = s.dir === 'unten' ? beamDir(it, decke) : null; const both = s.dir === 'beide' && s.art !== 'rund'; const r = ((it.rot || 0) * Math.PI) / 180; const c = Math.cos(r); const q = Math.sin(r);
const foot = base + (it.y0 || 0); const high = s.cm ?? s.y * it.h;
const n = s.art === 'spot' ? Math.max(1, Math.round(s.n)) : 1; const dirs = both ? ['unten', 'oben'] : [s.dir]; const out = [];
const at = s.punkte || Array.from({ length: n }, (_, i) => [s.x + (n > 1 ? (i + 0.5) / n - 0.5 : 0), high, s.z]);
for (const [px, up, pz] of at) for (const d of dirs) {
const lx = px * it.w; const lz = pz * it.d; const y = foot + (both ? (d === 'oben' ? it.h : 0) : up);   // „beide“: Austritt an Ober- und Unterkante
out.push({
x: it.x + lx * c - lz * q, y, z: it.y + lx * q + lz * c, lumen: (lumenOf(it) * s.anteil) / (at.length * dirs.length), kelvin: kelvinOf(it), art: s.art, strahl: s.strahl, legacy: !!s.legacy, form: !s.legacy, body: !s.legacy && s.art === 'rund' ? Math.max(it.w, it.d) / 2 : 0, schein: s.schein ?? 1,
dir: beam || (d === 'vorne' ? [-q, 0, c] : [0, d === 'oben' ? 1 : -1, 0]), half: s.art === 'linie' ? [(c * it.w) / 2, (q * it.w) / 2] : [0, 0],
});
}
return out;
}
