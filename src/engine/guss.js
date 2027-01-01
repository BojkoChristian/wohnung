const TIEF = [1, 2.5, 5, 9, 14];          // cm: so weit schaut die Verdeckung von der Fläche weg
const RAND = 0.03;                        // cm: so nah an einer Anschlussfläche endet der Körper
const EBENEN = { xy: [0, 1, 2], xz: [0, 2, 1], yz: [2, 1, 0] };
const klemme = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const stufe = (a, b, v) => { const t = klemme((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function umrissVon(punkte) {
const l = [];
punkte.forEach((p, i) => {
const r = p[2] || 0; if (!(r > 0)) { l.push([p[0], p[1]]); return; }
const a = punkte[(i - 1 + punkte.length) % punkte.length]; const b = punkte[(i + 1) % punkte.length];
const la = Math.hypot(a[0] - p[0], a[1] - p[1]) || 1; const lb = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1;
const w = Math.acos(klemme(((a[0] - p[0]) * (b[0] - p[0]) + (a[1] - p[1]) * (b[1] - p[1])) / (la * lb), -1, 1)); const d = Math.min(r / Math.tan(w / 2 || 1), la / 2, lb / 2);
const A = [p[0] + ((a[0] - p[0]) / la) * d, p[1] + ((a[1] - p[1]) / la) * d]; const B = [p[0] + ((b[0] - p[0]) / lb) * d, p[1] + ((b[1] - p[1]) / lb) * d];
const g = Math.sin(w / 2); const n = klemme(Math.ceil(d / 2), 6, 20);
for (let k = 0; k <= n; k++) { const s = k / n; const q = [(1 - s) ** 2, 2 * s * (1 - s) * g, s * s]; const S = q[0] + q[1] + q[2]; l.push([0, 1].map((j) => (A[j] * q[0] + p[j] * q[1] + B[j] * q[2]) / S)); }
});
let P = l.filter((p, i) => { const q = l[(i + 1) % l.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.02; });
if (P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) < 0) P = P.reverse();
const n = P.length; const S = new Float64Array(n * 9);   // je Kante: Anfang, Richtung, Länge, Normalen an beiden Enden
const kante = P.map((p, i) => { const q = P[(i + 1) % n]; const len = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[0] - p[0]) / len, (q[1] - p[1]) / len, len]; });
const mittel = (a, b) => { if (a[0] * b[0] + a[1] * b[1] < 0.9) return null; const x = a[1] + b[1]; const y = -a[0] - b[0]; const h = Math.hypot(x, y); return [x / h, y / h]; };
P.forEach((p, i) => { const k = kante[i]; const eigen = [k[1], -k[0]]; const a = mittel(kante[(i - 1 + n) % n], k) || eigen; const b = mittel(k, kante[(i + 1) % n]) || eigen; S.set([p[0], p[1], ...k, ...a, ...b], i * 9); });
return { P, S, n, box: [0, 1].flatMap((j) => [Math.min(...P.map((p) => p[j])), Math.max(...P.map((p) => p[j]))]) };
}
const D2 = [0, 0, 0];   // Ergebnis: Abstand (innen negativ), Richtung nach außen
function abstand2(um, u, v) {
const { S, n } = um; let best = Infinity; let bi = 0; let bt = 0; let innen = false;
for (let i = 0, k = 0; i < n; i++, k += 9) {
const x = u - S[k]; const y = v - S[k + 1]; const t = klemme(x * S[k + 2] + y * S[k + 3], 0, S[k + 4]);
const dx = x - S[k + 2] * t; const dy = y - S[k + 3] * t; const d = dx * dx + dy * dy;
if (d < best) { best = d; bi = k; bt = t; }
const y1 = S[k + 1] + S[k + 3] * S[k + 4];
if ((S[k + 1] > v) !== (y1 > v) && u < S[k] + (S[k + 2] * (v - S[k + 1])) / S[k + 3]) innen = !innen;
}
const d = Math.sqrt(best); const len = S[bi + 4]; const s = innen ? -1 : 1;
const dx = u - S[bi] - S[bi + 2] * bt; const dy = v - S[bi + 1] - S[bi + 3] * bt;
const ende = bt <= 0 ? 5 : bt >= len ? 7 : 0;   // nächster Punkt ist eine Ecke: scharf oder Teil eines Bogens?
if (!ende || d < 1e-6 || S[bi + ende] * S[bi + 3] - S[bi + ende + 1] * S[bi + 2] < 0.99999) {
const q = bt / len; const nx = S[bi + 5] * (1 - q) + S[bi + 7] * q; const ny = S[bi + 6] * (1 - q) + S[bi + 8] * q; const h = Math.hypot(nx, ny) || 1; D2[1] = nx / h; D2[2] = ny / h;
} else { D2[1] = (s * dx) / d; D2[2] = (s * dy) / d; }
D2[0] = s * d; return D2;
}

function koerper(k) {
const [a, b, c] = EBENEN[k.ebene]; const um = umrissVon(k.umriss.map((q) => [q[0] + k.von[a], q[1] + k.von[b], q[2]]));
const box = [0, 0, 0, 0, 0, 0]; box[a] = um.box[0]; box[a + 3] = um.box[1]; box[b] = um.box[2]; box[b + 3] = um.box[3]; box[c] = k.von[c]; box[c + 3] = k.bis[c];
return { a, b, c, um, box, mitte: (k.von[c] + k.bis[c]) / 2, halb: (k.bis[c] - k.von[c]) / 2, rund: k.rund || 0, kehle: k.kehle || 0, kante: k.kante || 0, anschluss: !!k.anschluss };
}
const G = [0, 0, 0];   // Richtung des letzten Ergebnisses
let anteilE = 0; let anteilW = 0;
function kantig(d2, dw, r) {
const x = d2 + r; const y = dw + r;
if (x > 0 && y > 0) { const l = Math.hypot(x, y); anteilE = x / l; anteilW = y / l; return l - r; }
if (x > y) { anteilE = 1; anteilW = 0; return x - r; }
anteilE = 0; anteilW = 1; return y - r;
}
function wert(q, p, r) {
const e = abstand2(q.um, p[q.a], p[q.b]); const w = p[q.c] - q.mitte; const d = kantig(e[0], Math.abs(w) - q.halb, r);
G[q.a] = e[1] * anteilE; G[q.b] = e[2] * anteilE; G[q.c] = w < 0 ? -anteilW : anteilW; return d;
}
let gA = 0; let gB = 0;
function vereint(a, b, r) {
if (r > 0) {
const x = r - a; const y = r - b;
if (x > 0 && y > 0) { const l = Math.hypot(x, y); if (r - l < Math.min(a, b)) { gA = x / l; gB = y / l; return r - l; } }
}
if (a <= b) { gA = 1; gB = 0; return a; }
gA = 0; gB = 1; return b;
}
function ohne(a, b, r) {
const m = -b;
if (r > 0) { const x = r + a; const y = r + m; if (x > 0 && y > 0) { const l = Math.hypot(x, y); gA = x / l; gB = -y / l; return l - r; } }
if (a >= m) { gA = 1; gB = 0; return a; }
gA = 0; gB = -1; return m;
}

function zumAnschluss(F, p) {
let d = 1e3; let x = 0; let y = 0; let z = 0;
for (const q of F.koerper) if (q.anschluss && fern(q, p) < d) { const e = wert(q, p, 0); if (e < d) { d = e; [x, y, z] = G; } }
G[0] = x; G[1] = y; G[2] = z; return d;
}
const fern = (q, p) => Math.max(q.box[0] - p[0], p[0] - q.box[3], q.box[1] - p[1], p[1] - q.box[4], q.box[2] - p[2], p[2] - q.box[5]);
function feld(F, p) {
const nah = F.anschluss ? Math.max(0, zumAnschluss(F, p)) : 1e3; let d = 1e3; let x = 0; let y = 0; let z = 0;
for (const q of F.koerper) {
if (fern(q, p) > Math.max(d, q.kehle)) continue;
const e = wert(q, p, q.anschluss ? 0 : Math.min(q.rund, nah)); d = vereint(d, e, q.kehle);
x = x * gA + G[0] * gB; y = y * gA + G[1] * gB; z = z * gA + G[2] * gB;
}
for (const q of F.ausschnitte) { if (fern(q, p) > Math.max(q.kante, -d)) continue; const e = wert(q, p, q.rund); d = ohne(d, e, q.kante); x = x * gA + G[0] * gB; y = y * gA + G[1] * gB; z = z * gA + G[2] * gB; }
const l = Math.hypot(x, y, z) || 1; G[0] = x / l; G[1] = y / l; G[2] = z / l; return d;
}

function linien(zonen, fest, von, bis, grob) {
const weite = (v) => { let w = grob; for (const [a, b, h] of zonen) { const weg = Math.max(a - v, v - b, 0); w = Math.min(w, h + weg * 0.6); } return w; };
const halte = [...new Set([von, ...fest.filter((v) => v > von + 0.2 && v < bis - 0.2), bis])].sort((a, b) => a - b); const out = [von];
for (let i = 0; i + 1 < halte.length; i++) {
const a = halte[i]; const l = halte[i + 1] - a; const stellen = [0]; let v = 0;
while (v < l) { const h = weite(a + v); v += Math.min(h, weite(a + v + h)); stellen.push(v); }
for (const s of stellen.slice(1)) out.push(a + (s * l) / v);   // gestreckt, damit die letzte Linie genau trifft
}
return Float64Array.from([von - 1, ...out, bis + 1]);   // außen herum immer eine leere Zelle
}
function gitter(F, fein) {
const zonen = [[], [], []]; const fest = [[], [], []]; const box = [1e4, 1e4, 1e4, -1e4, -1e4, -1e4];
const zone = (i, a, b, h) => zonen[i].push([a, b, Math.max(0.35, h * fein)]);
const alle = [...F.koerper, ...F.ausschnitte];
for (const q of alle) {
const schnitt = F.ausschnitte.includes(q);
if (!q.anschluss && !schnitt) for (let i = 0; i < 3; i++) { box[i] = Math.min(box[i], q.box[i] - q.kehle); box[i + 3] = Math.max(box[i + 3], q.box[i + 3] + q.kehle); }
if (q.anschluss) { for (let i = 0; i < 3; i++) for (const v of [q.box[i], q.box[i + 3]]) { fest[i].push(v); zone(i, v - 0.5, v + 1.5, 1); } continue; }
const r = q.rund; const k = Math.max(q.kehle, q.kante);
for (let i = 0; i < 3; i++) for (const [v, s] of [[q.box[i], 1], [q.box[i + 3], -1]]) {
if (r > 0) zone(i, Math.min(v, v + s * r), Math.max(v, v + s * r), Math.max(0.9, r / 3.5));
if (k > 0) zone(i, Math.min(v, v - s * k), Math.max(v, v - s * k), Math.max(0.8, k / 3.2));
else if (!r) zone(i, v - 0.6, v + 0.6, 1);
}
const { P } = q.um;   // Bögen im Umriss: nach ihrer Krümmung
P.forEach((p, i) => { const n = P[(i + 1) % P.length]; const l = Math.hypot(n[0] - p[0], n[1] - p[1]); if (l > 6) return; for (const [j, a] of [[0, q.a], [1, q.b]]) zone(a, Math.min(p[j], n[j]), Math.max(p[j], n[j]), klemme(l * 1.3, 1, 3.2)); });
}
if (box[1] < 0) { fest[1].push(0); box[1] = -1.5; }
return [0, 1, 2].map((i) => linien(zonen[i], fest[i], box[i] - 1, box[i + 3] + 1, 6 * Math.max(1, fein)));
}

function abtasten(F, L) {
const [nx, ny, nz] = L.map((l) => l.length); const N = [nx, ny, nz]; const out = new Float32Array(nx * ny * nz); const schritt = [1, nx, nx * ny];
const tab = (q) => { const A = L[q.a]; const B = L[q.b]; const t = new Float32Array(A.length * B.length); for (let j = 0; j < B.length; j++) for (let i = 0; i < A.length; i++) t[j * A.length + i] = abstand2(q.um, A[i], B[j])[0]; return t; };
const nah = F.anschluss ? new Float32Array(out.length).fill(1e3) : null; out.fill(1e3);
const lauf = (q, tue) => {
const t = tab(q); const [na, nb, nc] = [N[q.a], N[q.b], N[q.c]]; const [sa, sb, sc] = [schritt[q.a], schritt[q.b], schritt[q.c]];
for (let c = 0; c < nc; c++) { const dw = Math.abs(L[q.c][c] - q.mitte) - q.halb; for (let b = 0; b < nb; b++) for (let a = 0, i = c * sc + b * sb; a < na; a++, i += sa) tue(i, t[b * na + a], dw); }
};
for (const q of F.koerper) if (q.anschluss) lauf(q, (i, d2, dw) => { const d = kantig(d2, dw, 0); if (d < nah[i]) nah[i] = d; });
for (const q of F.koerper) lauf(q, (i, d2, dw) => { const r = q.anschluss ? 0 : nah ? Math.min(q.rund, Math.max(0, nah[i])) : q.rund; const k = q.kehle; if (Math.max(d2, dw) > k && out[i] < 0) return; out[i] = vereint(out[i], kantig(d2, dw, r), k); });
for (const q of F.ausschnitte) lauf(q, (i, d2, dw) => { if (Math.max(d2, dw) > q.kante) return; out[i] = ohne(out[i], kantig(d2, dw, q.rund), q.kante); });
return out;
}

function bauen(p) {
const F = { koerper: p.koerper.map(koerper), ausschnitte: p.ausschnitte.map(koerper) }; F.anschluss = F.koerper.some((q) => q.anschluss);
const L = gitter(F, p.fein); const [nx, ny, nz] = L.map((l) => l.length); const D = abtasten(F, L); const sy = nx; const sz = nx * ny;
const ecken = new Int32Array(nx * ny * nz).fill(-1); const pos = []; const nor = []; const frei = []; const ao = [];
const P = [0, 0, 0];
for (let k = 0; k + 1 < nz; k++) for (let j = 0; j + 1 < ny; j++) for (let i = 0; i + 1 < nx; i++) {
const o = k * sz + j * sy + i; let m = 0; for (let c = 0; c < 8; c++) if (D[o + (c & 1) + (c & 2 ? sy : 0) + (c & 4 ? sz : 0)] < 0) m++;
if (!m || m === 8) continue;
let n = 0; P[0] = P[1] = P[2] = 0; const lo = [L[0][i], L[1][j], L[2][k]]; const hi = [L[0][i + 1], L[1][j + 1], L[2][k + 1]];
for (let c = 0; c < 8; c++) for (let a = 0; a < 3; a++) {
if (c & (1 << a)) continue; const e = c | (1 << a); const da = D[o + (c & 1) + (c & 2 ? sy : 0) + (c & 4 ? sz : 0)]; const db = D[o + (e & 1) + (e & 2 ? sy : 0) + (e & 4 ? sz : 0)];
if ((da < 0) === (db < 0)) continue; const t = da / (da - db);
for (let q = 0; q < 3; q++) { const v = c & (1 << q) ? hi[q] : lo[q]; P[q] += q === a ? lo[q] + (hi[q] - lo[q]) * t : v; } n++;
}
for (let q = 0; q < 3; q++) P[q] /= n;
for (let r = 0; r < 5; r++) { const d = feld(F, P); if (Math.abs(d) < 1e-4) break; for (let q = 0; q < 3; q++) { const s = (hi[q] - lo[q]) * 0.25; P[q] = klemme(P[q] - G[q] * d, lo[q] - s, hi[q] + s); } }
feld(F, P); let [x, y, z] = G; let rand = P[1] < 0 ? P[1] : 1e3; let nahe = 1e3;
if (F.anschluss) {   // zur Wand hin nimmt die Fläche deren Richtung an, dann sieht man das Ende nicht
nahe = zumAnschluss(F, P); const gleich = x * G[0] + y * G[1] + z * G[2];
if (gleich > 0.75 && nahe < 1.5) { const s = stufe(0, 1.5, nahe); x = G[0] + (x - G[0]) * s; y = G[1] + (y - G[1]) * s; z = G[2] + (z - G[2]) * s; const l = Math.hypot(x, y, z); x /= l; y /= l; z /= l; }
rand = Math.min(P[1] < 0 ? P[1] : 1e3, nahe - RAND);
}
ecken[o] = pos.length / 3; pos.push(P[0], P[1], P[2]); nor.push(x, y, z); frei.push(Math.min(rand, P[1])); ao.push(nahe);
}
const idx = []; const schnitte = new Map(); const hinten = (i) => frei[i] < 0;
const schnitt = (a, b) => {
const key = a < b ? `${a},${b}` : `${b},${a}`; let i = schnitte.get(key); if (i !== undefined) return i;
const t = frei[a] / (frei[a] - frei[b]); i = pos.length / 3; schnitte.set(key, i); const N = [];
for (let q = 0; q < 3; q++) { pos.push(pos[a * 3 + q] + (pos[b * 3 + q] - pos[a * 3 + q]) * t); N.push(nor[a * 3 + q] + (nor[b * 3 + q] - nor[a * 3 + q]) * t); }
const l = Math.hypot(...N) || 1; nor.push(N[0] / l, N[1] / l, N[2] / l); frei.push(0); ao.push(Math.max(0, ao[a] + (ao[b] - ao[a]) * t)); return i;
};
const dreieck = (a, b, c) => {
const l = [a, b, c]; const h = l.filter(hinten).length; if (h === 3) return; if (!h) { idx.push(a, b, c); return; }
const out = []; l.forEach((v, i) => { const w = l[(i + 1) % 3]; if (!hinten(v)) out.push(v); if (hinten(v) !== hinten(w)) out.push(schnitt(v, w)); });
for (let i = 1; i + 1 < out.length; i++) idx.push(out[0], out[i], out[i + 1]);
};
const kipp = (a, b) => nor[a * 3] * nor[b * 3] + nor[a * 3 + 1] * nor[b * 3 + 1] + nor[a * 3 + 2] * nor[b * 3 + 2];
const viereck = (a, b, c, d) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (kipp(a, c) >= kipp(b, d)) { dreieck(a, b, c); dreieck(a, c, d); } else { dreieck(b, c, d); dreieck(b, d, a); } };
const S = [1, sy, sz];
for (let k = 1; k + 1 < nz; k++) for (let j = 1; j + 1 < ny; j++) for (let i = 1; i + 1 < nx; i++) {
const o = k * sz + j * sy + i;
for (let a = 0; a < 3; a++) {
const in0 = D[o] < 0; if (in0 === D[o + S[a]] < 0) continue; const u = S[(a + 1) % 3]; const v = S[(a + 2) % 3];
const q = [ecken[o - u - v], ecken[o - v], ecken[o], ecken[o - u]]; if (in0) viereck(...q); else viereck(q[3], q[2], q[1], q[0]);
}
}
const neu = new Int32Array(pos.length / 3).fill(-1); const g = { pos: [], nor: [], uv: [], idx: [], eigen: [] };
for (const i of idx) {
if (neu[i] < 0) {
neu[i] = g.pos.length / 3; const [x, y, z] = pos.slice(i * 3, i * 3 + 3); const [a, b, c] = nor.slice(i * 3, i * 3 + 3); let zu = 0; let summe = 0;
TIEF.forEach((t, n) => { const w = 0.72 ** n; const Q = [x + a * t, y + b * t, z + c * t]; zu += w * klemme(1 - Math.min(feld(F, Q), Math.max(0, Q[1])) / t, 0, 1); summe += w; });
g.pos.push(x, y, z); g.nor.push(a, b, c); g.uv.push(NaN, 0); g.eigen.push(1 - 0.8 * (zu / summe) * stufe(0, 11, ao[i]));
}
g.idx.push(neu[i]);
}
return g;
}

const cache = new Map();
export function guss(p) {
const key = JSON.stringify(p); let g = cache.get(key);
if (!g) { if (cache.size >= 12) cache.delete(cache.keys().next().value); cache.set(key, (g = bauen(p))); }
return { pos: [...g.pos], nor: [...g.nor], uv: [...g.uv], idx: [...g.idx], eigen: g.eigen, fertig: true };
}
