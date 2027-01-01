const links = "ecke == 'links'";
const becken = ([d, seite, vorn, hinten]) => ({ y: `h - ${d}`, x: [`0.6 + ${seite}`, `b - 0.6 - ${seite}`], z: [`9 + ${hinten}`, `t - 0.6 - ${vorn}`], r: 't', weich: true });

export default {
name: 'Loop & Friends Vorwand-Wanne',
katalog: { kategorie: 'Bad' },
masse: { b: 170, h: 60, t: 75 },
grenzen: { b: [150, 190], h: [55, 65], t: [70, 85] },
werk: { korpus: 'hochglanz-weiss', ablauf: 'chrom', fuge: 'dunkel' },
optionen: { ecke: { name: 'Ecke', wahl: ['links', 'rechts'] } },
var: { e: 'H * 0.0875', R: '(T - 9.6) / 2 + 0.6' },
teile: [
{ art: 'schale', name: 'Wanne', ringe: [
{ y: 0, x: [`${links} ? 0 : e`, `${links} ? b - e : b`], z: [0, 't - e'], r: [0.4, 0.4, `${links} ? R - e : 0.4`, `${links} ? 0.4 : R - e`] },
{ y: 'h', r: [0.4, 0.4, `${links} ? R : 0.4`, `${links} ? 0.4 : R`], kante: 0.8 },
{ y: 'h', x: [0.6, 'b - 0.6'], z: [9, 't - 0.6'], r: 't', kante: 0.7 },
...[[1.6, 3.1, 2.2, 1.5], [4.5, 7, 4.4, 2.9], [9.5, 11.5, 6.8, 4.2], [16, 15.9, 9.1, 5.8], [23.8, 20.2, 11, 7.7], [31.2, 23.6, 12.4, 9.1],
[36, 26, 13.3, 9.9], [39.5, 29, 14.8, 10.8], [41.8, 33.2, 17.3, 13.4], [43.1, 39.5, 20.2, 16.4]].map(becken),
{ y: 'h - 44', x: ['b / 2 - 6.5', 'b / 2 + 6.5'], z: [28.5, 41.5], oval: true },
{ spitze: ['b / 2', 'h - 44', 35] },
] },
{ art: 'zylinder', rolle: 'ablauf', name: 'Ablaufring', x: ['b / 2 - 4', 'b / 2 + 4'], y: ['h - 44.1', 'h - 43.55'], z: [31, 39], fase: 0.2 },
{ art: 'zylinder', name: 'Ablaufdeckel', x: ['b / 2 - 3.6', 'b / 2 + 3.6'], y: ['h - 43.9', 'h - 43.2'], z: [31.4, 38.6], fase: 0.35 },
{ art: 'platte', rolle: 'fuge', name: 'Überlauf', ebene: 'xy', x: ['b / 2 - 7', 'b / 2 + 7'], y: ['h - 8', 'h - 6'], z: [12.3, 12.75], rund: 1, fase: 0.1, dreh: [-15, 0, 0] },
{ art: 'reihe', x: ['b / 2 - 2.5', 'b / 2 + 2.5'], y: ['h - 8', 'h - 6'], z: [12.35, 12.8], anzahl: 2, fuge: 4.4, teile: [{ art: 'quader', name: 'Steg', fase: 0, dreh: [-15, 0, 0] }] },
],
};
