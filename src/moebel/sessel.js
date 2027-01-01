export default {
name: 'Sessel Bouclé mit Holzgestell',
katalog: { kategorie: 'Wohnen' },
masse: { b: 74, h: 80, t: 80 },
grenzen: { b: [60, 110], h: [65, 100], t: [65, 100] },
werk: { stoff: 'boucle-creme', kissen: 'leinen-salbei', gestell: 'eiche_natur' },
optionen: { kissen: { name: 'Zierkissen', std: true } },
teile: [
{ art: 'gruppe', spiegeln: 'x', x: [0, 6], teile: [
{ art: 'rohr', rolle: 'gestell', name: 'Vorderbein', weg: [[3, 56.6, 't - 9'], [2.6, 0, 't - 3']], r: [2.4, 1.6] },
{ art: 'rohr', rolle: 'gestell', name: 'Hinterbein', weg: [[3, 56.6, 13], [2.6, 0, 3]], r: [2.4, 1.6] },
{ art: 'platte', rolle: 'gestell', name: 'Armlehne', ebene: 'xz', y: [56.2, 59], umriss: [[0.3, 7, 3], [5.9, 7, 3], [6, 't - 5', 3], [0, 't - 5', 3]], fase: 1.1, maser: 'z' },
{ art: 'quader', rolle: 'gestell', name: 'Seitenzarge', x: [1.6, 4.4], y: [24, 30], z: [6, 't - 7'], fase: 0.8, maser: 'z' },
] },
{ art: 'quader', rolle: 'gestell', name: 'Zarge vorn', x: [5, 'b - 5'], y: [23, 29.5], z: ['t - 11', 't - 8'], fase: 0.8, maser: 'x' },
{ art: 'quader', rolle: 'gestell', name: 'Zarge hinten', x: [5, 'b - 5'], y: [23, 29.5], z: [9, 12], fase: 0.8, maser: 'x' },
{ art: 'polster', name: 'Unterbau', x: [5.5, 'b - 5.5'], y: [26, 36], z: [10, 't - 7'], rund: 3, bauch: 0.5 },
{ art: 'polster', name: 'Sitzkissen', x: [5.8, 'b - 5.8'], y: [35, 47], z: [17, 't - 3'], rund: 5, bauch: 2, keder: true },
{ art: 'polster', name: 'Rückenlehne', x: [6, 'b - 6'], y: [38, 'h - 2'], z: [8, 22], rund: 6.5, bauch: 2.5, keder: true, dreh: [-11, 0, 0] },
{ art: 'polster', rolle: 'kissen', name: 'Zierkissen', wenn: 'kissen', x: ['b / 2 - 19', 'b / 2 + 19'], y: [46, 74], z: [21, 31], rund: 4.8, bauch: 3, dreh: [-16, 0, 0] },
],
};
