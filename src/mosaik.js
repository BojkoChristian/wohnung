export const PATCH = 12;   // Fliesen je Richtung, bis sich die Fläche wiederholt (2,42 m); durch 2, 3, 4 und 6 teilbar, damit jeder Versatz aufgeht

const CREME = '#e9e0cc'; const SALBEI = '#9ba38d'; const TERRA = '#b77a5e'; const TAUBE = '#7f8d97'; const TANNE = '#50604c';
const HELL = '#c4c9b6'; const TIEF = '#7e8972'; const CREME2 = '#ede7d7';
export const FARBSATZ = {
bunt: [[CREME, TANNE, TERRA, SALBEI], [SALBEI, CREME, TANNE, TERRA], [CREME, TAUBE, TERRA, TANNE], [TERRA, CREME, TANNE, SALBEI], [TAUBE, CREME, TANNE, TERRA], [CREME, SALBEI, TERRA, TAUBE], [TANNE, CREME, SALBEI, TERRA], [CREME, TERRA, TAUBE, SALBEI]],
salbei: [[CREME2, SALBEI, TIEF, HELL], [SALBEI, CREME2, HELL, TIEF], [CREME2, SALBEI, HELL, TIEF], [HELL, CREME2, SALBEI, TIEF], [SALBEI, CREME2, TIEF, HELL], [CREME2, HELL, SALBEI, TIEF], [TIEF, CREME2, SALBEI, HELL], [CREME2, SALBEI, TIEF, HELL]],
};

const fill = (x, color, path) => { x.beginPath(); path(); x.fillStyle = color; x.fill(); };
const disc = (x, color, cx, cy, r, a0 = 0, a1 = Math.PI * 2) => fill(x, color, () => { x.moveTo(cx, cy); x.arc(cx, cy, r, a0, a1); x.closePath(); });
const poly = (x, color, pts) => fill(x, color, () => { pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); });
const raute = (x, color, r) => poly(x, color, [[0.5, 0.5 - r], [0.5 + r, 0.5], [0.5, 0.5 + r], [0.5 - r, 0.5]]);
const ECKEN = [[0, 0], [1, 0], [1, 1], [0, 1]];
const viermal = (x, fn) => { for (let i = 0; i < 4; i++) { x.save(); x.translate(0.5, 0.5); x.rotate((i * Math.PI) / 2); x.translate(-0.5, -0.5); fn(); x.restore(); } };

export const MOTIVE = [
function stern(x, [, a, b, c]) {
for (const [cx, cy] of ECKEN) { disc(x, c, cx, cy, 0.3); disc(x, a, cx, cy, 0.15); }
const r = 0.25; poly(x, a, [[0.5 - r, 0.5 - r], [0.5 + r, 0.5 - r], [0.5 + r, 0.5 + r], [0.5 - r, 0.5 + r]]); raute(x, a, r * Math.SQRT2);
disc(x, b, 0.5, 0.5, 0.17); disc(x, c, 0.5, 0.5, 0.06);
},
function ringe(x, [g, a, b]) { for (const [cx, cy] of [[0, 0], [1, 1]]) [[0.68, a], [0.54, g], [0.38, b], [0.22, g], [0.1, a]].forEach(([r, f]) => disc(x, f, cx, cy, r)); },
function muehle(x, [g, a, b]) {
viermal(x, () => { poly(x, a, [[0, 0], [0.5, 0], [0.5, 0.5]]); poly(x, b, [[0, 0.22], [0.28, 0.5], [0, 0.5]]); });
raute(x, g, 0.13); raute(x, b, 0.06);
},
function bluete(x, [, a, b]) {
viermal(x, () => { fill(x, a, () => { x.moveTo(0.5, 0.5); x.quadraticCurveTo(0.08, 0.44, 0.07, 0.07); x.quadraticCurveTo(0.44, 0.08, 0.5, 0.5); }); disc(x, b, 0.5, 0, 0.12); });
disc(x, b, 0.5, 0.5, 0.1); disc(x, a, 0.5, 0.5, 0.045);
},
function karo(x, [g, a, b, c]) { for (const [cx, cy] of ECKEN) disc(x, c, cx, cy, 0.17); raute(x, a, 0.47); raute(x, g, 0.35); raute(x, b, 0.24); raute(x, c, 0.1); },
function faecher(x, [g, a, b, c]) { [[0.96, a], [0.79, g], [0.64, b], [0.45, g], [0.3, c]].forEach(([r, f]) => disc(x, f, 0, 1, r, -Math.PI / 2, 0)); disc(x, b, 1, 0, 0.2, Math.PI / 2, Math.PI); },
function kreuz(x, [g, a, b]) {
poly(x, a, [[0.37, 0.08], [0.63, 0.08], [0.63, 0.37], [0.92, 0.37], [0.92, 0.63], [0.63, 0.63], [0.63, 0.92], [0.37, 0.92], [0.37, 0.63], [0.08, 0.63], [0.08, 0.37], [0.37, 0.37]]);
raute(x, b, 0.17); raute(x, g, 0.07); for (const [cx, cy] of ECKEN) poly(x, b, [[cx - 0.17, cy], [cx, cy - 0.17], [cx + 0.17, cy], [cx, cy + 0.17]]);
},
function boegen(x, [g, a, b, c]) {
[[0.5, a], [0.37, g], [0.25, b], [0.12, g]].forEach(([r, f]) => disc(x, f, 0.5, 1, r, Math.PI, 2 * Math.PI));
[[0.36, c], [0.2, g], [0.09, a]].forEach(([r, f]) => disc(x, f, 0.5, 0, r, 0, Math.PI));
},
];

