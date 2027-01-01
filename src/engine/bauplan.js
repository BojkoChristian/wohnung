import { rechne, zahl } from './ausdruck.js';
import { BAUSTEINE } from './bausteine.js';
import { feineReihe, feineFront } from './fein.js';
import { werkstoff } from '../werkstoff-data.js';

export const GRENZEN = { teile: 700, tiefe: 10, anzahl: 40 };
export const ROLLEN = {
korpus: 'eiche', front: 'eiche', innen: 'eiche', sockel: 'dunkel', fuge: 'dunkel', griff: 'schwarzmetall', platte: 'eiche', boden: 'eiche', bein: 'eiche_natur', gestell: 'schwarzmetall',
rahmen: 'eiche', stoff: 'webstoff-creme', polster: 'webstoff-creme', kissen: 'leinen-creme', stange: 'edelstahl', glas: 'glas', spiegel: 'spiegel', schirm: 'papier-creme', licht: 'led',
};
const WIE_KORPUS = ['front', 'innen', 'boden', 'platte'];   // ohne eigenen Eintrag wie der Korpus
export const FORMEN = ['quader', 'platte', 'zylinder', 'rohr', 'dreh', 'schale', 'polster', 'kugel', 'guss', 'modell'];
const ALLE = ['art', 'name', 'x', 'y', 'z', 'wenn', 'rolle', 'werk', 'spiegeln', 'dreh', 'maser', 'durchlaufend'];
export const FELDER = {
quader: ['fase', 'rund'], platte: ['ebene', 'umriss', 'loecher', 'fase', 'rund', 'fuss'], zylinder: ['achse', 'oben', 'fase'], rohr: ['weg', 'r', 'ecken', 'zu', 'kantig'],
dreh: ['profil'], schale: ['ringe', 'wand', 'zu', 'fein'], polster: ['rund', 'bauch', 'keder'], kugel: [], guss: ['koerper', 'ausschnitte', 'fein'], modell: ['modell'],
gruppe: ['teile', 'bewegung'], reihe: ['achse', 'fuge', 'felder', 'anzahl', 'max', 'teile'],
...Object.fromEntries(Object.entries(BAUSTEINE).map(([k, v]) => [k, v.felder])),
};
const PLAN_FELDER = ['name', 'bauplan', 'bauteil', 'aussparung', 'masse', 'grenzen', 'werk', 'optionen', 'var', 'katalog', 'licht', 'teile'];
const LICHT_FELDER = ['art', 'dir', 'x', 'y', 'z', 'strahl', 'schein', 'anteil'];
export const BAUTEILE = ['kamin', 'saeule', 'einbau'];
const KOORD = ['x', 'y', 'z']; const DIM = ['b', 'h', 't'];

export function aehnlich(wort, liste) {
const d = (a, b) => { let v = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(n[j - 1] + 1, v[j] + 1, v[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); v = n; } return v[b.length]; };
const best = liste.map((l) => [d(String(wort), l), l]).sort((a, b) => a[0] - b[0])[0];
return best && best[0] <= 3 ? ` Meintest du „${best[1]}“?` : '';
}
const fehler = (pfad, text) => { const e = new Error(`${pfad}: ${text}`); e.bauplan = true; throw e; };
const objekt = (v) => v && typeof v === 'object' && !Array.isArray(v);

export function optionenVon(plan, opt = {}) {
const out = {};
for (const [k, o] of Object.entries(plan.optionen || {})) {
const std = o.std ?? (o.wahl ? o.wahl[0] : o.min ?? false); let v = opt?.[k] ?? std;
if (o.wahl) v = o.wahl.includes(v) ? v : std;
else if (typeof std === 'number') v = Number.isFinite(Number(v)) ? Math.min(o.max ?? Infinity, Math.max(o.min ?? -Infinity, Number(v))) : std;
else v = !!v;
out[k] = v;
}
return out;
}
export const masseVon = (plan) => Object.fromEntries(DIM.map((k) => [k, Number(plan?.masse?.[k]) || 50]));
export function grenzeVon(plan, k) { const g = plan?.grenzen?.[k]; return Array.isArray(g) ? g : [Math.min(10, masseVon(plan)[k]), k === 'h' ? 300 : 600]; }

