export const SALBEI_CAT = 'Küche Salbeigrün';
const S = (file, name, w, h, d, y0 = 0, color = '#95a18d', extra = {}) => [`salbei_${file}`, { cat: SALBEI_CAT, name, w, d, h, y0, color, model: `salbei-${file}`, ...extra }];
const ROWS = [
S('unter60', 'Unterschrank 60', 60, 90, 60),
S('unter80', 'Unterschrank 80 (2 Türen)', 80, 90, 60),
S('schub80', 'Unterschrank 80 (Schubladen)', 80, 90, 60),
S('spuele80', 'Spülenschrank 80', 80, 90.2, 60),
S('kochfeld80', 'Unterschrank 80 mit Kochfeld', 80, 90.2, 60),
S('ecke90', 'Eckschrank 90 × 90', 90, 90, 90),
S('insel', 'Kochinsel 200 × 90 mit Kochfeld', 200, 90.2, 90),
S('insel_glatt', 'Kücheninsel 200 × 90', 200, 90, 90),
S('insel_spuele', 'Kochinsel 200 × 90 mit Kochfeld und Spüle', 200, 90.2, 90),
S('geschirr60', 'Geschirrspüler 60 (vollintegriert)', 60, 90, 60),
S('haenge60', 'Hängeschrank 60 mit Licht', 60, 75, 37, 140),
S('haenge80', 'Hängeschrank 80 mit Licht', 80, 75, 37, 140),
S('haenge90', 'Hängeschrank 90 mit Licht', 90, 75, 37, 140),
S('hoch60', 'Hochschrank 60 (auch Kühlschrank)', 60, 215, 60),
S('kuehl60', 'Kühlschrank 60 (Einbau)', 60, 215, 60),
S('ofen60', 'Hochschrank 60 mit zwei Backöfen', 60, 215, 60),
S('einbau86', 'Einbauwand 86 (bis Decke)', 86, 249.5, 60),
S('geheimtuer86', 'Einbauwand 86 mit versteckter Tür', 86, 249.5, 60, 0, '#95a18d', { openModel: 'salbei-geheimtuer86_offen', leaves: [{ at: 0.48, len: -0.96, side: 1 }] }),
S('blende12', 'Einbauwand Passblende 12', 12, 249.5, 4),
S('rueckwand', 'Rückwand Stäbchenfliesen 120', 120, 50, 1.5, 90, '#dccfba'),
S('armatur', 'Armatur Edelstahl', 5, 34, 22, 90, '#b9bcbc'),
];
export const SALBEI_PRESETS = Object.fromEntries(ROWS);
export const SALBEI_MODELS = Object.fromEntries(ROWS.flatMap(([, v]) => [v.model, v.openModel]).filter(Boolean).map((id) => [id, `assets/models/salbei/${id.slice(7)}.glb`]));
