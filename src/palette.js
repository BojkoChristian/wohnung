import { werkstoff, ARTEN, TOENE } from './werkstoff-data.js';
import { MODELL_TEILE } from './modell-teile.js';
import { bauWerke } from './engine/moebel.js';

export const GRUPPEN = [['holz', 'Holz'], ['lack', 'Fronten / Lack'], ['stoff', 'Stoffe'], ['metall', 'Metall'], ['stein', 'Stein / Fliese']];

const HOLZ = ['eiche', 'eiche_natur', 'nussbaum', 'nussbaum_hell', 'schwarzeiche', 'eiche_rauch', 'fichte', 'birke', 'kirsche', 'esche_weiss', 'lack-weiss'];
const LACK = ['lack-weiss', 'lack-creme', 'lack-salbei', 'lack-tanne', 'lack-anthrazit', 'lack-schwarz', 'eiche', 'eiche_natur', 'nussbaum', 'schwarzeiche'];
const STOFF = ['boucle', 'leinen', 'webstoff', 'cord', 'samt', 'leder'];   // Stoffart, der Ton bleibt je Fläche
const METALL = ['edelstahl', 'chrom', 'messing', 'schwarzmetall'];
const STEIN = ['marmor', 'travertin', 'keramik-weiss', 'lack-weiss', 'eiche', 'nussbaum'];
const WAHL = { holz: HOLZ, lack: LACK, stoff: STOFF, metall: METALL, stein: STEIN };

const E = (gruppe, name, werk, ton, extra = {}) => ({ gruppe, name, werk, ton, wahl: WAHL[gruppe], ...extra });
export const EINTRAEGE = {
eiche_hell: E('holz', 'Eiche hell', 'eiche', '#ddc6a6'),
eiche_natur: E('holz', 'Eiche honig', 'eiche_natur', '#c49e76'),
nussbaum: E('holz', 'Nussbaum', 'nussbaum', '#8a6146'),
nussbaum_hell: E('holz', 'Nussbaum hell', 'nussbaum_hell', '#a77f5d'),
eiche_rauch: E('holz', 'Räuchereiche', 'eiche_rauch', '#66564a'),
eiche_schwarz: E('holz', 'Eiche schwarz', 'schwarzeiche', '#2f2c29'),
fichte: E('holz', 'Fichte', 'fichte', '#e6cda3'),
birke: E('holz', 'Birke', 'birke', '#e3cfa6'),
kirsche: E('holz', 'Kirsche', 'kirsche', '#b9714a'),
esche: E('holz', 'Esche weiß', 'esche_weiss', '#ddd6c8'),
salbei: E('lack', 'Salbei', 'lack-salbei', '#95a18d'),
weiss: E('lack', 'Weiß', 'lack-weiss', '#f1efea'),
creme: E('lack', 'Creme', 'lack-creme', '#e4d9c6'),
lack_tanne: E('lack', 'Tannengrün', 'lack-tanne', '#4b5647'),
lack_dunkel: E('lack', 'Lack dunkel', 'lack-anthrazit', '#403f3e', { staffel: true }),
lack_bunt: E('lack', 'Lack farbig', 'lack-terracotta', '#b5846b'),
stoff_hell: E('stoff', 'Stoff hell', 'boucle-creme', '#e4d9c6', { staffel: true }),
stoff_salbei: E('stoff', 'Akzentstoff Salbei', 'leinen-salbei', '#9ba38d'),
stoff_terracotta: E('stoff', 'Akzentstoff Terracotta', 'leinen-terracotta', '#b5846b'),
stoff_tanne: E('stoff', 'Akzentstoff Tannengrün', 'leinen-tanne', '#4b5647'),
stoff_blau: E('stoff', 'Akzentstoff Blau', 'leinen-blau', '#7f8a92'),
stoff_braun: E('stoff', 'Leder / Stoff Cognac', 'leder-braun', '#8d5a3a'),
stoff_grau: E('stoff', 'Stoff grau / dunkel', 'webstoff-grau', '#a09d97', { staffel: true }),
metall: E('metall', 'Edelstahl / Chrom', 'edelstahl', '#d0d1cf', { staffel: true }),
messing: E('metall', 'Messing', 'messing', '#c2a068'),
schwarz: E('metall', 'Schwarz / Bronze', 'schwarzmetall', '#1f1f20'),
platte: E('stein', 'Arbeitsplatte hell', 'keramik-creme', '#f3ede2'),
fliese: E('stein', 'Rückwandfliese', 'keramik-sand', '#e9dcc4'),
marmor: E('stein', 'Marmor', 'marmor', '#eceae6'),
travertin: E('stein', 'Travertin', 'travertin', '#d9cbb2'),
beton: E('stein', 'Beton', 'beton', '#aeaba4'),
keramik_weiss: E('stein', 'Keramik weiß', 'hochglanz-weiss', '#f1efea'),
};

