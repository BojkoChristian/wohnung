import { werkstoff } from './werkstoff-data.js';
import { holztoene } from './furniture-eigene.js';
const R = (file, cat, name, w, h, d, y0, color, extra = {}) => [`real_${file}`, { cat, name, w, d, h, y0, color, model: `real-${file}`, ...extra }];
const ROWS = [
R('sofa3', 'Wohnen', 'Sofa 3-Sitzer Bouclé', 226, 93.6, 96, 0, '#e4d9c6'),
R('sofa2', 'Wohnen', 'Sofa 2-Sitzer Bouclé', 172, 93.4, 96, 0, '#e4d9c6'),
R('sofa_recamiere', 'Wohnen', 'Sofa mit Récamiere', 250, 92.6, 157.5, 0, '#a09d97', { lform: { leg: 0.355, back: 0.61 } }),
R('sessel', 'Wohnen', 'Cocktailsessel rund', 78, 81.5, 77.3, 0, '#9ba38d'),
R('loungesessel', 'Wohnen', 'Loungesessel Leder, drehbar', 100.9, 116.9, 119, 0, '#5a3a2a'),
R('sessel_leder', 'Wohnen', 'Sessel Holz, Leder schwarz', 82, 102.3, 98.7, 0, '#2a2724'),
R('pouf', 'Wohnen', 'Pouf Bouclé', 55.1, 41.6, 55.2, 0, '#e4d9c6'),
R('couchtisch_rund', 'Wohnen', 'Couchtisch rund, Travertin', 90, 38, 90, 0, '#d9cbb2'),
R('couchtisch_eckig', 'Wohnen', 'Couchtisch Eiche mit Ablage', 115, 39.7, 62, 0, '#dabd98'),
R('beistelltisch', 'Wohnen', 'Beistelltisch rund', 43, 52.6, 43, 0, '#dabd98'),
R('konsole', 'Wohnen', 'Konsolentisch Eiche', 110, 78, 36, 0, '#dabd98'),
R('sideboard', 'Wohnen', 'Sideboard Eiche mit Lamellen', 180, 74.1, 45, 0, '#dabd98'),
R('sideboard_nussbaum', 'Wohnen', 'Sideboard Nussbaum 244', 244, 68, 52, 0, '#4a352a'),
R('tvboard', 'Wohnen', 'TV-Board Eiche 200', 200, 46, 40, 0, '#dabd98'),
R('fernseher', 'Wohnen', 'Fernseher 65 Zoll', 145, 90, 25.1, 46, '#08090a'),
R('buecherregal', 'Wohnen', 'Bücherregal Eiche, gefüllt', 100, 200, 32, 0, '#dabd98'),
R('regal_offen', 'Wohnen', 'Regal offen, Eiche und Metall', 121.6, 162, 34, 0, '#dabd98'),
R('regal_niedrig', 'Wohnen', 'Regal niedrig, gefüllt', 100, 82.1, 34, 0, '#dabd98'),
R('regal_schubladen', 'Wohnen', 'Regal mit Schubladen, Eiche und Metall', 114.1, 188.1, 48.8, 0, '#a97c4a'),
R('hochschrank', 'Wohnen', 'Schrank mit zwei Türen 80', 80, 180.1, 42.9, 0, '#dabd98'),
R('lautsprecher', 'Wohnen', 'Standlautsprecher Eiche', 24, 95, 30, 0, '#dabd98'),
R('esstisch', 'Essen', 'Esstisch Eiche 180 × 90', 180, 75, 90, 0, '#dabd98'),
R('esstisch_rund', 'Essen', 'Esstisch rund 120, Eiche', 120, 74.5, 120, 0, '#dabd98'),
R('stuhl_polster', 'Essen', 'Polsterstuhl mit Holzbeinen', 46.9, 83.1, 53.2, 0, '#cbb99d'),
R('stuhl_holz', 'Essen', 'Holzstuhl mit Ledersitz', 50.6, 79.2, 52.1, 0, '#dabd98'),
R('freischwinger', 'Essen', 'Freischwinger, Wiener Geflecht', 49.5, 81.5, 55, 0, '#c9a678'),
R('barhocker', 'Essen', 'Barhocker Leder, Sitzhöhe 66', 44.8, 86.1, 43.8, 0, '#8d5a3a'),
R('bank', 'Essen', 'Sitzbank Eiche mit Polster', 140, 49.2, 36, 0, '#dabd98'),
R('bett_180', 'Schlafen', 'Polsterbett 180 × 200', 197.3, 104.2, 219.7, 0, '#cbb99d'),
R('bett_160', 'Schlafen', 'Polsterbett 160 × 200', 177.5, 104.3, 219.3, 0, '#cbb99d'),
R('bett_140', 'Schlafen', 'Polsterbett 140 × 200', 157.3, 104.2, 221.5, 0, '#cbb99d'),
R('bett_90', 'Schlafen', 'Polsterbett 90 × 200', 107.3, 104.3, 220.1, 0, '#cbb99d'),
R('kinderbett', 'Schlafen', 'Hausbett Kind 90 × 200', 98.2, 148.1, 208, 0, '#dabd98'),
R('etagenbett', 'Schlafen', 'Etagenbett 90 × 200', 101.6, 184.4, 208, 0, '#dabd98'),
R('nachttisch', 'Schlafen', 'Nachttisch Eiche', 48, 52.1, 40, 0, '#dabd98'),
R('kommode', 'Schlafen', 'Kommode Eiche 120', 120, 84.1, 45, 0, '#dabd98'),
R('schrank_schiebe', 'Schlafen', 'Schiebetürenschrank 200', 200, 220, 62, 0, '#dabd98'),
R('schrank_dreh', 'Schlafen', 'Kleiderschrank 150, drei Türen', 150, 216, 63.2, 0, '#e4d9c6'),
R('standspiegel', 'Schlafen', 'Standspiegel mit Bogen', 72, 179.6, 18.7, 0, '#dfe7ec'),
R('wc_wand', 'Bad', 'WC wandhängend', 36, 36.2, 53, 7, '#f1efea'),
R('druckplatte', 'Bad', 'Drückerplatte fürs WC', 24.6, 16.4, 1.2, 100, '#f1efea'),
R('handwaschbecken', 'Bad', 'Handwaschbecken 52, halb eingelassen', 52, 27, 28, 75, '#f1efea'),
R('waschtisch_80', 'Bad', 'Waschtisch 80 mit Unterschrank', 80, 64, 47.5, 34, '#dabd98'),
R('waschtisch_120', 'Bad', 'Doppelwaschtisch 120 mit Unterschrank', 120, 64, 47.5, 34, '#dabd98'),
R('waschtisch_eiche', 'Bad', 'Waschtisch Eiche 140 × 50, zwei Auszüge', 140, 80.7, 50, 32, '#ddc6a6'),
R('dusche_unterputz', 'Bad', 'Unterputz-Duschset mit Regen- und Handbrause', 30, 154.1, 53, 61, '#c3c4c2', { gang: 9 }),
R('wanne_unterputz', 'Bad', 'Unterputz-Wannenset mit Wandauslauf und Handbrause', 62.4, 53.3, 19, 61.5, '#c3c4c2', { gang: 9 }),
R('aufsatzbecken', 'Bad', 'Aufsatzbecken rund', 41, 13, 41, 85, '#e4d9c6'),
R('wanne_frei', 'Bad', 'Badewanne frei stehend 170', 170, 60.8, 78, 0, '#f1efea'),
R('wanne_einbau', 'Bad', 'Badewanne 180 × 80', 180, 56, 80, 0, '#f1efea'),
R('dusche', 'Bad', 'Dusche bodengleich 120 × 90 mit Glas', 120, 210, 90, 0, '#cfe6f3', { schatten: false }),
R('spiegel_licht', 'Bad', 'Spiegel mit Licht 80 × 70', 80, 70, 3.2, 115, '#dfe7ec', { light: true, leuchte: 'real_spiegel_licht', lamp: { art: 'linie', dir: 'vorne', y: 0.6, z: 0.5, strahl: 165, lumen: 700, kelvin: 3000, schein: 0 } }),
R('spiegelschrank', 'Bad', 'Spiegelschrank 80, zwei Türen', 80, 70.3, 14.7, 115, '#dfe7ec'),
R('spiegel_rund', 'Bad', 'Wandspiegel rund 80', 80, 80, 2.8, 110, '#dfe7ec'),
R('spiegelschrank_einbau', 'Bad', 'Einbau-Spiegelschrank 110 × 70 mit Lichtkante', 110, 70, 12.4, 118, '#dfe7ec', { openModel: 'real-spiegelschrank_einbau_offen', leaves: [{ at: -0.4945, len: 0.4932, side: 1 }, { at: 0.4945, len: -0.4932, side: 1 }],
light: true, leuchte: 'real_spiegelschrank_einbau', lamp: { art: 'linie', dir: 'unten', cm: -0.4, z: 0.4, strahl: 150, lumen: 220, kelvin: 2700, schein: 0 } }),
R('handtuchheizkoerper', 'Bad', 'Handtuchheizkörper schwarz', 50, 130, 9.4, 35, '#1f1f20'),
R('waschmaschine', 'Bad', 'Waschmaschine', 60, 85, 64.4, 0, '#f1efea'),
R('trockner', 'Bad', 'Trockner', 60, 85, 63.6, 0, '#f1efea'),
R('waschturm', 'Bad', 'Waschturm mit Trockner', 60, 170, 64.4, 0, '#f1efea'),
R('muelleimer', 'Bad', 'Tretmülleimer Edelstahl', 27.9, 60, 31.4, 0, '#c3c4c2'),
R('kueche_unter60', 'Küche', 'Unterschrank 60', 60, 90, 60, 0, '#f1efea'),
R('kueche_schub80', 'Küche', 'Unterschrank 80 (Schubladen)', 80, 90, 60, 0, '#f1efea'),
R('kueche_spuele80', 'Küche', 'Spülenschrank 80 mit Armatur', 80, 114, 60, 0, '#f1efea'),
R('kueche_herd60', 'Küche', 'Herd 60 mit Backofen', 60, 90.6, 64.3, 0, '#f1efea'),
R('kueche_ecke90', 'Küche', 'Eckschrank 90 × 90 (Tür vorn links)', 90, 90, 90, 0, '#f1efea'),
R('kueche_haenge60', 'Küche', 'Hängeschrank 60', 60, 71.2, 35, 140, '#f1efea'),
R('kueche_hoch60', 'Küche', 'Hochschrank 60', 60, 215, 59.8, 0, '#f1efea'),
R('dunsthaube', 'Küche', 'Dunstabzug Edelstahl 90', 90, 75.1, 50.1, 160, '#c3c4c2'),
R('kuehlschrank', 'Küche', 'Kühlschrank Edelstahl', 60, 186, 69.6, 0, '#c3c4c2'),
R('kuehlschrank_klein', 'Küche', 'Kühlschrank klein, weiß', 60, 85, 62.6, 0, '#f1efea'),
R('mikrowelle', 'Küche', 'Mikrowelle Edelstahl', 49, 28, 36.8, 90, '#c3c4c2'),
R('kaffeemaschine', 'Küche', 'Siebträgermaschine', 28, 39.1, 35.6, 90, '#c3c4c2'),
R('toaster', 'Küche', 'Toaster creme', 31.2, 18.6, 16.5, 90, '#e4d9c6'),
R('schreibtisch', 'Arbeiten', 'Schreibtisch Eiche 140', 140, 75.1, 70, 0, '#dabd98'),
R('eckschreibtisch', 'Arbeiten', 'Eckschreibtisch 160 × 160', 160, 75, 160, 0, '#dabd98', { lform: { leg: 0.4063, back: 0.4063 } }),
R('buerostuhl', 'Arbeiten', 'Bürostuhl drehbar', 66.5, 102, 63.2, 0, '#403f3e'),
R('monitor', 'Arbeiten', 'Monitor 27 Zoll', 61, 47.5, 18, 75, '#08090a'),
R('laptop', 'Arbeiten', 'Laptop aufgeklappt', 31, 20.7, 28, 75, '#a09d97'),
R('garderobe', 'Flur', 'Garderobe mit Sitzbank', 110, 190, 36, 0, '#dabd98'),
R('hakenleiste', 'Flur', 'Hakenleiste Eiche', 80, 10, 9.6, 160, '#dabd98'),
R('garderobenstaender', 'Flur', 'Garderobenständer Eiche', 34, 173.5, 34, 0, '#dabd98'),
R('schuhschrank', 'Flur', 'Schuhschrank schmal', 81.2, 118, 23.3, 0, '#f1efea'),
R('fussmatte', 'Flur', 'Fußmatte 75 × 50', 75, 1.2, 50, 0, '#403f3e'),
R('teppich_berber', 'Deko & Pflanzen', 'Teppich Berber 240 × 170', 240, 1.4, 170, 0, '#e4d9c6'),
R('teppich_gross', 'Deko & Pflanzen', 'Teppich Salbei 300 × 200', 300, 1, 200, 0, '#9ba38d'),
R('teppich_rund', 'Deko & Pflanzen', 'Teppich rund 200', 200, 1.2, 200, 0, '#cbb99d'),
R('pflanze_gross', 'Deko & Pflanzen', 'Zimmerbaum im Topf', 90.7, 191.7, 85.7, 0, '#4f6b3c', { schatten: [-0.033, 0.096, 0.38] }),
R('pflanze_blatt', 'Deko & Pflanzen', 'Blattpflanze im Topf', 89.6, 73.2, 114.2, 0, '#4f6b3c', { schatten: [-0.032, -0.071, 0.34] }),
R('pflanze_calathea', 'Deko & Pflanzen', 'Calathea im Topf', 60.1, 57.3, 52.6, 0, '#4f6b3c', { schatten: [-0.005, 0.103, 0.4] }),
R('pflanze_terracotta', 'Deko & Pflanzen', 'Philodendron, Terracottatopf', 70.1, 84.1, 65.7, 0, '#4f6b3c', { schatten: [0.066, 0.14, 0.55] }),
R('pflanze_klein', 'Deko & Pflanzen', 'Sukkulente klein', 16.8, 26.7, 18.5, 0, '#4f6b3c'),
R('vorhang', 'Deko & Pflanzen', 'Vorhang Leinen, zwei Schals', 211.2, 243.6, 14.5, 0, '#e4d9c6'),
R('bilder_zwei', 'Deko & Pflanzen', 'Bilder, zwei Rahmen 50 × 70', 106, 70, 2.2, 125, '#dabd98'),
R('bild_gross', 'Deko & Pflanzen', 'Bild 70 × 100, Rahmen schwarz', 70, 100, 2.6, 105, '#2f2c29'),
R('vasen', 'Deko & Pflanzen', 'Vasen, drei Stück', 44.1, 40.1, 38.8, 0, '#b9b6af'),
R('buecher_stapel', 'Deko & Pflanzen', 'Bücherstapel mit Schale', 28.8, 14.1, 21.4, 0, '#e4d9c6'),
R('buecher_reihe', 'Deko & Pflanzen', 'Bücherreihe', 47.4, 26.9, 17.6, 0, '#e4d9c6'),
];
export const REAL_PRESETS = Object.fromEntries(ROWS);
export const REAL_MODELS = Object.fromEntries(ROWS.flatMap(([, v]) => [v.model, v.openModel]).filter(Boolean).map((id) => [id, `assets/models/real/${id.slice(5)}.glb`]));
export const POLYHAVEN = ['sessel_leder', 'loungesessel', 'sideboard_nussbaum', 'regal_schubladen', 'pflanze_gross', 'pflanze_blatt', 'pflanze_calathea', 'pflanze_terracotta', 'pflanze_klein', 'vasen'];

