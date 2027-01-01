export const ZUGABE = 3;   // cm: so viel höher wird der Körper gebaut, bevor geschnitten wird (Rundung und Fase oben fallen weg)

export function kappen(g, ebenen) { return (ebenen || []).reduce(schneide, g); }

function schneide(g, [a, b, c]) {
const n = g.pos.length / 3; const h = Array.from({ length: n }, (_, i) => a * g.pos[i * 3] + b * g.pos[i * 3 + 2] + c - g.pos[i * 3 + 1]);   // positiv: bleibt
if (h.every((v) => v >= -1e-6)) return g;
const out = { pos: [], nor: [], uv: [], idx: [] }; const alt = new Map(); const rand = [];
const punkt = (pos, nor, uv) => { out.pos.push(...pos); out.nor.push(...nor); out.uv.push(...uv); return out.pos.length / 3 - 1; };
const wert = (l, i, k) => l.slice(i * k, i * k + k);
const bleibt = (i) => { if (!alt.has(i)) alt.set(i, punkt(wert(g.pos, i, 3), wert(g.nor, i, 3), wert(g.uv, i, 2))); return alt.get(i); };
const zwischen = (i, j) => {
const t = h[i] / (h[i] - h[j]); const mix = (l, k) => { const q = wert(l, j, k); return wert(l, i, k).map((v, m) => v + (q[m] - v) * t); };
const pos = mix(g.pos, 3); if (!rand.some((q) => Math.hypot(q[0] - pos[0], q[2] - pos[2]) < 1e-3)) rand.push(pos);
return punkt(pos, mix(g.nor, 3), mix(g.uv, 2));
};
for (let k = 0; k < g.idx.length; k += 3) {
const eck = g.idx.slice(k, k + 3); const poly = [];
eck.forEach((i, m) => { const j = eck[(m + 1) % 3]; if (h[i] >= 0) poly.push(bleibt(i)); if (h[i] >= 0 !== h[j] >= 0) poly.push(zwischen(i, j)); });
for (let m = 1; m + 1 < poly.length; m++) out.idx.push(poly[0], poly[m], poly[m + 1]);
}
if (rand.length > 2) {   // Schnittfläche: Punkte im Grundriss um die Mitte ordnen
const m = [0, 2].map((k) => rand.reduce((s, q) => s + q[k], 0) / rand.length); const l = Math.hypot(a, 1, b);
rand.sort((p, q) => Math.atan2(q[2] - m[1], q[0] - m[0]) - Math.atan2(p[2] - m[1], p[0] - m[0]));   // von oben gegen den Uhrzeigersinn (z zeigt nach vorn)
const ids = rand.map((q) => punkt(q, [-a / l, 1 / l, -b / l], [q[0], q[2]]));
for (let i = 1; i + 1 < ids.length; i++) out.idx.push(ids[0], ids[i], ids[i + 1]);
}
return out;
}