const FESTE = { eiche: 'eiche_hell', eiche_lang: 'eiche_hell', eiche_natur: 'eiche_natur', eiche_rauch: 'eiche_rauch', fichte: 'fichte', nussbaum: 'nussbaum', nussbaum_hell: 'nussbaum_hell', schwarzeiche: 'eiche_schwarz', birke: 'birke', kirsche: 'kirsche', esche_weiss: 'esche',
chrom: 'metall', edelstahl: 'metall', messing: 'messing', schwarzmetall: 'schwarz', marmor: 'marmor', travertin: 'travertin', beton: 'beton', wand: 'weiss' };
const LACK_TON = { weiss: 'weiss', creme: 'creme', sand: 'creme', salbei: 'salbei', tanne: 'lack_tanne', grau: 'lack_dunkel', anthrazit: 'lack_dunkel', schwarz: 'lack_dunkel', terracotta: 'lack_bunt', braun: 'lack_bunt', blau: 'lack_bunt' };
const STOFF_TON = { creme: 'stoff_hell', sand: 'stoff_hell', weiss: 'stoff_hell', salbei: 'stoff_salbei', terracotta: 'stoff_terracotta', tanne: 'stoff_tanne', blau: 'stoff_blau', braun: 'stoff_braun', grau: 'stoff_grau', anthrazit: 'stoff_grau', schwarz: 'stoff_grau' };
const tonName = (werk) => { const t = String(werk).split('-')[1]; return TOENE[t] ? t : null; };

export function eintragVon(werk) {
if (FESTE[werk]) return FESTE[werk];
const [art, ton] = String(werk).split('-'); if (!ARTEN[art] || !TOENE[ton]) return null;
if (art === 'lack') return LACK_TON[ton];
if (art === 'keramik' || art === 'hochglanz') return ton === 'weiss' ? 'keramik_weiss' : null;   // farbige Keramik ist Deko
return art === 'papier' ? null : STOFF_TON[ton];
}

