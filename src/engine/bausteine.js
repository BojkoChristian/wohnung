export const GRIFFE = ['stange', 'buegel', 'knopf', 'leiste', 'nut', 'keiner'];
const NUT = 1;   // Griffnut: so viel Spalt zum Hineingreifen

function wort(ctx, wert, liste, was) {
const v = liste.includes(wert) ? wert : ctx.rechn(wert);
return liste.includes(v) ? v : ctx.fehler(`${was}: ${liste.join(', ')} (nicht „${v}“)`);
}
const griffVon = (def, ctx) => wort(ctx, def.griff ?? ctx.vars.griff ?? 'stange', GRIFFE, 'griff');

function griff(form, cx, cy, richtung, laenge, extra = {}) {
if (form === 'keiner' || form === 'nut') return [];
const basis = { rolle: 'griff', name: 'Griff', ...extra };
if (form === 'knopf') return [
{ ...basis, art: 'zylinder', achse: 'z', x: [cx - 0.6, cx + 0.6], y: [cy - 0.6, cy + 0.6], z: ['t', 't + 1.6'], fase: 0 },
{ ...basis, art: 'zylinder', achse: 'z', x: [cx - 1.6, cx + 1.6], y: [cy - 1.6, cy + 1.6], z: ['t + 1.4', 't + 2.8'], fase: 0.6 },
];
const L = laenge; const senkrecht = richtung === 'y';
const P = (d, tief) => (senkrecht ? [cx, cy + d, tief] : [cx + d, cy, tief]);
if (form === 'leiste') return [{ ...basis, art: 'quader', fase: 0.3, ...(senkrecht ? { x: [cx - 0.6, cx + 0.6], y: [cy - L / 2, cy + L / 2] } : { x: [cx - L / 2, cx + L / 2], y: [cy - 0.6, cy + 0.6] }), z: ['t', 't + 1.8'] }];
if (form === 'buegel') return [{ ...basis, art: 'rohr', z: ['t', 't + 3'], weg: [P(-L / 2, 0), P(-L / 2, 3), P(L / 2, 3), P(L / 2, 0)], r: 0.5, ecken: 1.4 }];
return [
{ ...basis, art: 'rohr', z: ['t', 't + 4'], weg: [P(-L / 2, 3), P(L / 2, 3)], r: 0.6 },
...[-1, 1].map((s) => ({ ...basis, art: 'rohr', z: ['t', 't + 4'], weg: [P(s * (L / 2 - 2.2), 0), P(s * (L / 2 - 2.2), 3)], r: 0.45 })),
];
}

const nutGrund = (x, y) => ({ art: 'quader', rolle: 'fuge', werk: 'dunkel', name: 'Griffnut', x, y, z: [-0.1, 0], fase: 0 });

function griffHoehe(y0, h, L) {
const rand = Math.min(L / 2 + 5, h / 2);
return Math.min(h - rand, Math.max(rand, 105 - y0));
}

const tuer = {
felder: ['band', 'griff', 'winkel', 'fuge', 'laenge', 'griffhoehe', 'glas'],
bau(def, ctx) {
const { b, h, y } = ctx.kasten; const g = ctx.num(def.fuge, 0.3) / 2; const i = ctx.vars.i ?? 0; const n = ctx.vars.n ?? 1;
const wahl = def.band ?? 'paar';
const band = wahl === 'paar' ? (n > 1 && (i % 2 === 1 || i === n - 1) ? 'rechts' : 'links') : wort(ctx, wahl, ['links', 'rechts'], 'band');
const links = band === 'links'; const form = griffVon(def, ctx); const nut = form === 'nut' ? NUT : 0;
const L = ctx.num(def.laenge, Math.min(16, h * 0.6)); const rolle = def.rolle || 'front';
const x0 = g + (links ? 0 : nut); const x1 = b - g - (links ? nut : 0);
const gx = links ? x1 - 4 : x0 + 4; const gy = def.griffhoehe !== undefined ? ctx.num(def.griffhoehe) : griffHoehe(y, h, form === 'knopf' ? 4 : L);
const blatt = def.glas
? [{ art: 'rahmen', rolle, werk: def.werk, name: 'Türrahmen', x: [x0, x1], y: [g, h - g], breite: ctx.num(def.glas === true ? 6 : def.glas, 6) },
{ art: 'quader', rolle: 'glas', name: 'Türglas', x: [x0 + 4, x1 - 4], y: [g + 4, h - g - 4], z: ['t/2 - 0.2', 't/2 + 0.2'], fase: 0 }]
: [{ art: 'quader', rolle, werk: def.werk, name: 'Tür', x: [x0, x1], y: [g, h - g], fase: 0.15, maser: 'y' }];
const winkel = ctx.num(def.winkel, 95);
return [
{ art: 'gruppe', teile: [...blatt, ...griff(form, gx, gy, 'y', L)], bewegung: { typ: 'dreh', achse: 'y', um: [links ? x0 : x1, 0, 't'], winkel: links ? -winkel : winkel } },
...(nut ? [nutGrund(links ? [x1, b - g] : [g, x0], [g, h - g])] : []),
];
},
};

