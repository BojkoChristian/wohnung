import { netz, umfang, anhaengen } from './netz.js';
import { verdecken, hindernis } from './ao.js';
import { kappen } from './kappen.js';
import { fernbild } from './fein.js';

function bewege(g, b) {
if (b.typ === 'schub') { for (let k = 0; k < g.pos.length; k += 3) { g.pos[k] += b.weg[0]; g.pos[k + 1] += b.weg[1]; g.pos[k + 2] += b.weg[2]; } return; }
const w = (b.winkel * Math.PI) / 180; const c = Math.cos(w); const s = Math.sin(w);
const [i, j] = b.achse === 'y' ? [2, 0] : b.achse === 'x' ? [1, 2] : [0, 1];
for (const [l, um] of [[g.pos, b.um], [g.nor, [0, 0, 0]]]) for (let k = 0; k < l.length; k += 3) {
const p = l[k + i] - um[i]; const q = l[k + j] - um[j];
l[k + i] = um[i] + p * c - q * s; l[k + j] = um[j] + p * s + q * c;
}
}

export function herstellen(erg, { offen = false, ao = true } = {}) {
const teile = []; const modelle = [];
erg.teile.forEach((t, nr) => {
if (t.form === 'modell') { modelle.push(t); return; }
const g = kappen(netz(t, nr + 1), erg.schnitt);
if (offen && t.bew !== null) bewege(g, erg.bewegungen[t.bew]);
const kasten = umfang(g); const bewegt = (v) => { const q = { pos: [], nor: [...v] }; if (offen && t.bew !== null) bewege(q, erg.bewegungen[t.bew]); return q.nor; };
teile.push({ t, g, bewegt, kasten, hindernis: hindernis(t, kasten), gruppe: t.bew, flach: t.werk === 'dunkel' || t.werk === 'led' });
});
const schatten = ao ? verdecken(teile, { offen }) : null;
const fern = schatten ? fernbild(teile, schatten) : null;   // Lamellen und Fugen, die von weitem ruhig werden
const gruppen = new Map(); const um = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; let dreiecke = 0;
teile.forEach((q, n) => {
const key = `${q.t.rolle}:${q.t.werk}${offen && q.t.werk === 'spiegel' && q.t.bew !== null ? `:${q.t.bew}` : ''}${fern?.[n] ? ':fein' : ''}`;
let m = gruppen.get(key); if (!m) gruppen.set(key, (m = { rolle: q.t.rolle, werk: q.t.werk, pos: [], nor: [], uv: [], idx: [], ao: [], ...(fern?.[n] ? { fein: { schritt: [], flaeche: [] } } : {}) }));
anhaengen(m, q.g);
for (let i = 0; i < q.g.pos.length / 3; i++) m.ao.push(schatten ? schatten[n][i] : 1);
if (m.fein) for (const k of ['schritt', 'flaeche']) for (const v of fern[n][k]) m.fein[k].push(v);
dreiecke += q.g.idx.length / 3;
for (let k = 0; k < 3; k++) { um[k] = Math.min(um[k], q.kasten[k]); um[k + 3] = Math.max(um[k + 3], q.kasten[k + 3]); }
});
return { netze: [...gruppen.values()], modelle, dreiecke, umfang: um };
}
