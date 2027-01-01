export const LICHT_CAT = 'Licht';
const OLD = ['deckenlampe', 'stehlampe', 'wandlampe'];

const L = (key, name, w, d, h, y0, color, lamp, ort, extra = {}) => ({ key, preset: { cat: LICHT_CAT, name, w, d, h, y0, color, light: true, leuchte: key, lamp }, art: { ort, ...extra } });
const unten = (strahl, lumen, extra = {}) => ({ art: 'spot', dir: 'unten', y: 0.1, strahl, lumen, kelvin: 2700, ...extra });
const rund = (lumen, extra = {}) => ({ art: 'rund', y: 0.5, lumen, kelvin: 2700, ...extra });
const ROWS = [
L('l_pendel_kugel', 'Pendelleuchte Kugel', 30, 30, 100, 150, '#f6f1e6', rund(800, { y: 0.15, cm: 15 }), 'decke', { schirm: 30, min: 40, rund: true }),
L('l_pendel_kuppel', 'Pendelleuchte Kuppel', 45, 45, 100, 150, '#95a18d', unten(110, 1000, { cm: 9 }), 'decke', { schirm: 27, min: 40, rund: true }),
L('l_pendel_opal', 'Pendelleuchte Opalglas, klein', 12, 12, 100, 150, '#f6f1e6', rund(300, { y: 0.06, cm: 6 }), 'decke', { schirm: 17, min: 30, rund: true }),
L('l_pendel_glas', 'Pendelleuchte große Glaskugel', 32, 32, 100, 215, '#b28f55', rund(400, { y: 0.16, cm: 16, schein: 0 }), 'decke', { schirm: 38, min: 45, rund: true, fest: true }),
L('l_pendel_esstisch', 'Esstisch-Pendelleuchte', 140, 7, 100, 150, '#c39b6b', { art: 'linie', dir: 'unten', y: 0, cm: 0, strahl: 130, lumen: 2200, kelvin: 2700 }, 'decke', { schirm: 5, min: 30, lang: true }),
L('l_pendel_gruppe', 'Pendelgruppe mit drei Leuchten', 45, 45, 110, 140, '#2b2b28', unten(120, 1500, { punkte: [[0, 4, -0.31], [0.27, 21, 0.155], [-0.27, 37, 0.155]] }), 'decke', { schirm: 50, min: 60, rund: true }),
L('deckenlampe', 'Deckenleuchte', 30, 30, 8, 242, '#fff2c4', { art: 'rund', y: 0.3, lumen: 800, kelvin: 2700 }, 'decke', { rund: true }),
L('l_decke_rund', 'Deckenleuchte flach, rund', 45, 45, 7, 243, '#2b2b28', unten(150, 1800, { y: 0 }), 'decke', { rund: true }),
L('l_decke_eckig', 'Deckenleuchte flach, eckig', 45, 45, 6, 244, '#f4f3ef', unten(150, 1800, { y: 0, kelvin: 3000 }), 'decke'),
L('l_einbauspot', 'Einbauspot', 9, 9, 1, 249, '#f4f3ef', unten(60, 450, { y: 0, cm: -1, schein: 0 }), 'decke', { rund: true }),
L('l_einbauspot_schwenk', 'Einbauspot, schwenkbar', 10, 10, 1, 249, '#f4f3ef', unten(36, 350, { y: 0, cm: -1.5, schein: 0 }), 'decke'),
L('l_aufbauspot', 'Aufbauspot', 8, 8, 11, 239, '#2b2b28', unten(50, 500, { y: 0.05 }), 'decke', { rund: true }),
L('l_schiene', 'Stromschiene mit drei Spots', 150, 10, 18, 232, '#2b2b28', unten(50, 1500, { n: 3, kelvin: 3000 }), 'decke', { lang: true }),
L('stehlampe', 'Stehlampe', 30, 30, 160, 0, '#fff2c4', rund(600, { y: 0.9 }), 'boden', { rund: true }),
L('l_steh_schirm', 'Stehleuchte Dreibein mit Stoffschirm', 48, 48, 155, 0, '#efe6d3', rund(900, { y: 0.88 }), 'boden', { rund: true }),
L('l_bogen', 'Bogenleuchte', 130, 34, 205, 0, '#2b2b28', unten(120, 900, { x: 0.36, y: 0.72 }), 'boden', { fuss: [-0.5, -0.25, -0.5, 0.5] }),
L('l_lese', 'Leseleuchte', 45, 24, 140, 0, '#2b2b28', unten(80, 450, { x: 0.34, y: 0.86 }), 'boden', { fuss: [-0.5, 0.05, -0.5, 0.5] }),
L('l_tisch', 'Tischleuchte', 30, 30, 48, 0, '#96a18f', rund(470, { y: 0.75 }), 'tisch', { rund: true }),
L('l_nacht', 'Nachttischleuchte', 16, 16, 24, 0, '#c39b6b', rund(200, { y: 0.66, kelvin: 2200 }), 'tisch', { rund: true }),
L('wandlampe', 'Wandleuchte', 15, 10, 15, 170, '#fff2c4', rund(300, { z: 0.1 }), 'wand'),
L('l_wand_auf_ab', 'Wandleuchte auf und ab', 9, 11, 18, 165, '#2b2b28', { art: 'spot', dir: 'beide', y: 0.5, z: 0.1, strahl: 70, lumen: 600, kelvin: 2700 }, 'wand'),
L('l_spiegel', 'Spiegelleuchte', 60, 11, 6, 190, '#2b2b28', { art: 'linie', dir: 'unten', y: 0.1, z: 0.3, strahl: 140, lumen: 900, kelvin: 3000 }, 'wand', { lang: true }),
L('l_leiste', 'LED-Leiste', 100, 2, 1.5, 200, '#d9d9d6', { art: 'linie', dir: 'unten', y: 0, strahl: 120, lumen: 900, kelvin: 3000 }, 'wand', { lang: true, unter: true }),
];
export const LEUCHTEN_PRESETS = Object.fromEntries(ROWS.map((r) => [r.key, r.preset]));
LEUCHTEN_PRESETS.l_einbauspot.kipp = true; LEUCHTEN_PRESETS.l_einbauspot_schwenk.neig = 30;
const ART = Object.fromEntries(ROWS.map((r) => [r.key, r.art]));
export const leuchteOf = (it) => ART[it?.leuchte] || null;
export const ORTE = { decke: 'An der Decke', boden: 'Zum Hinstellen', tisch: 'Zum Hinstellen', wand: 'An der Wand' };
export function formOf(it) {
if (ART[it.leuchte]) return it.leuchte;
return it.light && !it.model ? OLD.find((k) => LEUCHTEN_PRESETS[k].name === it.name) || null : null;
}