const F = (id, teil, werk, ton, extra = {}) => ({ id, teil, werk, ton, eintrag: eintragVon(werk), ...extra });
const gross = (s) => (s ? s[0].toUpperCase() + s.slice(1).replaceAll('_', ' ') : s);
export const teilWerk = (name) => String(name).split(':').pop();
export function flaeche(id, werk, extra = {}) {
const w = werkstoff(werk); if (!w) throw new Error(`Unbekannter Werkstoff „${werk}“ (src/werkstoff-data.js)`);
return F(id, gross(id), werk, w.ton, extra);
}
const DUNKEL = { schatten: true };
const KLEIN = { schatten: true, klein: true };   // Fugen und Kedern: folgen mit, stehen aber nicht in der Teileliste
const SALBEI = {
'#95a18d': F('front', 'Front', 'lack-salbei', '#95a18d'), '#626c5c': F('korpus', 'Korpus', 'lack-salbei', '#626c5c', DUNKEL), '#808b79': F('sockel', 'Sockel', 'lack-salbei', '#808b79', DUNKEL), '#434b3e': F('fuge', 'Fuge', 'lack-salbei', '#434b3e', KLEIN),
'#f3ede2': F('platte', 'Arbeitsplatte', 'keramik-creme', '#f3ede2', { eintrag: 'platte' }), '#e9dcc4': F('fliese', 'Fliese', 'keramik-sand', '#e9dcc4', { eintrag: 'fliese' }), '#cfbe9f': F('fliesenfuge', 'Fliesenfuge', 'keramik-sand', '#cfbe9f', { eintrag: 'fliese', ...KLEIN }),
'#b9bcbc': F('griff', 'Edelstahl', 'edelstahl', '#b9bcbc'), '#8f9393': F('becken', 'Becken', 'edelstahl', '#8f9393', DUNKEL), '#5b5f60': F('abfluss', 'Abfluss', 'edelstahl', '#5b5f60', KLEIN),
};
const EIGEN = {
'Eiche hell': F('holz', 'Holz', 'eiche_lang', '#e6d2b9'), Eiche: F('holz', 'Holz', 'eiche_natur', '#c49e76'), 'Eiche Platte': F('platte', 'Platte', 'eiche_natur', '#be9871'),
Nussbaum: F('nussbaum', 'Holz', 'nussbaum', '#836853', { toene: { nussbaum_hell: ['#a8815f', [1.71, 1.59, 1.33]], eiche_natur: ['#c59e76', [2.45, 2.47, 2.09]] } }),
Innen: F('korpus', 'Innen', 'lack-creme', '#e6d8c2', { eintrag: 'eiche_hell', schatten: true }), 'Lack creme': F('front', 'Front', 'lack-creme', '#efe9dd'),
'Boucle sand': F('stoff', 'Stoff', 'boucle-sand', '#ddd3c2'), Keder: F('keder', 'Keder', 'boucle-sand', '#cfc3ae', KLEIN), 'Stoff creme': F('stoff', 'Stoff', 'webstoff-creme', '#d4cbba'),
'Leinen weiss': F('bezug', 'Bettwäsche', 'leinen-weiss', '#f6f3ec'), 'Leinen creme': F('laken', 'Laken', 'leinen-creme', '#e9dfcd'), 'Plaid Salbei': F('plaid', 'Plaid', 'webstoff-salbei', '#a0ab98'),
'Kissen Salbei': F('kissen_salbei', 'Kissen Salbei', 'leinen-salbei', '#a0ab98'), 'Kissen Creme': F('kissen_creme', 'Kissen Creme', 'leinen-creme', '#efe7d8'), 'Kissen Terracotta': F('kissen_terracotta', 'Kissen Terracotta', 'leinen-terracotta', '#bd9480'),
Messing: F('griff', 'Messing', 'messing', '#a98c5b'), 'Griff bronze': F('griff', 'Griff', 'schwarzmetall', '#3a3029'), 'Schiene bronze': F('schiene', 'Schiene', 'schwarzmetall', '#4a3f34'), Stange: F('stange', 'Stange', 'schwarzmetall', '#4a3f34'), 'Stahl schwarz': F('gestell', 'Gestell', 'schwarzmetall', '#242427'),
};
const FOTO = { modern_wooden_cabinet: F('holz', 'Holz', 'nussbaum', '#6f4f38', { nurTon: true }) };
export const FEST_NAMEN = [/^Buch( \d)?$/, /^Stoff \d$/, /^Keramik( salbei| terracotta)?$/, /^(Fernseher|LED|Schirm|Rueckwand|Fuge|Glas|Putz)$/, /^#(17181a|2b2d30|0e0f10|2a2c2f|d9e4e8|fff1d2)$/,
/^(dunkel|led|spiegel|glas|bildschirm|blatt|erde|geflecht)$/, /^(papier|keramik|hochglanz)-(?!weiss$)/, /^papier-weiss$/,
/^(mid_century_lounge_chair|anthurium_botany_01|calathea_orbifolia_01|pachira_aquatica_01_(bark|leaves)|potted_plant_0(4|2_pot|2_leaves)|modern_arm_chair_01_(legs|pillow)|drawer_cabinet|ceramic_vase_0[124])$/];
export const istFest = (name) => FEST_NAMEN.some((r) => r.test(name));

export function flaecheVon(model, name) {
const fam = String(model || '').split('-')[0];
const t = (fam === 'salbei' && SALBEI[name]) || (fam === 'eigen' && EIGEN[name]) || (fam === 'real' && FOTO[name]);
if (t) return t;
const [a, b] = String(name).split(':'); const werk = b || a; const w = werkstoff(werk); if (!w || !eintragVon(werk)) return null;
return F(b ? a : werk, b ? gross(a) : w.name, werk, w.ton);
}