function zufall(seed) { let a = seed >>> 0; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }
export function mosaikPlan(n = PATCH, seed = 11) {
const rnd = zufall(seed); const g = Array.from({ length: n }, () => []); const used = new Array(MOTIVE.length).fill(0);
for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
const near = [g[r - 1]?.[c], g[r][c - 1], r === n - 1 ? g[0][c] : null, c === n - 1 ? g[r][0] : null].filter(Boolean);
const free = MOTIVE.map((_, i) => i).filter((i) => near.every((q) => q.motif !== i));
const motif = free.map((i) => [used[i] + rnd() * 3, i]).sort((a, b) => a[0] - b[0])[0][1];   // selten benutzte bevorzugt
const turns = [0, 1, 2, 3].filter((t) => near.every((q) => q.rot !== t));
used[motif]++; g[r][c] = { motif, rot: turns.length ? turns[Math.floor(rnd() * turns.length)] : (near[0].rot + 1) % 4 };
}
return g;
}

function kachel(ctx, satz, { motif, rot }, x0, y0, s, rnd) {
const farben = satz[motif];
ctx.save(); ctx.beginPath(); ctx.rect(x0, y0, s, s); ctx.clip();
ctx.translate(x0 + s / 2, y0 + s / 2); ctx.rotate((rot * Math.PI) / 2); ctx.scale(s, s); ctx.translate(-0.5, -0.5);
ctx.fillStyle = farben[0]; ctx.fillRect(0, 0, 1, 1); MOTIVE[motif](ctx, farben);
for (let i = 0; i < 260; i++) { ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.09)' : 'rgba(60,50,40,0.07)'; ctx.fillRect(rnd(), rnd(), 0.008 + rnd() * 0.012, 0.008 + rnd() * 0.012); }
ctx.fillStyle = rnd() > 0.5 ? `rgba(255,255,255,${rnd() * 0.05})` : `rgba(60,50,40,${rnd() * 0.04})`; ctx.fillRect(0, 0, 1, 1);
ctx.restore();
}
const leinwand = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

export function mosaikZelle(def, offsets = [0]) {
const n = PATCH; const tile = def.w / 100; const grout = def.grout / 1000; const cell = n * (tile + grout);
const canvas = leinwand(2048, 2048); const ctx = canvas.getContext('2d'); const ppm = canvas.width / cell;
ctx.fillStyle = def.groutColor; ctx.fillRect(0, 0, canvas.width, canvas.height);
const pitch = (tile + grout) * ppm; const size = (tile + grout - Math.max(grout, 0.003)) * ppm;   // Fuge mindestens 3 mm, damit man sie auch von weitem sieht
const plan = mosaikPlan(n);
for (let r = 0; r < n; r++) for (let c = -1; c <= n; c++) {
const x = (c + (offsets[r % offsets.length] || 0)) * pitch + (pitch - size) / 2; if (x > canvas.width || x + size < 0) continue;
kachel(ctx, FARBSATZ[def.mosaik] || FARBSATZ.bunt, plan[r][(c + n) % n], x, r * pitch + (pitch - size) / 2, size, zufall(r * 97 + ((c + n) % n) + 5));
}
return { canvas, cellW: cell, cellH: cell };
}
export function mosaikProbe(def) {
const plan = mosaikPlan();
const alle = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => { const c = leinwand(128, 128); kachel(c.getContext('2d'), FARBSATZ[def.mosaik] || FARBSATZ.bunt, { motif: i, rot: plan[0][i].rot }, 0, 0, 128, zufall(i + 1)); return c; });
alle[0].weitere = alle; return alle[0];
}