const lade = {
felder: ['griff', 'weg', 'tiefe', 'fuge', 'laenge', 'griffhoehe'],
bau(def, ctx) {
const { b, h, z } = ctx.kasten; const g = ctx.num(def.fuge, 0.3) / 2; const form = griffVon(def, ctx); const nut = form === 'nut' ? NUT : 0;
const L = ctx.num(def.laenge, Math.min(16, b * 0.5)); const rolle = def.rolle || 'front';
const tiefe = ctx.num(def.tiefe, Math.max(5, z - 3)); const hoch = Math.max(4, (h - nut) * 0.65);
const gy = def.griffhoehe !== undefined ? ctx.num(def.griffhoehe) : h < 26 ? h / 2 : h - 7;
const innen = { rolle: 'innen', fase: 0.1 }; const weg = ctx.num(def.weg, Math.min(40, tiefe * 0.8));
if (!(tiefe > 2)) ctx.fehler(`tiefe ist ${Math.round(tiefe * 10) / 10} cm. t ist hier die Dicke der Front, für die Möbeltiefe T nehmen (z. B. „T - 8“)`);
return [
{
art: 'gruppe', ...(weg > 0 ? { bewegung: { typ: 'schub', weg: [0, 0, weg] } } : {}), teile: [
{ art: 'quader', rolle, werk: def.werk, name: 'Schubladenfront', x: [g, b - g], y: [g, h - g - nut], fase: 0.15, maser: 'x' },
...griff(form, b / 2, gy, 'x', L),
{ ...innen, art: 'quader', name: 'Lade Seite', x: [2.2, 3.4], y: [g + 1.5, g + 1.5 + hoch], z: [-tiefe, 0], spiegeln: 'x' },
{ ...innen, art: 'quader', name: 'Lade Boden', x: [3.4, b - 3.4], y: [g + 2, g + 2.8], z: [-tiefe, 0] },
{ ...innen, art: 'quader', name: 'Lade Rück', x: [3.4, b - 3.4], y: [g + 1.5, g + 1.5 + hoch], z: [-tiefe, -tiefe + 1.2] },
],
},
...(nut ? [nutGrund([g, b - g], [h - g - nut, h - g])] : []),
];
},
};

const klappe = {
felder: ['band', 'griff', 'winkel', 'fuge', 'laenge'],
bau(def, ctx) {
const { b, h } = ctx.kasten; const g = ctx.num(def.fuge, 0.3) / 2; const form = griffVon(def, ctx); const nut = form === 'nut' ? NUT : 0;
const band = wort(ctx, def.band ?? 'unten', ['unten', 'oben'], 'band'); const unten = band === 'unten';
const y0 = g + (unten ? 0 : nut); const y1 = h - g - (unten ? nut : 0); const L = ctx.num(def.laenge, Math.min(16, b * 0.5));
return [
{
art: 'gruppe', bewegung: { typ: 'dreh', achse: 'x', um: [0, unten ? y0 : y1, 't'], winkel: (unten ? 1 : -1) * ctx.num(def.winkel, 90) }, teile: [
{ art: 'quader', rolle: def.rolle || 'front', werk: def.werk, name: 'Klappe', x: [g, b - g], y: [y0, y1], fase: 0.15, maser: 'x' },
...griff(form, b / 2, unten ? y1 - 4 : y0 + 4, 'x', L),
],
},
...(nut ? [nutGrund([g, b - g], unten ? [y1, h - g] : [g, y0])] : []),
];
},
};

const griffBaustein = {
felder: ['form', 'richtung', 'laenge', 'bei'],
bau(def, ctx) {
const { b, h } = ctx.kasten; const form = wort(ctx, def.form ?? ctx.vars.griff ?? 'stange', GRIFFE, 'form');
const bei = def.bei || [b / 2, h / 2];
return griff(form, ctx.num(bei[0]), ctx.num(bei[1]), def.richtung || 'x', ctx.num(def.laenge, 16), def.werk ? { werk: def.werk } : {})
.map((t) => ({ ...t, z: t.z.map((v) => (typeof v === 'string' ? v.replace('t', '0') : v)) }));   // eigener Kasten: Montagefläche ist z = 0
},
};