const FRONT = { eiche: ['eiche_natur', '#c8a06a'], eiche_hell: ['eiche', '#e0c8a4'], eiche_furnier: ['eiche_lang', '#ddc6a6'], eiche_dunkel: ['eiche_rauch', '#6e5237'],   // Schrankfronten (cabinet.js): Werkstoff und gezeichneter Ton
nussbaum: ['nussbaum', '#6b4a32'], nussbaum_hell: ['nussbaum_hell', '#916749'], birke: ['birke', '#e3cfa6'], kirsche: ['kirsche', '#b9714a'], esche_weiss: ['esche_weiss', '#ddd6c8'] };
const TUER = { weiss: ['lack-weiss', '#ffffff', '#b4b2ad'], eiche: ['eiche', '#dabd98', '#8a7052'], nussbaum: ['nussbaum', '#8a6146', '#3f2a1c'], nussbaum_hell: ['nussbaum_hell', '#a77f5d', '#5a3f2a'],
schwarzeiche: ['schwarzeiche', '#2f2c29', '#151311'], salbei: ['lack-salbei', '#9ba38d', '#666c5b'] };   // Türblatt und Fuge
export const frontFlaeche = (front) => (FRONT[front] ? F('front', 'Front', ...FRONT[front]) : null);
export const frontFuge = (front) => (FRONT[front] ? F('fuge', 'Fuge', FRONT[front][0], '#6f5d47', KLEIN) : null);
export const griffFlaeche = F('griff', 'Griff', 'edelstahl', '#9aa0a6');
export function tuerFlaeche(finish, part = 'blatt') {
if (!TUER[finish]) return null;
const [werk, ton, fuge] = TUER[finish];
return part === 'metall' ? F('griff', 'Drücker', 'edelstahl', '#d0d1cf') : part === 'fuge' ? F('fuge', 'Fuge', werk, fuge, DUNKEL) : F('blatt', 'Tür', werk, ton);
}
export const fensterFlaeche = F('rahmen', 'Fensterrahmen', 'lack-weiss', '#f5f5f2');
export const altTuerFlaeche = F('blatt', 'Tür', 'eiche_natur', '#a8794a');   // Türen ohne Oberfläche (ältere Projekte)
export const sockelFlaeche = (color) => (String(color).toLowerCase() === '#ffffff' ? F('sockel', 'Sockelleiste', 'lack-weiss', '#ffffff') : null);
export const pfettenFlaeche = (wood) => (werkstoff(wood) ? F('pfette', 'Pfette', wood, werkstoff(wood).ton) : null);
export const regalFlaeche = F('nussbaum', 'Holz', 'nussbaum', '#8a6146');
export const profilFlaeche = F('edelstahl', 'Profil', 'edelstahl', '#d0d1cf');
const LEUCHT = { '#b28f55': F('messing', 'Messing', 'messing', '#b28f55'), '#2b2b28': F('schwarz', 'Schwarz', 'schwarzmetall', '#2b2b28'), '#f4f3ef': F('gehaeuse', 'Gehäuse', 'lack-weiss', '#f4f3ef'),
'#e9e6df': F('marmor', 'Marmor', 'marmor', '#e9e6df'), '#c6c4be': F('stahl', 'Stahl', 'edelstahl', '#c6c4be') };
export const leuchtHolz = F('holz', 'Holz', 'eiche_natur', '#c8a06a');
const MIT_HOLZ = ['l_pendel_esstisch', 'l_pendel_opal', 'l_steh_schirm', 'l_nacht'];
export const leuchtFlaeche = (color) => LEUCHT[String(color).toLowerCase()] || null;

export function teile(it) {
let out = [];
if (it.regal) out = [regalFlaeche];
else if (it.art === 'glas') out = [profilFlaeche];
else if (it.leuchte && !it.model) out = [leuchtFlaeche(it.color), MIT_HOLZ.includes(it.leuchte) ? leuchtHolz : null];
else if (it.cab) out = [frontFlaeche(it.cab.front || 'eiche'), it.cab.handle === 'stange' ? griffFlaeche : null];
else if (it.bau) out = bauWerke(it).map((n) => flaecheVon(it.model, n));   // Objekt-Engine: je Rolle eine Fläche
else if (it.gen?.parts) out = it.gen.parts.map((q) => (q.material ? flaecheVon(it.model, q.material) : null));
else out = (MODELL_TEILE[it.model] || []).map((n) => flaecheVon(it.model, n));
const ids = new Set();
return out.filter((f) => f?.eintrag && !ids.has(f.id) && ids.add(f.id));
}

