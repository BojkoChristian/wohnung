const HOLZ = { rau: 0.52, relief: 0.8, spiegel: 0.7, kachel: 1 };
const EICHE_LANG = { rau: 0.62, relief: 0.55, spiegel: 0.5, kachel: [2, 1] };
const FEST = {
eiche: { name: 'Eiche hell', bild: 'eiche', ton: '#dabd98', ...HOLZ },
eiche_lang: { name: 'Eiche hell', bild: 'eiche_lang', ton: '#ddc6a6', ...EICHE_LANG },
eiche_natur: { name: 'Eiche natur', bild: 'eiche_lang', ton: '#bd9a73', faerbung: [0.7, 0.62, 0.53], ...EICHE_LANG },
eiche_rauch: { name: 'Räuchereiche', bild: 'eiche_lang', ton: '#66564a', faerbung: [0.17, 0.16, 0.155], ...EICHE_LANG },
fichte: { name: 'Fichte hell', bild: 'eiche', ton: '#e6cda3', faerbung: [1.1, 1.14, 1.08], ...HOLZ, rau: 0.6 },   // das Eichenbild, heller und gelber (Pfetten)
nussbaum: { name: 'Nussbaum', bild: 'nussbaum', ton: '#8a6146', ...HOLZ },
nussbaum_hell: { name: 'Nussbaum hell', bild: 'nussbaum', ton: '#a77f5d', faerbung: [1.52, 1.77, 1.79], ...HOLZ },   // dasselbe Bild, heller und wärmer
birke: { name: 'Birke', bild: 'eiche', ton: '#e3cfa6', faerbung: [1.1, 1.23, 1.21], ...HOLZ },
kirsche: { name: 'Kirsche', bild: 'eiche', ton: '#b9714a', faerbung: [0.69, 0.32, 0.22], ...HOLZ },
esche_weiss: { name: 'Esche weiß', bild: 'eiche', ton: '#ddd6c8', faerbung: [1.03, 1.32, 1.84], ...HOLZ },
schwarzeiche: { name: 'Eiche schwarz', bild: 'schwarzeiche', ton: '#2f2c29', ...HOLZ, rau: 0.5 },
kelim: { name: 'Kelim', bild: 'kelim', ganz: true, ton: '#9a5a3e', rau: 0.97, spiegel: 0.12 },
geflecht: { name: 'Wiener Geflecht', bild: 'geflecht', ton: '#c9a678', kachel: 0.2, relief: 1, rau: 0.7, spiegel: 0.4 },
travertin: { name: 'Travertin', bild: 'travertin', ton: '#d9cbb2', kachel: 1.2, rau: 0.42, spiegel: 0.8 },
beton: { name: 'Beton', ton: '#aeaba4', rau: 0.9, spiegel: 0.15 },
marmor: { name: 'Marmor weiß', bild: 'marmor', ton: '#eceae6', kachel: 1.5, rau: 0.22, spiegel: 1 },
chrom: { name: 'Chrom', ton: '#e6e7e7', rau: 0.08, metall: 1, spiegel: 1.3 },
edelstahl: { name: 'Edelstahl', ton: '#d0d1cf', rau: 0.32, metall: 1, spiegel: 1.4 },
messing: { name: 'Messing', ton: '#c2a068', rau: 0.3, metall: 1, spiegel: 1.3 },
schwarzmetall: { name: 'Metall schwarz', ton: '#1f1f20', rau: 0.45, metall: 0.4, spiegel: 0.8 },
spiegel: { name: 'Spiegel', ton: '#eef2f2', rau: 0.02, metall: 1, spiegel: 1 },
glas: { name: 'Glas', ton: '#e3efec', rau: 0.03, deckkraft: 0.16, spiegel: 1.2, doppelt: true },
bildschirm: { name: 'Bildschirm', ton: '#08090a', rau: 0.1, spiegel: 0.7 },
wand: { name: 'Wie die Wand', ton: '#ffffff', rau: 0.95, spiegel: 0 },   // nimmt die Oberfläche der Wand dahinter an (eingeputzt.js), ohne Haus weiß verputzt
dunkel: { name: 'Fuge', ton: '#26231f', rau: 0.9, spiegel: 0.2 },
led: { name: 'Licht', ton: '#fff1d8', rau: 1, leuchtet: 0.9, spiegel: 0 },
blatt: { name: 'Blatt', ton: '#4f6b3c', rau: 0.5, spiegel: 0.6, doppelt: true },
erde: { name: 'Erde', ton: '#3f3128', rau: 1, spiegel: 0.1 },
};
export const ARTEN = {
boucle: { name: 'Bouclé', bild: 'boucle', kachel: 0.34, relief: 1, rau: 0.95 },
leinen: { name: 'Leinen', bild: 'leinen', kachel: 0.27, relief: 0.9, rau: 0.95 },
webstoff: { name: 'Webstoff', bild: 'webstoff', kachel: 0.4, relief: 0.8, rau: 0.95 },
cord: { name: 'Cord', bild: 'cord', kachel: 0.27, relief: 1, rau: 0.9 },
samt: { name: 'Samt', bild: 'samt', kachel: 0.28, relief: 0.8, rau: 0.8 },
frottee: { name: 'Frottee', bild: 'frottee', kachel: 0.37, relief: 1, rau: 1 },
waffel: { name: 'Waffelpiqué', bild: 'waffel', kachel: 0.28, relief: 0.8, rau: 1 },
teppich: { name: 'Teppich', bild: 'teppich', kachel: 0.5, relief: 1, rau: 1 },
schlinge: { name: 'Schlingenteppich', bild: 'schlinge', kachel: 1.7, relief: 1, rau: 1 },
leder: { name: 'Leder', bild: 'leder', kachel: 0.3, relief: 1, rau: 0.5, spiegel: 0.7 },
lack: { name: 'Lack matt', rau: 0.42, spiegel: 0.6 },
hochglanz: { name: 'Keramik', rau: 0.09, spiegel: 1 },
keramik: { name: 'Steinzeug matt', rau: 0.55, spiegel: 0.6 },
papier: { name: 'Papier', rau: 0.9, spiegel: 0.2 },
};
export const TOENE = {
creme: ['Creme', '#e4d9c6'], salbei: ['Salbei', '#9ba38d'], grau: ['Grau', '#a09d97'], weiss: ['Weiß', '#f1efea'], sand: ['Sand', '#cbb99d'], terracotta: ['Terracotta', '#b5846b'],
anthrazit: ['Anthrazit', '#403f3e'], schwarz: ['Schwarz', '#232325'], braun: ['Cognac', '#8d5a3a'], blau: ['Taubenblau', '#7f8a92'], tanne: ['Tannengrün', '#4b5647'],
};
export const GRAU = 0.75;           // mittlere Helligkeit der „grauen“ Bilder, die erst hier ihren Ton bekommen
export function werkstoff(key) {
if (FEST[key]) return FEST[key];
const [a, t] = String(key).split('-'); if (!ARTEN[a] || !TOENE[t]) return null;
return { spiegel: 0.25, ...ARTEN[a], ton: TOENE[t][1], gefaerbt: Boolean(ARTEN[a].bild), name: `${ARTEN[a].name} ${TOENE[t][0].toLowerCase()}`, kurz: TOENE[t][0] };
}
export const werkName = (key) => { const w = werkstoff(key); return w ? w.kurz || w.name : key; };