const korpus = {
felder: ['staerke', 'rueckwand', 'sockel', 'sockel_tiefe', 'front', 'frontstaerke', 'innen'],
bau(def, ctx) {
const { b, h, t } = ctx.kasten; const S = ctx.num(def.staerke, 1.8); const F = def.front ? ctx.num(def.frontstaerke, 1.8) : 0; const Kt = t - F;
const so = ctx.num(def.sockel, 0); const rolle = def.rolle || 'korpus'; const brett = { art: 'quader', rolle, werk: def.werk, fase: 0.15 };
return [
{ ...brett, name: 'Seite', x: [0, S], z: [0, Kt], maser: 'y', spiegeln: 'x' },
{ ...brett, name: 'Deckel', x: [S, b - S], y: [h - S, h], z: [0, Kt], maser: 'x' },
{ ...brett, name: 'Boden', x: [S, b - S], y: [so, so + S], z: [0, Kt], maser: 'x' },
...(def.rueckwand === false ? [] : [{ art: 'quader', rolle: 'innen', name: 'Rückwand', x: [S, b - S], y: [so + S, h - S], z: [0, 0.8], fase: 0 }]),
...(so > 0 ? [{ art: 'quader', rolle: 'sockel', name: 'Sockel', x: [S, b - S], y: [0, so], z: [Kt - ctx.num(def.sockel_tiefe, 3) - 1.8, Kt - ctx.num(def.sockel_tiefe, 3)], fase: 0.1 }] : []),
...(def.innen ? [{ art: 'gruppe', x: [S, b - S], y: [so + S, h - S], z: [def.rueckwand === false ? 0 : 0.8, Kt], teile: def.innen }] : []),
...(def.front ? [{ art: 'gruppe', y: [so, h], z: [Kt, t], teile: def.front }] : []),
];
},
};

const beine = {
felder: ['form', 'dicke', 'einzug', 'spreizung', 'max_abstand'],
bau(def, ctx) {
const { b, h, t } = ctx.kasten; const form = wort(ctx, def.form ?? ctx.vars.beine ?? 'konisch', ['konisch', 'rund', 'eckig', 'kufe'], 'form');
const d = ctx.num(def.dicke, form === 'kufe' ? 2.5 : 4.5); const c = ctx.num(def.einzug, 3) + d / 2; const s = ctx.num(def.spreizung, 0); const max = ctx.num(def.max_abstand, 140);
const n = Math.max(1, Math.ceil((b - 2 * c) / max)); const xs = Array.from({ length: n + 1 }, (_, i) => c + ((b - 2 * c) * i) / n); const zs = [c, t - c];
const rolle = def.rolle || (form === 'kufe' ? 'gestell' : 'bein'); const basis = { rolle, werk: def.werk, name: form === 'kufe' ? 'Kufe' : 'Bein' };
if (form === 'kufe') return xs.map((x) => ({ ...basis, art: 'rohr', weg: [[x, h, zs[0]], [x, d / 2, zs[0]], [x, d / 2, zs[1]], [x, h, zs[1]]], r: d / 2, ecken: Math.min(5, h * 0.4) }));
return xs.flatMap((x, i) => zs.map((z, j) => {
const aussen = [i === 0 ? -1 : i === n ? 1 : 0, j === 0 ? -1 : 1];
if (form === 'eckig' && !s) return { ...basis, art: 'quader', x: [x - d / 2, x + d / 2], z: [z - d / 2, z + d / 2], fase: 0.3, maser: 'y' };
const fuss = [x + aussen[0] * s, 0, z + aussen[1] * s];
return { ...basis, art: 'rohr', weg: [[x, h, z], fuss], r: form === 'konisch' ? [d / 2, d * 0.29] : d / 2, kantig: form === 'eckig' };
}));
},
};

const rahmen = {
felder: ['breite'],
bau(def, ctx) {
const { b, h } = ctx.kasten; const w = Math.min(ctx.num(def.breite, 4), b / 2, h / 2); const basis = { art: 'platte', ebene: 'xy', rolle: def.rolle || 'rahmen', werk: def.werk, name: 'Rahmen', fase: Math.min(0.3, w / 6) };
return [
{ ...basis, umriss: [[0, h], [w, h - w], [b - w, h - w], [b, h]], maser: 'x' }, { ...basis, umriss: [[0, 0], [b, 0], [b - w, w], [w, w]], maser: 'x' },
{ ...basis, umriss: [[0, 0], [w, w], [w, h - w], [0, h]], maser: 'y' }, { ...basis, umriss: [[b, 0], [b, h], [b - w, h - w], [b - w, w]], maser: 'y' },
];
},
};

const schirm = {
felder: ['oben', 'wand', 'licht'],
bau(def, ctx) {
const { b, h, t } = ctx.kasten; const R = Math.min(b, t) / 2; const oben = R * ctx.num(def.oben, 0.75); const w = ctx.num(def.wand, 0.4);
const teile = [{ art: 'dreh', rolle: def.rolle || 'schirm', werk: def.werk, name: 'Schirm', profil: [[R, 0], [oben, h], [oben - w, h], [R - w, 0], [R, 0]] }];
if (def.licht !== false) { const r = Math.min(R * 0.3, h * 0.25); teile.push({ art: 'kugel', rolle: 'licht', name: 'Lampe', x: [b / 2 - r, b / 2 + r], y: [h * 0.45 - r, h * 0.45 + r], z: [t / 2 - r, t / 2 + r] }); }
return teile;
},
};

export const BAUSTEINE = { korpus, tuer, lade, klappe, griff: griffBaustein, beine, rahmen, schirm };
