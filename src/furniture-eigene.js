const E = (file, cat, name, w, h, d, color, extra = {}) => [`eigen_${file}`, { cat, name, w, d, h, y0: 0, color, model: `eigen-${file}`, ...extra }];
const offen = (file) => ({ openModel: `eigen-${file}_offen` });
const doppel = (w, x0, x1, side, winkel) => [{ at: x0 / w, len: (x1 - x0) / 2 / w, side, winkel }, { at: x1 / w, len: (x0 - x1) / 2 / w, side, winkel }];
const TRENNER = 402.7;
const GANG = [11.7 - TRENNER / 2, 102.5 - TRENNER / 2];   // Gangtür von, bis
const trennTueren = (side) => {
const [band, ende] = side > 0 ? [GANG[1], GANG[0]] : GANG;
return [{ at: band / TRENNER, len: (ende - band) / TRENNER, side, winkel: 90 }, ...doppel(TRENNER, -8.95, 124.05, side, 180)];
};
const ROWS = [
E('tisch_baumkante', 'Wohnen', 'Esstisch Eiche mit Baumkante', 240, 75, 98.7, '#bd986f'),
E('ecksofa', 'Wohnen', 'Ecksofa Bouclé 320 × 240', 321.8, 89.2, 241.6, '#d6c9b4', { lform: { leg: 0.306, back: 0.408 } }),
E('medienwand', 'Wohnen', 'Medienwand Eiche mit Schiebeelementen', 400, 248, 45, '#c49e76', offen('medienwand')),
E('trennwand_403', 'Bau & Höhen', 'Glastrennwand Nussbaum 403 über Stufe', TRENNER, 281, 7.8, '#7a5238', { ...offen('trennwand_403'), leaves: trennTueren(1), hinten: { model: 'eigen-trennwand_403_hinten', openModel: 'eigen-trennwand_403_offen_hinten', leaves: trennTueren(-1) }, onWall: true }),
E('schrankwand_188', 'Schlafen', 'Schrankwand 188 Eiche hell (bis Decke)', 187.6, 249.5, 60, '#e0cfb4', offen('schrankwand_188')),
E('schrankwand_201', 'Schlafen', 'Schrankwand 201 Eiche hell (bis Decke)', 201.2, 249.5, 60, '#e0cfb4', offen('schrankwand_201')),
E('passblende_16', 'Schlafen', 'Passblende Eiche hell 16', 16, 249.5, 2, '#e0cfb4'),
E('doppelbett_180', 'Schlafen', 'Doppelbett 180 × 200 Eiche hell', 192.2, 108, 219, '#e4d8c2'),
E('nachtkaestchen', 'Schlafen', 'Nachtkästchen Eiche hell mit Lampe', 50, 86, 41, '#e0cfb4'),
E('stuhl_schale', 'Wohnen', 'Schalenstuhl Stoff creme, Eiche', 57, 80.2, 57, '#e0d6c4'),
];
export const EIGENE_PRESETS = Object.fromEntries(ROWS);
export const EIGENE_MODELS = Object.fromEntries(ROWS.flatMap(([, v]) => [v.model, v.openModel, v.hinten?.model, v.hinten?.openModel]).filter(Boolean).map((id) => [id, `assets/models/eigene/${id.slice(6)}.glb`]));
const HOLZTOENE = {
'eigen-trennwand_403': { von: 'nussbaum', toene: {
nussbaum: { farbe: '#7a5238' },
nussbaum_hell: { farbe: '#a6805f' },   // zwischen Nussbaum und der Medienwand
eiche_natur: { farbe: '#c49e76' },     // Ton der Medienwand
} },
};
export const holztoene = (it) => HOLZTOENE[it?.model] || null;
export function nachziehen(it) {
if (it?.model !== 'eigen-trennwand_403' || it.hinten) return;
const v = EIGENE_PRESETS.eigen_trennwand_403;
if (it.d === 10.4) it.d = v.d;
Object.assign(it, JSON.parse(JSON.stringify({ leaves: v.leaves, hinten: v.hinten })));
}