const HOLZ = ['eiche', 'nussbaum', 'schwarzeiche', 'lack-weiss'];
const stoff = (art, ...toene) => toene.map((t) => `${art}-${t}`);
const BOUCLE = [...stoff('boucle', 'creme', 'salbei', 'grau'), ...stoff('cord', 'sand', 'salbei', 'terracotta'), 'leinen-anthrazit'];
const WEB = [...stoff('webstoff', 'sand', 'salbei', 'grau', 'terracotta', 'anthrazit'), 'boucle-creme', 'leder-schwarz'];
const ARMATUR = ['Armatur', 'edelstahl', ['edelstahl', 'schwarzmetall', 'messing']];
const EICHE = ['eiche_lang', 'eiche_natur', 'eiche_rauch', 'lack-weiss'];   // mit 1,83 m Rapport, für breite Fronten
const LACK = [...stoff('lack', 'weiss', 'creme', 'salbei', 'anthrazit'), 'eiche', 'nussbaum'];
const holz = (...rest) => [['Holz', 'eiche', HOLZ], ...rest];
const bett = holz(['Kopfteil', 'leinen-sand', [...stoff('leinen', 'sand', 'grau', 'salbei', 'anthrazit'), 'boucle-creme', 'cord-salbei']], ['Überwurf', 'waffel-salbei', stoff('waffel', 'salbei', 'sand', 'terracotta', 'grau')]);
const front = [['Front', 'lack-weiss', LACK], ['Arbeitsplatte', 'eiche', ['eiche', 'nussbaum', 'schwarzeiche', 'marmor']]];
const sofa = (s) => [['Stoff', s, [...new Set([s, ...BOUCLE])]], ['Füße', 'eiche', ['eiche', 'nussbaum', 'schwarzeiche']]];
const FARBEN = {
sofa3: sofa('boucle-creme'), sofa2: sofa('boucle-creme'), sofa_recamiere: sofa('webstoff-grau'), sessel: [['Stoff', 'boucle-salbei', ['boucle-salbei', 'boucle-creme', 'boucle-grau', 'cord-terracotta', 'cord-sand', 'samt-tanne']]], pouf: [['Stoff', 'boucle-creme', BOUCLE]],
couchtisch_rund: [['Platte', 'travertin', ['travertin', 'marmor', 'eiche', 'nussbaum', 'schwarzeiche']], ['Fuß', 'eiche', HOLZ]], couchtisch_eckig: holz(), beistelltisch: [['Platte', 'eiche', [...HOLZ, 'travertin', 'marmor']]], konsole: holz(), sideboard: holz(), tvboard: holz(), buecherregal: holz(), regal_offen: holz(), regal_niedrig: holz(), hochschrank: holz(), lautsprecher: holz(),
esstisch: holz(), esstisch_rund: holz(), stuhl_polster: holz(['Stoff', 'webstoff-sand', WEB]), stuhl_holz: holz(['Sitz', 'leder-schwarz', ['leder-schwarz', 'leder-braun', 'webstoff-sand', 'boucle-creme']]), freischwinger: [['Rahmen', 'schwarzeiche', ['schwarzeiche', 'eiche', 'nussbaum']], ['Gestell', 'chrom', ['chrom', 'schwarzmetall', 'messing']]], barhocker: [['Bezug', 'leder-braun', ['leder-braun', 'leder-schwarz', 'leder-creme', 'boucle-creme', 'webstoff-salbei']]], bank: holz(['Polster', 'leinen-grau', stoff('leinen', 'grau', 'sand', 'salbei', 'anthrazit')]),
bett_180: bett, bett_160: bett, bett_140: bett, bett_90: bett, kinderbett: holz(['Überwurf', 'waffel-terracotta', stoff('waffel', 'terracotta', 'salbei', 'blau', 'sand')]), nachttisch: holz(), kommode: holz(), schrank_schiebe: holz(['Zweite Tür', 'lack-creme', ['lack-creme', 'lack-weiss', 'lack-salbei', 'eiche', 'nussbaum', 'spiegel']]), schrank_dreh: [['Türen', 'lack-creme', LACK], ['Korpus', 'eiche', HOLZ]], standspiegel: [['Rahmen', 'schwarzmetall', ['schwarzmetall', 'messing', 'eiche']]], spiegel_rund: [['Rahmen', 'messing', ['messing', 'schwarzmetall', 'eiche', 'chrom']]],
waschtisch_eiche: [['Holz', 'eiche_lang', EICHE], ARMATUR], dusche_unterputz: [ARMATUR], wanne_unterputz: [ARMATUR],
handwaschbecken: [['Armatur', 'edelstahl', ['edelstahl', 'chrom', 'schwarzmetall', 'messing']]], waschtisch_80: holz(['Armatur', 'edelstahl', ['edelstahl', 'schwarzmetall', 'messing']]), waschtisch_120: holz(['Armatur', 'edelstahl', ['edelstahl', 'schwarzmetall', 'messing']]), aufsatzbecken: [['Keramik', 'keramik-creme', stoff('keramik', 'creme', 'weiss', 'anthrazit', 'salbei')]], dusche: [['Armatur', 'schwarzmetall', ['schwarzmetall', 'edelstahl', 'messing']]], handtuchheizkoerper: [['Farbe', 'schwarzmetall', ['schwarzmetall', 'lack-weiss', 'edelstahl']], ['Handtuch', 'frottee-salbei', stoff('frottee', 'salbei', 'weiss', 'sand', 'terracotta')]],
kueche_unter60: front, kueche_schub80: front, kueche_spuele80: front, kueche_herd60: front, kueche_haenge60: [front[0]], kueche_ecke90: front, kuehlschrank_klein: [['Farbe', 'lack-weiss', stoff('lack', 'weiss', 'creme', 'salbei', 'schwarz', 'blau')]], toaster: [['Farbe', 'lack-creme', stoff('lack', 'creme', 'weiss', 'salbei', 'schwarz')]], eckschreibtisch: holz(), etagenbett: holz(),  kueche_hoch60: [front[0]], kuehlschrank: [['Front', 'edelstahl', ['edelstahl', 'lack-weiss', 'lack-schwarz', 'lack-salbei']]],
schreibtisch: holz(), buerostuhl: [['Stoff', 'webstoff-anthrazit', WEB]], garderobe: holz(['Polster', 'leinen-salbei', stoff('leinen', 'salbei', 'sand', 'grau', 'anthrazit')]), hakenleiste: holz(), garderobenstaender: holz(), schuhschrank: [['Front', 'lack-weiss', LACK]],
teppich_berber: [['Grund', 'schlinge-creme', stoff('schlinge', 'creme', 'sand', 'grau')]], teppich_gross: [['Farbe', 'teppich-salbei', stoff('teppich', 'salbei', 'creme', 'sand', 'grau', 'terracotta', 'anthrazit')]], teppich_rund: [['Farbe', 'teppich-sand', stoff('teppich', 'sand', 'creme', 'salbei', 'grau', 'terracotta')]], fussmatte: [['Farbe', 'schlinge-anthrazit', stoff('schlinge', 'anthrazit', 'sand', 'grau')]], vorhang: [['Stoff', 'leinen-creme', stoff('leinen', 'creme', 'weiss', 'sand', 'salbei', 'grau')]],
};
const mitHell = (wahl) => wahl.map(([name, von, liste]) => [name, von, liste.flatMap((k) => (k === 'nussbaum' ? [k, 'nussbaum_hell'] : [k]))]);
const WAHL = new Map(Object.entries(FARBEN).map(([k, v]) => [k, mitHell(v)]));
const REGAL = mitHell([['Holz', 'nussbaum', ['nussbaum', 'eiche', 'schwarzeiche', 'lack-weiss', 'lack-salbei']]]);
export const farbwahl = (it) => it.art === 'glas' ? [['Profil', 'edelstahl', ['edelstahl', 'schwarzmetall']]] : it.regal ? REGAL : holztoene(it) ? [['Holz', holztoene(it).von, Object.keys(holztoene(it).toene)]] : WAHL.get(String(it.model || '').replace(/^real-/, '')) || [];
export function setWerk(it, von, nach) { const w = { ...(it.werk || {}) }; if (!nach || nach === von) delete w[von]; else w[von] = nach; if (Object.keys(w).length) it.werk = w; else delete it.werk; if (it.art !== 'glas' && farbwahl(it)[0]?.[1] === von) it.color = holztoene(it)?.toene[nach || von]?.farbe || werkstoff(nach || von).ton; }

