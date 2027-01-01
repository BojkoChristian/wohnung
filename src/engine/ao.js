const WEITE = 14;   // cm
const STAERKE = 0.8;
const STRAHLEN = Array.from({ length: 20 }, (_, i) => {   // gleichmäßig, zur Normalen hin dichter (Kosinus)
const r = Math.sqrt((i + 0.5) / 20); const w = i * 2.399963;
return [r * Math.cos(w), r * Math.sin(w), Math.sqrt(1 - r * r)];
});

export function hindernis(teil, umriss) {
if (teil.werk === 'glas' || teil.werk === 'led') return null;
if (teil.form === 'rohr' || teil.form === 'dreh' || teil.form === 'schale' || teil.form === 'guss' || teil.form === 'modell' || (teil.form === 'platte' && teil.p.loecher)) return null;
const ein = teil.form === 'polster' ? teil.p.rund * 0.4 : teil.form === 'zylinder' || teil.form === 'kugel' ? Math.min(umriss[3] - umriss[0], umriss[5] - umriss[2]) * 0.12 : 0.02;
return umriss.map((v, i) => (i < 3 ? v + ein : v - ein));
}

function treffer(o, d, k) {
let von = 0; let bis = WEITE;
for (let i = 0; i < 3; i++) {
if (Math.abs(d[i]) < 1e-9) { if (o[i] < k[i] || o[i] > k[i + 3]) return WEITE; continue; }
let a = (k[i] - o[i]) / d[i]; let b = (k[i + 3] - o[i]) / d[i]; if (a > b) { const t = a; a = b; b = t; }
if (a > von) von = a; if (b < bis) bis = b; if (von > bis) return WEITE;
}
return von;
}

export function verdecken(netze, { offen = false, boden = 0 } = {}) {
return netze.map((n) => {
if (n.g.fertig) return Float32Array.from(n.g.eigen);   // guss.js rechnet seine Verdeckung selbst, aus dem Feld
if (n.flach) return new Float32Array(n.g.pos.length / 3).fill(1);   // dunkle Fugen nicht noch dunkler
const nahe = netze.filter((m) => m !== n && m.hindernis && (!offen || m.gruppe === n.gruppe) && [0, 1, 2].every((i) => m.hindernis[i] <= n.kasten[i + 3] + WEITE && m.hindernis[i + 3] >= n.kasten[i] - WEITE)).map((m) => m.hindernis);
const anz = n.g.pos.length / 3; const out = new Float32Array(anz); const schon = new Map();
const bodennah = n.kasten[1] - boden < WEITE;
for (let v = 0; v < anz; v++) {
const p = [n.g.pos[v * 3], n.g.pos[v * 3 + 1], n.g.pos[v * 3 + 2]]; const q = [n.g.nor[v * 3], n.g.nor[v * 3 + 1], n.g.nor[v * 3 + 2]];
const key = `${p[0].toFixed(2)},${p[1].toFixed(2)},${p[2].toFixed(2)},${q[0].toFixed(1)},${q[1].toFixed(1)},${q[2].toFixed(1)}`;
let ao = schon.get(key);
if (ao === undefined) {
const o = [p[0] + q[0] * 0.08, p[1] + q[1] * 0.08, p[2] + q[2] * 0.08];
const hilfe = Math.abs(q[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
let a = [q[1] * hilfe[2] - q[2] * hilfe[1], q[2] * hilfe[0] - q[0] * hilfe[2], q[0] * hilfe[1] - q[1] * hilfe[0]]; const l = Math.hypot(...a) || 1; a = [a[0] / l, a[1] / l, a[2] / l];
const b = [q[1] * a[2] - q[2] * a[1], q[2] * a[0] - q[0] * a[2], q[0] * a[1] - q[1] * a[0]];
let summe = 0;
for (const s of STRAHLEN) {
const d = [a[0] * s[0] + b[0] * s[1] + q[0] * s[2], a[1] * s[0] + b[1] * s[1] + q[1] * s[2], a[2] * s[0] + b[2] * s[1] + q[2] * s[2]];
let t = WEITE;
if (bodennah && d[1] < -0.01) t = Math.min(t, Math.max(0, (boden - o[1]) / d[1]));
for (const k of nahe) { const x = treffer(o, d, k); if (x < t) t = x; }
summe += 1 - t / WEITE;
}
ao = Math.max(0.35, 1 - STAERKE * (summe / STRAHLEN.length));
schon.set(key, ao);
}
out[v] = Math.max(0.35, ao * (n.g.eigen?.[v] ?? 1));
}
return out;
});
}