export function checkPlan(plan) {
if (!objekt(plan)) fehler('Bauplan', 'fehlt oder ist kein Objekt');
for (const k of Object.keys(plan)) if (!PLAN_FELDER.includes(k)) fehler('Bauplan', `unbekanntes Feld „${k}“.${aehnlich(k, PLAN_FELDER)}`);
if (!objekt(plan.masse) || DIM.some((k) => !(Number(plan.masse[k]) > 0))) fehler('masse', 'Standardmaße nötig: { "b": Breite, "h": Höhe, "t": Tiefe } in cm');
if (!Array.isArray(plan.teile) || !plan.teile.length) fehler('teile', 'mindestens ein Teil nötig');
for (const [r, w] of Object.entries(plan.werk || {})) if (!gueltig(w)) fehler(`werk.${r}`, `unbekannter Werkstoff „${w}“ (src/werkstoff-data.js).${aehnlich(w, werkListe())}`);
if (plan.licht !== undefined) checkLicht(plan.licht);
if (plan.bauteil !== undefined && !BAUTEILE.includes(plan.bauteil)) fehler('bauteil', `„${plan.bauteil}“ gibt es nicht: ${BAUTEILE.join(', ')}`);
return plan;
}
function checkLicht(l) {
if (!objekt(l) || !Array.isArray(l.quellen) || !l.quellen.length || l.quellen.length > 12) fehler('licht', '{ "lumen": …, "kelvin": …, "quellen": [1 bis 12 Lichtquellen] } erwartet');
for (const k of Object.keys(l)) if (!['lumen', 'kelvin', 'quellen'].includes(k)) fehler('licht', `unbekanntes Feld „${k}“.${aehnlich(k, ['lumen', 'kelvin', 'quellen'])}`);
l.quellen.forEach((q, i) => {
const pfad = `licht.quellen[${i}]`;
if (!objekt(q)) fehler(pfad, 'Lichtquelle als Objekt erwartet');
for (const [k, v] of Object.entries(q)) {
if (!LICHT_FELDER.includes(k)) fehler(pfad, `unbekanntes Feld „${k}“.${aehnlich(k, LICHT_FELDER)}`);
if (k !== 'art' && k !== 'dir' && !Number.isFinite(v) && !(typeof v === 'string' && ['x', 'y', 'z'].includes(k))) fehler(`${pfad}.${k}`, 'Zahl erwartet');
}
if (q.art !== undefined && !['rund', 'spot', 'linie'].includes(q.art)) fehler(`${pfad}.art`, '„rund“, „spot“ oder „linie“');
if (q.dir !== undefined && !['unten', 'oben', 'vorne'].includes(q.dir)) fehler(`${pfad}.dir`, '„unten“, „oben“ oder „vorne“');
});
}
const gueltig = (w) => typeof w === 'string' && (!!werkstoff(w) || /^#[0-9a-f]{6}$/i.test(w));
const werkListe = () => ['eiche', 'eiche_lang', 'eiche_natur', 'eiche_rauch', 'nussbaum', 'nussbaum_hell', 'schwarzeiche', 'birke', 'kirsche', 'fichte', 'esche_weiss', 'messing', 'chrom', 'edelstahl', 'schwarzmetall', 'marmor', 'travertin', 'glas', 'spiegel', 'geflecht', 'dunkel', 'led', 'lack-weiss', 'lack-creme', 'lack-salbei', 'lack-anthrazit', 'boucle-creme', 'leinen-creme', 'webstoff-creme', 'webstoff-grau', 'cord-sand', 'samt-tanne', 'leder-braun'];

export function aufbauen(plan, masse = null, opt = {}, lage = null) {   // lage: Vorgaben der App für einzelne var (Bauteile wie der Kamin)
checkPlan(plan);
const M = { ...masseVon(plan), ...Object.fromEntries(Object.entries(masse || {}).filter(([, v]) => Number(v) > 0).map(([k, v]) => [k, Number(v)])) };
const optionen = optionenVon(plan, opt);
const global = { B: M.b, H: M.h, T: M.t, ...optionen };
for (const [k, a] of Object.entries(plan.var || {})) { try { global[k] = Number.isFinite(lage?.[k]) ? lage[k] : rechne(a, { ...global, b: M.b, h: M.h, t: M.t }); } catch (e) { fehler(`var.${k}`, e.message); } }
const bau = { plan, teile: [], bewegungen: [], global, anzahl: 0 };
const wurzel = { x: 0, y: 0, z: 0, b: M.b, h: M.h, t: M.t };
liste(bau, plan.teile, wurzel, {}, 'teile', 0);
const vars = varsIn(bau, wurzel, {});   // Lichtquellen, deren Lage von Optionen abhängt (Ausdrücke)
const quellen = plan.licht?.quellen.map((q, i) => ({ ...q, ...Object.fromEntries(['x', 'y', 'z'].filter((k) => typeof q[k] === 'string').map((k) => { try { return [k, Number(rechne(q[k], vars))]; } catch (e) { return fehler(`licht.quellen[${i}].${k}`, e.message); } })) }));
return { teile: bau.teile, bewegungen: bau.bewegungen, masse: M, optionen, ...(quellen ? { quellen } : {}), ...(plan.aussparung ? { aussparung: aussparungVon(plan.aussparung, wurzel, vars) } : {}) };
}

function aussparungVon(def, kasten, vars) {
if (!objekt(def)) fehler('aussparung', '{ "x": [von, bis], "z": [von, bis] } erwartet');
const k = kastenVon(def, kasten, vars, 'aussparung'); const in0 = (v, max) => Math.min(max, Math.max(0, v));
return [in0(k.x, kasten.b), in0(k.z, kasten.t), in0(k.x + k.b, kasten.b), in0(k.z + k.t, kasten.t)];
}

const varsIn = (bau, kasten, extra) => ({ ...bau.global, ...extra, b: kasten.b, h: kasten.h, t: kasten.t });
function liste(bau, defs, kasten, extra, pfad, tiefe) {
if (!Array.isArray(defs)) fehler(pfad, 'Liste von Teilen erwartet');
if (tiefe > GRENZEN.tiefe) fehler(pfad, 'zu tief verschachtelt');
defs.forEach((d, i) => teil(bau, d, kasten, extra, `${pfad}[${i}]`, tiefe));
}

function kastenVon(def, kasten, vars, pfad) {
const out = {};
KOORD.forEach((a, k) => {
const d = DIM[k]; const s = def[a];
if (s === undefined) { out[a] = kasten[a]; out[d] = kasten[d]; return; }
if (!Array.isArray(s) || s.length !== 2) fehler(`${pfad}.${a}`, 'Bereich [von, bis] erwartet');
const [von, bis] = s.map((v, i) => { try { return zahl(v, vars); } catch (e) { return fehler(`${pfad}.${a}[${i}]`, e.message); } });
if (bis < von - 0.001) fehler(`${pfad}.${a}`, `von (${Math.round(von * 10) / 10}) liegt nach bis (${Math.round(bis * 10) / 10}) cm. b, h, t sind hier ${Math.round(kasten.b * 10) / 10}, ${Math.round(kasten.h * 10) / 10}, ${Math.round(kasten.t * 10) / 10}`);
out[a] = kasten[a] + von; out[d] = Math.max(0, bis - von);
});
return out;
}

function teil(bau, def, kasten, extra, pfad, tiefe) {
if (!objekt(def)) fehler(pfad, 'Teil als Objekt { "art": … } erwartet');
const art = def.art || 'quader';
if (!FELDER[art]) fehler(pfad, `unbekannte Art „${art}“.${aehnlich(art, Object.keys(FELDER))} Es gibt: ${Object.keys(FELDER).join(', ')}`);
for (const k of Object.keys(def)) if (!ALLE.includes(k) && !FELDER[art].includes(k)) fehler(pfad, `unbekanntes Feld „${k}“ für ${art}.${aehnlich(k, [...ALLE, ...FELDER[art]])}`);
if (++bau.anzahl > 3000 || bau.teile.length > GRENZEN.teile) fehler(pfad, `zu viele Teile (höchstens ${GRENZEN.teile})`);
const vars = varsIn(bau, kasten, extra);
const rechn = (a, v = vars, wo = pfad) => { try { return rechne(a, v); } catch (e) { return fehler(wo, e.message); } };
if (def.wenn !== undefined && !rechn(def.wenn)) return;
const k = kastenVon(def, kasten, vars, pfad);
const ab = bau.teile.length; const abB = bau.bewegungen.length;
inhalt(bau, def, art, k, kasten, extra, pfad, tiefe);
if (def.dreh !== undefined) {
if (!Array.isArray(def.dreh) || def.dreh.length !== 3) fehler(`${pfad}.dreh`, '[um x, um y, um z] in Grad erwartet');
const w = def.dreh.map((v) => Number(rechn(v))); const um = [k.x + k.b / 2, k.y + k.h / 2, k.z + k.t / 2];
for (const t of bau.teile.slice(ab)) t.dreh = [...t.dreh, { um, w }];
}
if (def.spiegeln !== undefined) {
if (!['x', 'z', 'xz'].includes(def.spiegeln)) fehler(`${pfad}.spiegeln`, '„x“, „z“ oder „xz“');
for (const a of def.spiegeln) spiegeln(bau, a, kasten, ab, abB);   // „xz“: erst links/rechts, dann beide nach hinten
}
}

function spiegeln(bau, achse, kasten, ab, abB) {
const i = achse === 'x' ? 0 : 2; const mitte = kasten[achse] + kasten[achse === 'x' ? 'b' : 't'] / 2;
const um = (p) => p.map((v, j) => (j === i ? 2 * mitte - v : v));
const karte = new Map();
for (const [k, b] of bau.bewegungen.slice(abB).entries()) {
karte.set(abB + k, bau.bewegungen.length);
bau.bewegungen.push(b.typ === 'dreh' ? { ...b, um: um(b.um), winkel: b.achse === achse ? b.winkel : -b.winkel } : { ...b, weg: b.weg.map((v, j) => (j === i ? -v : v)) });
}
for (const t of bau.teile.slice(ab)) {
const box = [...t.box]; box[i] = 2 * mitte - t.box[i + 3]; box[i + 3] = 2 * mitte - t.box[i];
bau.teile.push({ ...t, box, sp: achse === 'x' ? [!t.sp[0], t.sp[1]] : [t.sp[0], !t.sp[1]],
dreh: t.dreh.map((d) => ({ um: um(d.um), w: d.w.map((v, j) => (j === i ? v : -v)) })), bew: t.bew === null ? null : karte.get(t.bew) ?? t.bew });
}
}

function inhalt(bau, def, art, k, eltern, extra, pfad, tiefe) {
const vars = varsIn(bau, k, extra);
const rechn = (a, wo = pfad) => { try { return rechne(a, vars); } catch (e) { return fehler(wo, e.message); } };
const num = (a, std, wo = pfad) => { if (a === undefined) return std; const v = Number(rechn(a, wo)); return Number.isFinite(v) ? v : fehler(wo, `„${a}“ ergibt keine Zahl`); };
if (BAUSTEINE[art]) {
const rest = BAUSTEINE[art].bau(def, { kasten: k, vars, num, extra, rechn, fehler: (t) => fehler(pfad, t), global: bau.global });
const ab = bau.teile.length; liste(bau, rest, k, extra, `${pfad}(${art})`, tiefe + 1);
if (['tuer', 'lade', 'klappe'].includes(art)) feineFront(bau.teile.slice(ab), k, num(def.fuge, 0.3));
return;
}
if (art === 'gruppe') {
const ab = bau.teile.length;
liste(bau, def.teile, k, extra, `${pfad}.teile`, tiefe + 1);
if (def.bewegung) {
const b = def.bewegung; const i = bau.bewegungen.length; const p = (l) => l.map((v, j) => k[KOORD[j]] + num(v, 0, `${pfad}.bewegung`));
if (b.typ === 'dreh') bau.bewegungen.push({ typ: 'dreh', achse: b.achse || 'y', um: p(b.um || [0, 0, 't']), winkel: num(b.winkel, 90) });
else if (b.typ === 'schub') bau.bewegungen.push({ typ: 'schub', weg: (b.weg || [0, 0, 30]).map((v) => num(v, 0, `${pfad}.bewegung`)) });
else fehler(`${pfad}.bewegung`, 'typ: „dreh“ oder „schub“');
for (const t of bau.teile.slice(ab)) if (t.bew === null) t.bew = i;
}
return;
}
if (art === 'reihe') { reihe(bau, def, k, extra, pfad, tiefe, num); return; }
grundform(bau, def, art, k, extra, pfad, vars, num, rechn);
}

function reihe(bau, def, k, extra, pfad, tiefe, num) {
const achse = def.achse || 'x'; const i = KOORD.indexOf(achse); if (i < 0) fehler(`${pfad}.achse`, '„x“, „y“ oder „z“');
const d = DIM[i]; const fuge = num(def.fuge, 0);
const felder = def.felder || [{ mass: '*', anzahl: def.anzahl, max: def.max, teile: def.teile }];
if (!Array.isArray(felder) || !felder.length) fehler(`${pfad}.felder`, 'Liste von Feldern erwartet');
const info = felder.map((f, j) => {
const wo = `${pfad}.felder[${j}]`;
for (const key of Object.keys(f)) if (!['mass', 'max', 'anzahl', 'teile', 'wenn'].includes(key)) fehler(wo, `unbekanntes Feld „${key}“.${aehnlich(key, ['mass', 'max', 'anzahl', 'teile', 'wenn'])}`);
if (f.wenn !== undefined && !rechne(f.wenn, varsIn(bau, k, extra))) return null;
const m = f.mass ?? '*'; const anteil = typeof m === 'string' && m.trim().endsWith('*') ? num(m.trim().slice(0, -1) || 1, 1, wo) : null;
return { f, wo, anteil, fest: anteil === null ? num(m, 0, wo) : 0, anzahl: f.anzahl === undefined ? null : Math.max(0, Math.round(num(f.anzahl, 1, wo))), max: f.max === undefined ? null : num(f.max, 0, wo) };
}).filter(Boolean);
const summe = info.reduce((s, q) => s + (q.anteil || 0), 0);
const frei = Math.max(0, k[d] - info.reduce((s, q) => s + (q.anteil === null ? q.fest * (q.anzahl ?? 1) : 0), 0) - fuge * Math.max(0, info.length - 1));
for (const q of info) {
const anteil = q.anteil === null ? null : (frei * q.anteil) / (summe || 1);
q.n = q.anzahl ?? (q.max > 0 && anteil !== null ? Math.max(1, Math.ceil((anteil + fuge) / (q.max + fuge) - 1e-6)) : 1);
if (q.n > GRENZEN.anzahl) fehler(q.wo, `zu viele Wiederholungen (${q.n}), höchstens ${GRENZEN.anzahl}`);
q.zellen = q.n; q.gross = anteil === null ? q.fest : null; q.voll = anteil;
}
const n = info.reduce((s, q) => s + q.zellen, 0);
const extraFugen = fuge * Math.max(0, n - info.length);   // Fugen zwischen Wiederholungen gehen von den Anteilen ab
let pos = k[achse]; let lauf = 0;
for (const q of info) {
const ab = bau.teile.length; const erster = pos;
for (let j = 0; j < q.n; j++) {
const gross = q.gross ?? Math.max(0, (q.voll - (extraFugen * q.anteil) / (summe || 1)) / q.n);
const zelle = { ...k, [achse]: pos, [d]: gross };
liste(bau, q.f.teile || [], zelle, { ...extra, i: lauf, n }, `${q.wo}.teile`, tiefe + 1);
pos += gross + fuge; lauf++;
}
feineReihe(bau.teile.slice(ab), i, q.n, (pos - erster) / q.n, fuge);
}
}

function grundform(bau, def, art, k, extra, pfad, vars, num, rechn) {
for (const [j, a] of KOORD.entries()) if (!(k[DIM[j]] > 0.001) && !(art === 'rohr' || art === 'dreh')) fehler(`${pfad}.${a}`, `${DIM[j]} ist ${Math.round(k[DIM[j]] * 100) / 100} cm (muss größer als 0 sein)`);
const rolle = def.rolle || (art === 'modell' ? 'modell' : art === 'polster' ? 'stoff' : 'korpus');
const werk = def.werk ?? bau.plan.werk?.[rolle] ?? (WIE_KORPUS.includes(rolle) ? bau.plan.werk?.korpus : undefined) ?? ROLLEN[rolle] ?? (art === 'modell' ? 'eiche' : null);
if (!werk) fehler(pfad, `Rolle „${rolle}“ hat keinen Werkstoff: in werk ergänzen ("werk": { "${rolle}": "…" })`);
if (!gueltig(werk)) fehler(`${pfad}.werk`, `unbekannter Werkstoff „${werk}“.${aehnlich(werk, werkListe())}`);
const punkte = (l, wo, min) => {
if (!Array.isArray(l) || l.length < min) fehler(wo, `mindestens ${min} Punkte nötig`);
return l.map((q, j) => { if (!Array.isArray(q)) fehler(`${wo}[${j}]`, 'Punkt als Liste erwartet'); return q.map((v) => num(v, 0, `${wo}[${j}]`)); });
};
const p = {};
if (art === 'quader') { if (def.rund !== undefined) p.rund = num(def.rund, 0); p.fase = num(def.fase, 0.2); }
if (art === 'platte') {
p.ebene = def.ebene || 'xz'; if (!['xy', 'xz', 'yz'].includes(p.ebene)) fehler(`${pfad}.ebene`, '„xy“ (Front), „xz“ (liegend) oder „yz“ (Seite)');
if (def.umriss === 'ellipse') p.ellipse = true; else if (def.umriss !== undefined) p.umriss = punkte(def.umriss, `${pfad}.umriss`, 3);
if (def.loecher) p.loecher = def.loecher.map((l, j) => (l === 'ellipse' ? l : punkte(l, `${pfad}.loecher[${j}]`, 3)));
p.rund = num(def.rund, 0); p.fase = num(def.fase, 0.2); if (def.fuss) p.fuss = true;
}
if (art === 'zylinder') { p.achse = def.achse || 'y'; p.oben = num(def.oben, 1); p.fase = num(def.fase, 0.2); }
if (art === 'rohr') {
p.weg = punkte(def.weg, `${pfad}.weg`, 2); if (p.weg.some((q) => q.length !== 3)) fehler(`${pfad}.weg`, 'Punkte als [x, y, z]');
p.r = Array.isArray(def.r) ? def.r.map((v) => num(v, 1, `${pfad}.r`)) : num(def.r, 1.5);
p.ecken = num(def.ecken, 0); p.zu = !!def.zu; p.kantig = !!def.kantig;
}
if (art === 'dreh') { p.profil = punkte(def.profil, `${pfad}.profil`, 2); }
if (art === 'schale') {
if (!Array.isArray(def.ringe) || def.ringe.length < 2) fehler(`${pfad}.ringe`, 'mindestens zwei Querschnitte nötig: [{ "y": 0 }, { "y": "h" }]');
p.ringe = def.ringe.map((q, j) => ring(q, k, vars, `${pfad}.ringe[${j}]`, num, rechn));
p.wand = num(def.wand, 0); if (def.zu !== undefined) p.zu = !!def.zu; p.fein = Math.max(0.5, num(def.fein, 2.5));
}
if (art === 'guss') {
if (!Array.isArray(def.koerper) || !def.koerper.length) fehler(`${pfad}.koerper`, 'mindestens ein Volumen nötig: [{ "rund": 6 }]');
const stuecke = (l, name) => (l || []).map((q, j) => guss(q, k, vars, `${pfad}.${name}[${j}]`, name)).filter(Boolean);
p.koerper = stuecke(def.koerper, 'koerper'); p.ausschnitte = stuecke(def.ausschnitte, 'ausschnitte'); p.fein = Math.min(4, Math.max(0.5, num(def.fein, 1)));
if (!p.koerper.some((q) => !q.anschluss)) fehler(`${pfad}.koerper`, 'nur Anschlüsse, kein eigenes Volumen');
}
if (art === 'polster') { p.rund = num(def.rund, Math.min(k.b, k.h, k.t) * 0.3); p.bauch = num(def.bauch, 0); p.keder = !!def.keder; }
if (art === 'modell') { if (typeof def.modell !== 'string') fehler(`${pfad}.modell`, 'Modell-ID erwartet, z. B. "real-…"'); p.modell = def.modell; }
const maser = def.maser ?? null; if (maser && !KOORD.includes(maser)) fehler(`${pfad}.maser`, '„x“, „y“ oder „z“');
bau.teile.push({ name: def.name || rolle, rolle, werk: werk.toLowerCase(), form: art, box: [k.x, k.y, k.z, k.x + k.b, k.y + k.h, k.z + k.t], p, dreh: [], sp: [false, false], bew: null, maser, ...(def.durchlaufend ? { durch: true } : {}), ...(werkstoff(werk)?.ganz ? { ganz: true } : {}), pfad });
}

const GUSS = { koerper: ['x', 'y', 'z', 'ebene', 'umriss', 'rund', 'kehle', 'anschluss', 'wenn', 'name'], ausschnitte: ['x', 'y', 'z', 'ebene', 'umriss', 'rund', 'kante', 'wenn', 'name'] };
function guss(def, kasten, vars, pfad, art) {
if (!objekt(def)) fehler(pfad, 'Volumen als Objekt { "x": …, "y": …, "z": … } erwartet');
for (const key of Object.keys(def)) if (!GUSS[art].includes(key)) fehler(pfad, `unbekanntes Feld „${key}“.${aehnlich(key, GUSS[art])}`);
const rechn = (a, v) => { try { return rechne(a, v); } catch (e) { return fehler(pfad, e.message); } };
if (def.wenn !== undefined && !rechn(def.wenn, vars)) return null;
const q = kastenVon(def, { ...kasten, x: 0, y: 0, z: 0 }, vars, pfad); const innen = { ...vars, b: q.b, h: q.h, t: q.t };
if (!(q.b > 0.01 && q.h > 0.01 && q.t > 0.01)) fehler(pfad, 'Breite, Höhe und Tiefe müssen größer als 0 sein');
const num = (a) => { const v = Number(rechn(a ?? 0, innen)); return Number.isFinite(v) ? Math.max(0, v) : fehler(pfad, `„${a}“ ergibt keine Zahl`); };
const ebene = def.ebene || 'xz'; if (!['xy', 'xz', 'yz'].includes(ebene)) fehler(`${pfad}.ebene`, '„xy“ (Front), „xz“ (liegend) oder „yz“ (Seite)');
const rund = Math.min(num(def.rund), Math.min(q.b, q.h, q.t) / 2 - 0.01); const [u, v] = { xy: [q.b, q.h], xz: [q.b, q.t], yz: [q.t, q.h] }[ebene];
if (def.umriss !== undefined && (!Array.isArray(def.umriss) || def.umriss.length < 3 || def.umriss.some((l) => !Array.isArray(l)))) fehler(`${pfad}.umriss`, 'mindestens drei Punkte [u, v, radius?] nötig');
const umriss = def.umriss ? def.umriss.map((l) => l.map((w) => { const z = Number(rechn(w, innen)); return Number.isFinite(z) ? z : fehler(`${pfad}.umriss`, `„${w}“ ergibt keine Zahl`); })) : [[0, 0, rund], [u, 0, rund], [u, v, rund], [0, v, rund]];
return { von: [q.x, q.y, q.z], bis: [q.x + q.b, q.y + q.h, q.z + q.t], ebene, umriss, rund, ...(art === 'koerper' ? { kehle: num(def.kehle), ...(def.anschluss ? { anschluss: true } : {}) } : { kante: num(def.kante) }) };
}

const RING = ['y', 'x', 'z', 'r', 'oval', 'weich', 'kante', 'spitze'];
function ring(def, k, vars, pfad, num, rechn) {
if (!objekt(def)) fehler(pfad, 'Querschnitt als Objekt { "y": … } erwartet');
for (const key of Object.keys(def)) if (!RING.includes(key)) fehler(pfad, `unbekanntes Feld „${key}“.${aehnlich(key, RING)}`);
if (def.spitze !== undefined) {
if (!Array.isArray(def.spitze) || def.spitze.length !== 3) fehler(`${pfad}.spitze`, 'Punkt [x, y, z] erwartet');
return { spitze: def.spitze.map((v) => num(v, 0, `${pfad}.spitze`)) };
}
if (def.y === undefined) fehler(`${pfad}.y`, 'Höhe des Querschnitts fehlt');
const bereich = (a, ganz) => {
if (def[a] === undefined) return [0, ganz];
if (!Array.isArray(def[a]) || def[a].length !== 2) fehler(`${pfad}.${a}`, 'Bereich [von, bis] erwartet');
const [von, bis] = def[a].map((v) => num(v, 0, `${pfad}.${a}`));
if (bis < von - 0.001) fehler(`${pfad}.${a}`, `von (${Math.round(von * 10) / 10}) liegt nach bis (${Math.round(bis * 10) / 10}) cm`);
return [von, Math.max(von, bis)];
};
const r = Array.isArray(def.r) ? def.r : Array(4).fill(def.r ?? 0);
if (r.length !== 4) fehler(`${pfad}.r`, 'eine Zahl oder vier: [hinten links, hinten rechts, vorn rechts, vorn links]');
return { y: num(def.y, 0, `${pfad}.y`), x: bereich('x', k.b), z: bereich('z', k.t), r: r.map((v) => num(v, 0, `${pfad}.r`)),
oval: def.oval !== undefined && !!rechn(def.oval, `${pfad}.oval`), weich: !!def.weich, kante: num(def.kante, 0, `${pfad}.kante`) };
}

export function fluegelVon(erg) {
const { b: B, t: T } = erg.masse; const out = [];
erg.bewegungen.forEach((bw, i) => {
if (bw.typ !== 'dreh' || bw.achse !== 'y' || bw.um[2] < T - 8) return;
const mine = erg.teile.filter((t) => t.bew === i && t.rolle !== 'griff'); if (!mine.length) return;
const x0 = Math.min(...mine.map((t) => t.box[0])); const x1 = Math.max(...mine.map((t) => t.box[3]));
const nachRechts = (x0 + x1) / 2 > bw.um[0]; const len = (nachRechts ? x1 - bw.um[0] : bw.um[0] - x0) / B;
const r = (v) => Math.round(v * 1e4) / 1e4;
out.push({ at: r(bw.um[0] / B - 0.5), len: r(nachRechts ? len : -len), side: 1, ...(Math.abs(bw.winkel) !== 90 ? { winkel: Math.round(Math.abs(bw.winkel)) } : {}) });
});
return out;
}

export function werkeVon(erg) {
const m = new Map(); for (const t of erg.teile) if (!m.has(t.rolle) && t.form !== 'modell' && !t.werk.startsWith('#')) m.set(t.rolle, `${t.rolle}:${t.werk}`);
return [...m.values()];
}
