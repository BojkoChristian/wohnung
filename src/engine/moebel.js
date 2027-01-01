import { aufbauen, fluegelVon, werkeVon, optionenVon, checkPlan } from './bauplan.js';
import { werkstoff } from '../werkstoff-data.js';
import { ZUGABE } from './kappen.js';

const cache = new Map();
export function bauVon(it) {
if (!it?.bau) return null;
const key = `${JSON.stringify(it.bau)}|${it.w},${it.h},${it.d}|${JSON.stringify(it.opt || {})}|${JSON.stringify(it.lage || 0)}`;
if (!cache.has(key)) {
if (cache.size >= 80) cache.delete(cache.keys().next().value);
const schnitt = it.lage?.schnitt;   // Stütze bis oben (stuetze.js): etwas höher bauen, dann an Decke oder Pfette abschneiden
let erg = null; try { erg = aufbauen(it.bau, { b: it.w, h: it.h + (schnitt ? ZUGABE : 0), t: it.d }, it.opt, it.lage); erg.schluessel = key; if (schnitt) erg.schnitt = schnitt; } catch { /* defekt */ }
cache.set(key, erg);
}
return cache.get(key);
}

export const kannOeffnen = (it) => !!(it?.openModel || it?.beweglich);

export function syncBau(it) {
if (!it?.bau) return;
const erg = bauVon(it); if (!erg) return;
const leaves = fluegelVon(erg);
if (leaves.length) it.leaves = leaves; else delete it.leaves;
if (erg.bewegungen.length) it.beweglich = true; else { delete it.beweglich; delete it.open; }
}
export function syncBauplaene(p) {
for (const items of [p.items, ...(p.variants?.list || []).map((v) => v.items)]) for (const it of Object.values(items || {})) syncBau(it);
}

export const bauWerke = (it) => { const erg = bauVon(it); return erg ? werkeVon(erg) : []; };
export const bauModelle = (it) => (it?.bau ? (bauVon(it)?.teile || []).filter((t) => t.form === 'modell').map((t) => t.p.modell) : []);

export function planTon(plan) {
const w = plan.werk || {}; const key = w.front || w.platte || w.korpus || w.stoff || w.polster || Object.values(w)[0] || 'eiche';
return key.startsWith('#') ? key : werkstoff(key)?.ton || '#c8a06a';
}
export const lichtVon = (plan) => (plan?.licht ? { light: true, lumen: plan.licht.lumen || 300, kelvin: plan.licht.kelvin || 2700 } : {});
export function bauVorlage(plan, opt = null) {
checkPlan(plan);
const { katalog, ...bau } = plan; const { b, h, t } = bau.masse;
return { cat: katalog?.kategorie || 'Wohnen', name: plan.name || 'Möbel', w: b, d: t, h, y0: katalog?.y0 || 0, color: planTon(plan), bau, ...lichtVon(plan), ...katalog?.felder, ...(opt && Object.keys(opt).length ? { opt: optionenVon(plan, opt) } : {}) };
}
