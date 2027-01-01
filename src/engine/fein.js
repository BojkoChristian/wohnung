import { richtung } from './netz.js';

const RASTER = 8;        // cm: gröbere Reihen sind auch von weitem groß genug
const MINDESTENS = 6;    // Stück in der Reihe
const FUGE = 9;          // Eine Türfuge zählt wie eine neunmal so breite Wiederholung (0,3 cm: erst dünner als etwa 1,5 Bildpunkte)
const REIHE = 0.86;      // höchstens so weit: Ein Hauch Struktur bleibt
const FRONT = 0.75;      // Fugen bleiben als zarte Linie
const SEITE = 1.25;

export function feineReihe(teile, achse, n, schritt, fuge) {
if (n < MINDESTENS || schritt > RASTER || !(fuge > 0.05)) return;
const reihe = { achse, schritt, luecke: fuge / schritt };
for (const t of teile) {
if (t.fein || t.form === 'modell') continue;
const [a, b] = [0, 1, 2].filter((i) => i !== achse).sort((i, j) => (t.box[j + 3] - t.box[j]) - (t.box[i + 3] - t.box[i]));
if (t.box[a + 3] - t.box[a] > 3 * schritt) t.fein = { reihe, vorn: b };
}
}
export function feineFront(teile, kasten, fuge) {
if (!(fuge > 0.05)) return;
for (const t of teile) if (!t.fein && t.form === 'quader' && Math.abs(t.box[2] - kasten.z) < 1e-6 && Math.abs(t.box[5] - kasten.z - kasten.t) < 1e-6) t.fein = { fuge, vorn: 2 };
}

const achsen = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const punkt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

function mittel(liste, waehle) {
let s = 0; let f = 0;
for (const { g, ao, achse, vorn } of liste) for (let k = 0; k < g.idx.length; k += 3) {
const e = g.idx.slice(k, k + 3); const n = g.nor.slice(e[0] * 3, e[0] * 3 + 3); if (!waehle(n, achse, vorn)) continue;
const [p, q, r] = e.map((i) => g.pos.slice(i * 3, i * 3 + 3)); const u = q.map((v, i) => v - p[i]); const w = r.map((v, i) => v - p[i]);
const flaeche = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]);
s += flaeche * (ao[e[0]] + ao[e[1]] + ao[e[2]]) / 3; f += flaeche;
}
return f ? s / f : null;
}

export function fernbild(teile, schatten) {
const reihen = new Map();
const infos = teile.map(({ t, g, bewegt }, i) => {
if (!t.fein) return null;
const q = { g, ao: schatten[i], vorn: bewegt(richtung(t, achsen[t.fein.vorn])), achse: t.fein.reihe ? bewegt(richtung(t, achsen[t.fein.reihe.achse])) : null };
if (t.fein.reihe) { if (!reihen.has(t.fein.reihe)) reihen.set(t.fein.reihe, []); reihen.get(t.fein.reihe).push(q); }
return q;
});
const vorne = (n, a, v) => punkt(n, v) > 0.7; const hinten = (n, a, v) => punkt(n, v) < -0.7; const flanke = (n, a) => Math.abs(punkt(n, a)) > 0.7;
const ton = new Map([...reihen].map(([r, l]) => { const f = Math.max(mittel(l, vorne) ?? 0, mittel(l, hinten) ?? 0) || 1; return [r, f + ((mittel(l, flanke) ?? f) - f) * r.luecke * SEITE]; }));
return infos.map((q, i) => {
if (!q) return null;
const { fein } = teile[i].t; const n = q.ao.length; const schritt = new Float32Array(n * 4); const flaeche = new Float32Array(n * 4);
const hell = fein.reihe ? ton.get(fein.reihe) : mittel([q], vorne) ?? 1;
for (let k = 0; k < n; k++) {
const nor = q.g.nor.slice(k * 3, k * 3 + 3); const s = fein.reihe ? q.achse.map((v) => v * fein.reihe.schritt) : Math.abs(punkt(nor, q.vorn)) > 0.7 ? [0, 0, 0] : nor.map((v) => v * fein.fuge * FUGE);
schritt.set([...s, fein.reihe ? REIHE : FRONT], k * 4); flaeche.set([...q.vorn, hell], k * 4);
}
return { schritt, flaeche };
});
}
