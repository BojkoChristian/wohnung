export default {
name: 'Kommode Eiche (Schubladen)',
katalog: { kategorie: 'Schlafen' },
masse: { b: 100, h: 82, t: 45 },
grenzen: { b: [40, 240], h: [40, 140], t: [30, 60] },
werk: { korpus: 'eiche', front: 'eiche', platte: 'eiche', griff: 'messing', bein: 'eiche' },
optionen: {
griff: { name: 'Griff', wahl: ['knopf', 'stange', 'buegel', 'leiste', 'nut'] },
laden: { name: 'Schubladen übereinander', min: 2, max: 6, std: 3 },
beine: { name: 'Beine', wahl: ['konisch', 'eckig', 'kufe'] },
},
var: { bein: 'min(16, H / 4)' },
teile: [
{ art: 'beine', y: [0, 'bein'], einzug: 2, spreizung: 1.5, dicke: 4.5 },
{ art: 'quader', rolle: 'platte', y: ['h - 2.4', 'h'], fase: 0.5, maser: 'x' },
{ art: 'korpus', x: [0.4, 'b - 0.4'], y: ['bein', 'h - 2.4'], z: [0, 't - 0.4'], front: [
{ art: 'reihe', achse: 'x', max: 110, teile: [
{ art: 'reihe', achse: 'y', anzahl: 'laden', teile: [{ art: 'lade' }] },
] },
] },
],
};