const NEU = {
toilet: 'wc_wand!', toiletSquare: 'wc_wand!', bathroomSink: 'waschtisch_80!', bathroomSinkSquare: 'waschtisch_80!', bathroomCabinetDrawer: 'waschtisch_80!', bathroomMirror: 'spiegel_licht', bathroomCabinet: 'spiegelschrank', shower: 'dusche', showerRound: 'dusche', bathtub: 'wanne_einbau', washer: 'waschmaschine', dryer: 'trockner', washerDryerStacked: 'waschturm', trashcan: 'muelleimer',
kitchenCabinet: 'kueche_unter60', kitchenCabinetDrawer: 'kueche_schub80', kitchenSink: 'kueche_spuele80!', kitchenStove: 'kueche_herd60', kitchenStoveElectric: 'kueche_herd60', kitchenCabinetUpper: 'kueche_haenge60', kitchenCabinetUpperDouble: 'kueche_haenge60', kitchenCabinetUpperLow: 'kueche_haenge60', hoodLarge: 'dunsthaube', hoodModern: 'dunsthaube', kitchenFridge: 'kuehlschrank', kitchenFridgeLarge: 'kuehlschrank', kitchenFridgeSmall: 'kuehlschrank_klein', kitchenCabinetCornerInner: 'kueche_ecke90', kitchenCabinetCornerRound: 'kueche_ecke90', kitchenCabinetUpperCorner: 'kueche_haenge60', kitchenMicrowave: 'mikrowelle', kitchenCoffeeMachine: 'kaffeemaschine', toaster: 'toaster',
loungeSofa: 'sofa2', loungeSofaLong: 'sofa_recamiere', loungeSofaCorner: 'eigen_ecksofa', loungeDesignSofaCorner: 'eigen_ecksofa', loungeDesignSofa: 'sofa3', loungeDesignChair: 'sofa2', loungeChair: 'sessel', loungeChairRelax: 'loungesessel', loungeSofaOttoman: 'pouf', tableCoffee: 'couchtisch_eckig', tableCoffeeGlass: 'couchtisch_eckig', tableCoffeeSquare: 'couchtisch_rund', tableCoffeeGlassSquare: 'couchtisch_rund', sideTable: 'konsole', sideTableDrawers: 'konsole', cabinetTelevision: 'tvboard', cabinetTelevisionDoors: 'tvboard', televisionModern: 'fernseher',
bookcaseOpen: 'regal_offen', bookcaseOpenLow: 'regal_niedrig', bookcaseClosed: 'buecherregal', bookcaseClosedDoors: 'hochschrank', bookcaseClosedWide: 'regal_offen', speaker: 'lautsprecher', chair: 'stuhl_holz', chairCushion: 'stuhl_holz', chairModernCushion: 'stuhl_polster', chairModernFrameCushion: 'freischwinger', chairRounded: 'stuhl_polster', stoolBar: 'barhocker', stoolBarSquare: 'barhocker', bench: 'bank!', benchCushion: 'bank!', benchCushionLow: 'bank',
table: 'esstisch', tableCloth: 'esstisch', tableGlass: 'esstisch', tableCross: 'esstisch', tableCrossCloth: 'esstisch', tableRound: 'esstisch_rund', coatRack: 'hakenleiste!', coatRackStanding: 'garderobenstaender', rugRectangle: 'teppich_gross', rugRounded: 'teppich_rund', rugRound: 'teppich_rund', rugSquare: 'teppich_berber', rugDoormat: 'fussmatte', pottedPlant: 'pflanze_gross', plantSmall1: 'pflanze_klein', plantSmall2: 'pflanze_klein', plantSmall3: 'pflanze_klein',
bedDouble: 'bett_160', bedSingle: 'bett_90', cabinetBed: 'nachttisch', cabinetBedDrawer: 'nachttisch', cabinetBedDrawerTable: 'nachttisch', desk: 'schreibtisch', deskCorner: 'eckschreibtisch', bedBunk: 'etagenbett', chairDesk: 'buerostuhl', computerScreen: 'monitor', laptop: 'laptop',
};
const QUADER = { doppelwaschtisch: 'waschtisch_120!', dusche: 'dusche!', handtuchheizkoerper: 'handtuchheizkoerper', kleiderschrank: 'schrank_schiebe', kommode: 'kommode', kuehlschrank: 'kuehlschrank', herd: 'kueche_herd60', spuele: 'kueche_spuele80!', schrank: 'hochschrank', regal: 'regal_offen', bett90: 'bett_90' };
export const VERALTET = [...Object.keys(NEU).map((k) => `k_${k}`), ...Object.keys(QUADER)];
export function nachfolger(it, presets, ersetzt) {
let k = null; const alt = String(it.model || '');
if (alt.startsWith('kenney-')) k = NEU[alt.slice(7)];
else if (!alt && !it.bau && !it.cab && !it.walk && !it.light) { const q = Object.keys(presets).find((n) => !presets[n].model && presets[n].name === it.name && presets[n].cat === it.cat); k = q && (QUADER[q] || NEU[String(ersetzt[q] || '').slice(2)]); }
if (!k) return null; if (k === 'waschtisch_80!' && it.w > 100) k = 'waschtisch_120!';
const key = k.startsWith('eigen_') ? k : `real_${k.replace('!', '')}`; return { key, preset: presets[key], hoehe: k.endsWith('!') };
}
export function tauschen(it, neu, presets) {
const alt = Object.values(presets).find((v) => (it.model ? v.model === it.model : !v.model && v.name === it.name)); if (alt && alt.name === it.name) it.name = neu.preset.name;
Object.assign(it, { model: neu.preset.model, color: neu.preset.color, cat: neu.preset.cat }); if (neu.hoehe) { it.h = neu.preset.h; it.y0 = neu.preset.y0; }
delete it.openModel; delete it.open; delete it.werk; if (neu.preset.lamp) Object.assign(it, { light: true, leuchte: neu.preset.leuchte, lumen: neu.preset.lamp.lumen, kelvin: neu.preset.lamp.kelvin });
for (const k of ['lform', 'schatten']) { delete it[k]; if (neu.preset[k] !== undefined) it[k] = JSON.parse(JSON.stringify(neu.preset[k])); } return it;
}
