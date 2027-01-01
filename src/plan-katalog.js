import { ITEM_PRESETS, MENU_HIDDEN } from './model.js';
import { REPLACED_BY } from './furniture-kenney.js';
import { nachfolger } from './furniture-real.js';
import { fail, norm } from './plan-ref.js';

const WORTLISTE = {
couch: 'sofa', zweisitzer: 'sofa 2 sitzer', dreisitzer: 'sofa 3 sitzer', fauteuil: 'sessel', armsessel: 'sessel', ohrensessel: 'sessel', eckcouch: 'ecksofa', wohnlandschaft: 'ecksofa',
kasten: 'schrank', kleiderkasten: 'kleiderschrank', schiebeschrank: 'schiebeturenschrank', schiebekasten: 'schiebeturenschrank', kastl: 'kommode', nachtkastl: 'nachttisch', nachtkastchen: 'nachttisch', nachtschrank: 'nachttisch', nachtkonsole: 'nachttisch', anrichte: 'sideboard', bucherkasten: 'bucheregal', bucherschrank: 'bucheregal',
tv: 'fernseher', lowboard: 'tvboard', fernsehtisch: 'tvboard', luster: 'pendelleuchte', hangelampe: 'pendelleuchte', hangeleuchte: 'pendelleuchte', pendellampe: 'pendelleuchte', bogenlampe: 'bogenleuchte', leselampe: 'leseleuchte', tischlampe: 'tischleuchte', nachttischlampe: 'nachttischleuchte', deckenlampe: 'deckenleuchte', wandlampe: 'wandleuchte', spot: 'einbauspot',
eiskasten: 'kuhlschrank', abwasch: 'spulenschrank', spule: 'spulenschrank', backofen: 'herd', ofen: 'kamin', kuchenblock: 'kucheninsel', kochinsel: 'kochinsel',
toilette: 'wc', klo: 'wc', waschbecken: 'waschtisch', badewanne: 'badewanne', wanne: 'badewanne', schreibtischsessel: 'burostuhl', schreibtischstuhl: 'burostuhl', drehsessel: 'burostuhl', arbeitstisch: 'schreibtisch', wohnzimmertisch: 'couchtisch', salontisch: 'couchtisch', hocker: 'pouf', kinderbett: 'hausbett', hochbett: 'etagenbett', stockbett: 'etagenbett', einzelbett: 'bett 90', spiegel: 'wandspiegel', garderobe: 'garderobe sitzbank', vorleger: 'fusmate', baum: 'zimmerbaum', gardine: 'vorhang', bank: 'sitzbank',
steher: 'stutze', saule: 'stutze', pfosten: 'stutze', pfeiler: 'stutze', stutzpfeiler: 'stutze', stutzpfosten: 'stutze', holzsaule: 'stutze', holzstutze: 'stutze', holzsteher: 'stutze', holzpfosten: 'stutze', stahlstutze: 'stutze', stahlsaule: 'stutze', betonstutze: 'stutze', betonsaule: 'stutze',
};
const STANDARDLISTE = {
doppelbett: 'eigen_doppelbett_180', hochschrank: 'real_hochschrank', bucheregal: 'real_buecherregal', sideboard: 'real_sideboard', ecksofa: 'eigen_ecksofa', esstisch: 'real_esstisch', pflanze: 'real_pflanze_gross', zimmerpflanze: 'real_pflanze_gross', bild: 'real_bild_gross', vase: 'real_vasen', wandspiegel: 'real_spiegel_rund',
lampe: 'l_steh_schirm', leuchte: 'l_steh_schirm', stehlampe: 'l_steh_schirm', stehleuchte: 'l_steh_schirm', pendelleuchte: 'l_pendel_kugel', deckenleuchte: 'l_decke_rund', wandleuchte: 'l_wand_auf_ab', tischleuchte: 'l_tisch', einbauspot: 'l_einbauspot', spulenschrank: 'real_kueche_spuele80', unterschrank: 'real_kueche_unter60', hangeschrank: 'real_kueche_haenge60', kucheninsel: 'salbei_insel_glatt', kochinsel: 'salbei_insel_spuele',
badewanne: 'real_wanne_einbau', armatur: 'salbei_armatur', schrankwand: 'bau_schrankwand', barhocker: 'real_barhocker', treppe: 'treppe_geschoss', kamin: 'bau_kamin', stutze: 'bau_stuetze', garderobe: 'real_garderobe', sitzbank: 'real_bank', herd: 'real_kueche_herd60',
};
const worte = (s) => String(s).replace(/[×x](?=\s*\d)/gi, ' ').split(/[^\p{L}\p{N}]+/u).map(norm).filter((w) => w && !['mit', 'und', 'fur', 'ein', 'eine', 'einen', 'der', 'die', 'das'].includes(w));
const WOERTER = Object.fromEntries(Object.entries(WORTLISTE).map(([k, v]) => [norm(k), worte(v).join(' ')])); const STANDARD = Object.fromEntries(Object.entries(STANDARDLISTE).map(([k, v]) => [norm(k), v]));
function treffer(wort, name) {
const einzahl = wort.replace(/(en|er|n|e|s)$/, ''); const w = einzahl.length > 4 && !name.some((n) => n.startsWith(wort) || n.endsWith(wort)) ? einzahl : wort;
let best = 0; if (w.length < 2 && !/\d/.test(w)) return 0;
for (const n of name) {
if (n === w || n === einzahl) best = Math.max(best, 4); else if (/^\d+$/.test(w)) continue; else if (n.startsWith(w)) best = Math.max(best, 3); else if (w.length > 2 && (n.endsWith(w) || (w.length > 4 && n.includes(w)))) best = Math.max(best, 2);
else for (let i = 4; i <= w.length - 4; i++) if (n.includes(w.slice(0, i)) && n.includes(w.slice(i))) { best = Math.max(best, 1.5); break; }
}
return best;
}
const alle = (own) => [...own, ...Object.entries(ITEM_PRESETS).filter(([k]) => !MENU_HIDDEN.has(k))];
function neuer(key) { if (key === 'wanne_loop') return { key: 'bau_wanne_loop', preset: ITEM_PRESETS.bau_wanne_loop }; return MENU_HIDDEN.has(key) ? nachfolger({ ...ITEM_PRESETS[key] }, ITEM_PRESETS, REPLACED_BY) : null; }

