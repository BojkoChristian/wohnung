export default {
name: 'Schrankwand Eiche hell (jede Breite)',
katalog: { kategorie: 'Schlafen' },
masse: { b: 187.6, h: 249.5, t: 60 },
grenzen: { b: [40, 600], h: [180, 300], t: [35, 70] },
werk: { korpus: 'eiche_lang', front: 'eiche_lang', innen: 'lack-creme', sockel: 'dunkel', stange: 'schwarzmetall', stoff: 'leinen-salbei', waesche: 'leinen-creme', mantel: 'webstoff-grau', licht: 'led' },
optionen: {
griff: { name: 'Griff', wahl: ['nut', 'stange', 'buegel', 'knopf', 'leiste'] },
inhalt: { name: 'Mit Kleidern und Wäsche', std: true },
},
teile: [
{ art: 'korpus', y: [0, 'h - 4'], z: [1.8, 't'], sockel: 6, sockel_tiefe: 4, front: [
{ art: 'reihe', achse: 'x', max: 50, teile: [{ art: 'tuer', winkel: 95 }] },
], innen: [
{ art: 'reihe', achse: 'x', fuge: 1.8, max: 100, teile: [
{ art: 'quader', rolle: 'korpus', name: 'Zwischenwand', wenn: 'i > 0', x: [-1.8, 0], fase: 0 },
{ art: 'gruppe', wenn: 'i % 2 == 0', teile: [
{ art: 'quader', rolle: 'innen', name: 'Hutboden', y: ['h - 38', 'h - 36'], z: [0, 't - 2'] },
{ art: 'rohr', rolle: 'stange', name: 'Kleiderstange', weg: [[0, 'h - 44', 't / 2'], ['b', 'h - 44', 't / 2']], r: 1.2 },
{ art: 'reihe', wenn: 'inhalt', x: [4, 'b - 4'], achse: 'x', fuge: 1.6, max: 5.6, teile: [
{ art: 'polster', wenn: 'i % 3 == 0', rolle: 'stoff', name: 'Kleid', y: ['h - 150 + (i % 4) * 9', 'h - 45'], z: ['t / 2 - 22', 't / 2 + 22'], rund: 1.5 },
{ art: 'polster', wenn: 'i % 3 == 1', rolle: 'waesche', name: 'Hemd', y: ['h - 128', 'h - 45'], z: ['t / 2 - 21', 't / 2 + 21'], rund: 1.5 },
{ art: 'polster', wenn: 'i % 3 == 2', rolle: 'mantel', name: 'Mantel', y: ['h - 165 + (i % 2) * 20', 'h - 45'], z: ['t / 2 - 23', 't / 2 + 23'], rund: 1.8 },
] },
] },
{ art: 'gruppe', wenn: 'i % 2 == 1 || n == 1 && b > 200', teile: [
{ art: 'reihe', achse: 'y', y: [66, 'h'], fuge: 2, max: 42, teile: [
{ art: 'quader', rolle: 'innen', name: 'Fach', y: [-2, 0], z: [0, 't - 2'] },
{ art: 'reihe', wenn: 'inhalt', achse: 'x', y: [0, 'i % 2 == 0 ? 16 : 11'], x: [3, 'b - 3'], fuge: 3, max: 32, teile: [
{ art: 'polster', rolle: 'waesche', name: 'Wäschestapel', z: [8, 40], rund: 2.5 },
] },
] },
{ art: 'reihe', achse: 'y', y: [0, 64], anzahl: 3, teile: [{ art: 'lade', z: ['t - 3', 't - 1.2'], griff: 'leiste', tiefe: 'T - 12', weg: 0 }] },
] },
] },
{ art: 'quader', rolle: 'licht', name: 'Lichtleiste', x: [3, 'b - 3'], y: ['h - 1', 'h'], z: ['t - 6', 't - 5'], fase: 0 },
] },
{ art: 'quader', rolle: 'korpus', name: 'Blende', y: ['h - 4', 'h'], z: [1.8, 't - 0.2'], fase: 0.1, maser: 'x' },
{ art: 'reihe', achse: 'x', y: [6, 'h - 4'], z: [0, 1.8], max: 50, fuge: 0.3, teile: [{ art: 'quader', rolle: 'front', name: 'Rücktafel', maser: 'y', fase: 0.15 }] },
],
};