export function verwendet(p) {
const out = {};
const nimm = (e) => (out[e] ||= { anzahl: 0, items: [], andere: [] });
for (const it of Object.values(p.items || {})) {
const da = new Set(teile(it).filter((f) => f.werk !== 'wand' || it.werk?.[f.id]).map((f) => eintragVon(wahlVon(it, f.id).werk) || f.eintrag));
for (const e of da) { const z = nimm(e); z.anzahl++; z.items.push(it.id); }
}
const sonst = (f, was, n = 1) => { if (!f?.eintrag || !n) return; const z = nimm(f.eintrag); z.anzahl += n; if (!z.andere.includes(was)) z.andere.push(was); };
for (const o of Object.values(p.openings || {})) if (o.finish) sonst(tuerFlaeche(o.finish), 'tueren');
if (p.sockel?.on) sonst(sockelFlaeche(p.sockel.color), 'sockel');
if (p.roof?.purlins?.on) sonst(pfettenFlaeche(p.roof.purlins.wood), 'pfetten', p.roof.purlins.count || 1);
return out;
}

export const lin = (hex) => [1, 3, 5].map((k) => { const v = parseInt(hex.slice(k, k + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
export const hex = (rgb) => `#${rgb.map((v) => Math.round(255 * Math.min(1, v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0')).join('')}`;
export const faktor = (nach, von) => { const a = lin(nach); const b = lin(von); return a.map((v, i) => v / Math.max(b[i], 0.004)); };
const mal = (ton, f) => hex(lin(ton).map((v, i) => v * f[i]));

const HEX = /^#[0-9a-f]{6}$/;
export function parseWahl(s) {
const [a, b] = String(s || '').toLowerCase().split('@');
return a.startsWith('#') ? { werk: null, ton: HEX.test(a) ? a : null } : { werk: werkstoff(a) ? a : null, ton: HEX.test(b) ? b : null };
}
const wahlVon = (it, id) => parseWahl(it?.werk?.[id]);
const zielWerk = (wahl, werk) => (ARTEN[wahl] ? `${wahl}-${tonName(werk) || 'creme'}` : wahl);

export function loese(p, f, it = null) {
if (!f) return null;
const eigen = wahlVon(it, f.id);
if (f.werk === 'wand' && !eigen.werk && !eigen.ton) return null;   // eingeputzt: folgt der Wand (eingeputzt.js), nicht der Zeile „Weiß“
const eintrag = eigen.werk ? eintragVon(eigen.werk) : f.eintrag;
const P = p?.palette?.[eintrag];
const gewaehlt = P?.werk && !f.nurTon ? zielWerk(P.werk, eigen.werk || f.werk) : eigen.werk;
const werk = gewaehlt || f.werk;
let ton = eigen.ton || P?.ton || null;
if (!ton && P?.werk) { const e = eintragVon(werk); if (e && e !== eintrag) ton = p.palette[e]?.ton || null; }   // „Nussbaum -> Eiche“ ist die Eiche des Hauses
const fein = f.toene?.[werk];
const tausch = werk !== f.werk && !fein;
if (ton && !eigen.ton && (f.schatten || EINTRAEGE[eintrag]?.staffel) && EINTRAEGE[f.eintrag]) ton = mal(ton, faktor(f.ton, EINTRAEGE[f.eintrag].ton));
const genau = !ton && fein ? fein[1] : null;   // genau der abgestimmte Faktor
if (genau) ton = fein[0];
if (!ton && tausch && f.schatten) ton = mal(werkstoff(werk).ton, faktor(f.ton, EINTRAEGE[f.eintrag].ton));
return tausch || ton ? { werk, tausch, ton, ...(genau ? { faktor: genau } : {}) } : null;
}
export function farbeVon(p, f, it = null) { const q = loese(p, f, it); return q ? q.ton || werkstoff(q.werk).ton : f.ton; }

export function planFarbe(p, it) {
if (!p?.palette && !it.werk) return it.color;
const nah = (a, b) => Math.hypot(...[1, 3, 5].map((k) => parseInt(a.slice(k, k + 2), 16) - parseInt(b.slice(k, k + 2), 16)));
let best = null; let d = 64;
for (const f of teile(it)) { const e = nah(it.color, f.ton); if (e < d) { d = e; best = f; } }
if (!best || !(loese(p, best, it) || p.palette?.[eintragVon(wahlVon(it, best.id).werk) || best.eintrag])) return it.color;
const neu = farbeVon(p, best, it); return nah(neu, it.color) < 8 ? it.color : neu;   // abgestimmte Planfarben bleiben
}

export function cleanPalette(palette) {
const out = {};
for (const [id, v] of Object.entries(palette && typeof palette === 'object' ? palette : {})) {
if (!EINTRAEGE[id] || !v) continue;
const z = {};
if (v.werk && (werkstoff(v.werk) || ARTEN[v.werk])) z.werk = v.werk;
if (HEX.test(v.ton)) z.ton = v.ton;
if (z.werk || z.ton) out[id] = z;
}
return Object.keys(out).length ? out : null;
}

export const materialName = (key) => ARTEN[key]?.name || werkstoff(key)?.name || key;

export function setPalette(p, id, wert) {
const E0 = EINTRAEGE[id]; if (!E0) throw new Error(`Unbekannter Paletteneintrag „${id}“. Gültig: ${Object.keys(EINTRAEGE).join(', ')}`);
let neu = {};
if (wert !== null && wert !== 'standard') {
const w = typeof wert === 'string' ? (wert.startsWith('#') ? { ton: wert.toLowerCase() } : { werk: wert }) : wert;
neu = { ...p.palette?.[id], ...w };
if (w.ton && !HEX.test(String(w.ton).toLowerCase())) throw new Error(`Farbton „${w.ton}“ ungültig, erwartet #rrggbb`);
if (neu.ton) neu.ton = neu.ton.toLowerCase();
if (w.werk && !werkstoff(w.werk) && !ARTEN[w.werk]) throw new Error(`Unbekanntes Material „${w.werk}“. Für ${E0.name} z. B.: ${E0.wahl.join(', ')}`);
if (neu.werk === E0.werk) delete neu.werk;   // Standard wird nicht gespeichert (Stoffarten gelten immer: die Flächen haben verschiedene)
}
const alle = cleanPalette({ ...p.palette, [id]: neu });
if (alle) p.palette = alle; else delete p.palette;
}

export function setTeil(it, id, wert) {
const w = { ...it.werk };
if (wert) w[id] = String(wert).toLowerCase(); else delete w[id];
if (Object.keys(w).length) it.werk = w; else delete it.werk;
}

export function beschreibe(p, alle = false) {
const da = verwendet(p); const gruppe = Object.fromEntries(GRUPPEN);
return Object.entries(EINTRAEGE).filter(([id]) => alle || da[id] || p.palette?.[id]).map(([id, e]) => {
const P = p.palette?.[id]; const werk = P?.werk || e.werk;
return { id, name: e.name, gruppe: gruppe[e.gruppe], material: werk, material_name: materialName(werk), ton: P?.ton || (P?.werk && !ARTEN[P.werk] ? werkstoff(P.werk).ton : e.ton), geaendert: !!P, anzahl: da[id]?.anzahl || 0, materialien: e.wahl };
});
}
export function aendere(p, werte) {
const liste = Object.entries(werte || {}).filter(([, v]) => v !== undefined);
if (!liste.length) throw new Error('Nichts zu ändern: z. B. { "nussbaum": "#a77f5d" }');
const q = { palette: cleanPalette(p.palette) || undefined };   // erst alles prüfen, dann übernehmen
for (const [id, v] of liste) {
const [werk, ton] = typeof v === 'string' ? v.split('@') : [];
setPalette(q, id, ton ? { werk, ton } : v);
}
if (q.palette) p.palette = q.palette; else delete p.palette;
}