export function sucheVorlagen(text, own = []) {
const such = worte(text).flatMap((w) => (WOERTER[w] !== undefined ? WOERTER[w].split(' ') : [w])).filter(Boolean); if (!such.length) return [];
const out = [];
for (const [key, preset] of alle(own)) {
const name = [...worte(preset.name), ...worte(key.replace(/^(real|eigen|salbei|bau|l)_/, ''))]; const t = such.map((w) => treffer(w, name)); if (!t.some((v, i) => v && !/^\d+$/.test(such[i]))) continue;
out.push({ key, preset, punkte: t.reduce((a, b) => a + b, 0) - worte(preset.name).length * 0.01, fehlt: such.filter((_, i) => !t[i]) });
}
return out.sort((a, b) => a.fehlt.length - b.fehlt.length || b.punkte - a.punkte);
}
const kurz = ({ key, preset: v }) => `${key} „${v.name}“ ${Math.round(v.w)} × ${Math.round(v.d)} × ${Math.round(v.h)}`;

export function vorlageFuer(ref, own = []) {
const text = String(ref ?? '').trim(); const eigene = own.find(([k]) => k === text); if (eigene) return { key: text, preset: eigene[1] };
if (ITEM_PRESETS[text] && !MENU_HIDDEN.has(text)) return { key: text, preset: ITEM_PRESETS[text] };
const andere = (liste, key) => { const v = liste.filter((q) => q.key !== key && !q.fehlt.length).slice(0, 4); return v.length ? `; auch möglich: ${v.map((q) => q.key).join(', ')}` : ''; };
const alt = neuer(text); if (alt) return { ...alt, note: `Vorlage „${text}“ gibt es schöner: genommen wurde ${kurz(alt)}${andere(sucheVorlagen(ITEM_PRESETS[text].name, own), alt.key)}` };
if (text.startsWith('own:')) fail(`Unbekannte Vorlage „${text}“: dieses eigene Möbel gibt es nicht (mehr).`);
const liste = sucheVorlagen(text, own); const w = worte(text).map((q) => WOERTER[q] ?? q).join(' ').trim();
const nimm = (q) => ({ key: q.key, preset: q.preset, note: `„${text}“: genommen wurde ${kurz(q)}${andere(liste, q.key)}` });
const einfach = [WOERTER[norm(text)] ?? norm(text), w].flatMap((q) => [q, q.replace(/(en|er|e|n|s)$/, '')]);   // auch Mehrzahl und „TV-Board“
for (const q of einfach) {
if (STANDARD[q]) return nimm({ key: STANDARD[q], preset: ITEM_PRESETS[STANDARD[q]] });
const h = Object.keys(ITEM_PRESETS).find((k) => MENU_HIDDEN.has(k) && !k.startsWith('k_') && (norm(k) === q || norm(ITEM_PRESETS[k].name) === q)); const n = h && neuer(h); if (n) return nimm(n);
}
if (!liste.length) fail(`Unbekannte Vorlage „${text}“. Suchen: {"get_catalog":{"search":"…"}}, Eigenes bauen: bauplan.`);
const [a, b] = liste; const ganz = !a.fehlt.length;
if (ganz && (!b || b.fehlt.length || a.punkte >= b.punkte + 0.9)) return nimm(a);
if (!ganz) {   // „grünes Sofa“: das Möbelwort entscheidet, der Rest wird genannt
const da = worte(text).filter((q) => !a.fehlt.includes(q)); const kern = da.map((q) => text.split(/\s+/).find((x) => worte(x).join() === q) || q).join(' '); const v = da.length && da.length < worte(text).length ? vorlageFuer(kern, own) : null;
if (v) return { ...v, note: `${v.note || `genommen wurde ${kurz(v)}`}; nicht beachtet: ${String(text).split(/\s+/).filter((q) => worte(q).some((x) => a.fehlt.includes(x))).join(', ')} (Farbe über surfaces, Größe über width, depth)` };
}
return fail(`„${text}“ passt auf mehrere Vorlagen, bitte eine nennen: ${liste.filter((q) => q.fehlt.length === a.fehlt.length).slice(0, 8).map(kurz).join(' · ')}`);
}
