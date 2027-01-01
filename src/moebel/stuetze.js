const FORM = { art: 'platte', ebene: 'xz', maser: 'y', fase: 0, fuss: true };
const teil = (material, name, rolle, rund) => [
{ ...FORM, name, rolle, rund, wenn: `material == '${material}' && form == 'eckig'` },
{ ...FORM, name, rolle, umriss: 'ellipse', wenn: `material == '${material}' && form == 'rund'` },
];
export default {
name: 'Stütze',
bauteil: 'saeule',
katalog: { kategorie: 'Bau & Höhen', felder: { bisOben: true, fix: false } },   // fix: false, sonst wäre sie wie jedes Bauteil fixiert
masse: { b: 14, h: 250, t: 14 },
grenzen: { b: [4, 80], t: [4, 80], h: [10, 800] },
werk: { holz: 'fichte', putz: 'wand', stahl: 'schwarzmetall', beton: 'beton' },
optionen: {
form: { name: 'Form', wahl: ['eckig', 'rund'] },
material: { name: 'Material', wahl: ['holz', 'putz', 'stahl', 'beton'] },
},
teile: [...teil('holz', 'Stütze', 'holz', 0.6), ...teil('putz', 'Stütze', 'putz', 0.3), ...teil('stahl', 'Stütze', 'stahl', 0.5), ...teil('beton', 'Stütze', 'beton', 0.8)],
};
