export const GLAS = { dicke: 1.7, maxBreite: 120, fuge: 1, profilB: 5, profilH: 7 };
export const AUSFUEHRUNG = {
putz: { label: 'Verputzt', name: 'Brüstung (Länge ziehen)', h: 50 },
glas: { label: 'Glas', name: 'Glasbrüstung (Länge ziehen)', h: 80 },
};
export const isBruestung = (it) => !!(it?.onWall && it.laenge && !it.regal && !it.model && !it.walk && !it.cab);
export const artOf = (it) => (it?.art === 'glas' ? 'glas' : 'putz');

export function setArt(it, art) {
const alt = AUSFUEHRUNG[artOf(it)]; const neu = AUSFUEHRUNG[art === 'glas' ? 'glas' : 'putz'];
if (Math.abs(it.h - alt.h) < 0.01) it.h = neu.h;
if (it.name === alt.name) it.name = neu.name;
if (art === 'glas') Object.assign(it, { art: 'glas', schatten: false });   // kein Kontaktschatten unter dem schmalen Profil
else { delete it.art; delete it.schatten; }
return it;
}

export function scheiben(w, { maxBreite = GLAS.maxBreite, fuge = GLAS.fuge } = {}) {
const n = Math.max(1, Math.ceil((w + fuge) / (maxBreite + fuge) - 1e-6)); const b = (w - (n - 1) * fuge) / n;
return Array.from({ length: n }, (_, i) => { const x0 = -w / 2 + i * (b + fuge); return { x0, x1: x0 + b }; });
}

export function drawGlasbruestung(ctx, it, s, sel = false) {
if (it.art !== 'glas') return false;
const w = it.w * s; const d = it.d * s; const q = Math.max(2, Math.min(d / 2, 2.2 * s));   // halber Abstand der Linien, am Bildschirm mindestens 2 px
if (sel) { ctx.fillStyle = 'rgba(59,110,246,.14)'; ctx.fillRect(-w / 2, -Math.max(d / 2, 6), w, Math.max(d, 12)); }
ctx.strokeStyle = sel ? '#3b6ef6' : '#4f9fb5'; ctx.lineWidth = sel ? 1.6 : 1.1;
for (const g of scheiben(it.w)) {
const x = g.x0 * s; const b = (g.x1 - g.x0) * s;
ctx.fillStyle = '#e4f4f8'; ctx.fillRect(x, -q, b, 2 * q);
ctx.beginPath(); for (const y of [-q, q]) { ctx.moveTo(x, y); ctx.lineTo(x + b, y); } for (const e of [x, x + b]) { ctx.moveTo(e, -q); ctx.lineTo(e, q); } ctx.stroke();
}
return true;
}
