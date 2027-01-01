export default {
name: 'Kamin',
bauteil: 'kamin',
katalog: { kategorie: 'Bau & Höhen', ueberstand: 8 },
masse: { b: 60, h: 470, t: 30 },
grenzen: { b: [25, 200], t: [20, 100], h: [200, 1500] },
werk: { putz: 'lack-weiss', kopf: 'lack-weiss', blech: 'lack-anthrazit', abdeckung: 'lack-grau', muendung: 'edelstahl', einfassung: 'lack-grau', rauchrohr: 'schwarzmetall', fuge: 'dunkel' },
optionen: {
zuege: { name: 'Züge', min: 1, max: 2, std: 2 },
durchmesser: { name: 'Zug Ø (cm)', min: 10, max: 30, std: 18 },
kopf: { name: 'Über Dach', wahl: ['verputzt', 'blech'] },
ueber: { name: 'Höhe über First (cm)', min: 10, max: 300, std: 45 },
anschluss: { name: 'Rauchrohr-Anschluss', wahl: ['aus', 'vorn', 'hinten', 'links', 'rechts'] },
anschluss_zug: { name: 'Anschluss an Zug', min: 1, max: 2, std: 1 },
anschluss_hoehe: { name: 'Anschluss Höhe (cm)', min: 20, max: 280, std: 200 },
},
var: {
innen: 'H - 130', d00: 'H - 115', d10: 'H - 115', d11: 'H - 115', d01: 'H - 115', zh: 0, zr: 0, zv: 0, zl: 0,
dm: 'max(4, min(durchmesser, B / zuege - 8, T - 8))',
ax: 'B * (2 * min(anschluss_zug, zuege) - 1) / (2 * zuege)',   // Mitte des angeschlossenen Zugs
ar: 'min(15, dm) / 2',
kopf_an: 'H > innen + 20',   // ohne Dach gezeichnet (bis zur Decke) fehlt alles über Dach
},
teile: [
{ name: 'Schacht', rolle: 'putz', x: ['zl', 'b - zr'], z: ['zh', 't - zv'], y: [0, 'innen'], fase: 0 },
{ name: 'Kopf', rolle: 'kopf', wenn: "kopf_an && kopf == 'verputzt'", y: ['innen', 'h - 14'], fase: 0.4 },
{ name: 'Verblechung', rolle: 'blech', wenn: "kopf_an && kopf == 'blech'", y: ['innen', 'h - 14'], fase: 0.2 },
{ art: 'reihe', achse: 'x', anzahl: 'max(2, round(B / 25))', wenn: "kopf_an && kopf == 'blech'", y: ['innen', 'h - 14'], z: [-0.6, 't + 0.6'], teile: [
{ name: 'Stehfalz', rolle: 'blech', x: ['b / 2 - 0.4', 'b / 2 + 0.4'], z: [0, 0.9], fase: 0.2, spiegeln: 'z' },
] },
{ name: 'Einfassung', art: 'rohr', rolle: 'einfassung', wenn: 'kopf_an', kantig: true, zu: true, r: 2.2, weg: [[-1, 'd00 + 1', -1], ['b + 1', 'd10 + 1', -1], ['b + 1', 'd11 + 1', 't + 1'], [-1, 'd01 + 1', 't + 1']] },
{ name: 'Abdeckplatte', rolle: 'abdeckung', wenn: 'kopf_an', x: [-5, 'b + 5'], z: [-5, 't + 5'], y: ['h - 14', 'h - 8'], fase: 0.8 },
{ art: 'reihe', achse: 'x', anzahl: 'zuege', wenn: 'kopf_an', y: ['h - 8', 'h'], teile: [
{ name: 'Mündung', art: 'dreh', rolle: 'muendung', x: ['b / 2 - dm / 2 - 1', 'b / 2 + dm / 2 + 1'], z: ['t / 2 - dm / 2 - 1', 't / 2 + dm / 2 + 1'], profil: [['dm / 2 + 1', 0], ['dm / 2 + 1', 'h - 1'], ['dm / 2 + 1.6', 'h - 1'], ['dm / 2 + 1.6', 'h'], ['dm / 2 - 0.6', 'h'], ['dm / 2 - 0.6', 0.5]] },
{ name: 'Zug', art: 'zylinder', rolle: 'fuge', x: ['b / 2 - dm / 2 + 0.6', 'b / 2 + dm / 2 - 0.6'], z: ['t / 2 - dm / 2 + 0.6', 't / 2 + dm / 2 - 0.6'], y: [0, 0.6], fase: 0 },
] },
{ name: 'Schnittfläche', rolle: 'schnitt', werk: '#dcd9d3', wenn: '!kopf_an', y: ['h', 'h + 0.2'], fase: 0 },
{ art: 'reihe', achse: 'x', anzahl: 'zuege', wenn: '!kopf_an', y: ['h + 0.2', 'h + 0.5'], teile: [
{ name: 'Zug', art: 'zylinder', rolle: 'fuge', x: ['b / 2 - dm / 2', 'b / 2 + dm / 2'], z: ['t / 2 - dm / 2', 't / 2 + dm / 2'], fase: 0 },
] },
{ art: 'gruppe', wenn: "anschluss == 'vorn'", x: ['ax - ar - 2', 'ax + ar + 2'], y: ['anschluss_hoehe - ar - 2', 'anschluss_hoehe + ar + 2'], z: ['t - zv', 't + 8'], teile: [
{ art: 'zylinder', rolle: 'rauchrohr', name: 'Rosette', achse: 'z', z: [0, 1.2] },
{ art: 'zylinder', rolle: 'rauchrohr', name: 'Stutzen', achse: 'z', x: [2, 'b - 2'], y: [2, 'h - 2'] },
] },
{ art: 'gruppe', wenn: "anschluss == 'hinten'", x: ['ax - ar - 2', 'ax + ar + 2'], y: ['anschluss_hoehe - ar - 2', 'anschluss_hoehe + ar + 2'], z: [-8, 'zh'], teile: [
{ art: 'zylinder', rolle: 'rauchrohr', name: 'Rosette', achse: 'z', z: ['t - 1.2', 't'] },
{ art: 'zylinder', rolle: 'rauchrohr', name: 'Stutzen', achse: 'z', x: [2, 'b - 2'], y: [2, 'h - 2'] },
] },
{ art: 'gruppe', wenn: "anschluss == 'links'", x: [-8, 'zl'], y: ['anschluss_hoehe - ar - 2', 'anschluss_hoehe + ar + 2'], z: ['t / 2 - ar - 2', 't / 2 + ar + 2'], teile: [
{ art: 'zylinder', rolle: 'rauchrohr', name: 'Rosette', achse: 'x', x: ['b - 1.2', 'b'] },
{ art: 'zylinder', rolle: 'rauchrohr', name: 'Stutzen', achse: 'x', y: [2, 'h - 2'], z: [2, 't - 2'] },
] },
{ art: 'gruppe', wenn: "anschluss == 'rechts'", x: ['b - zr', 'b + 8'], y: ['anschluss_hoehe - ar - 2', 'anschluss_hoehe + ar + 2'], z: ['t / 2 - ar - 2', 't / 2 + ar + 2'], teile: [
{ art: 'zylinder', rolle: 'rauchrohr', name: 'Rosette', achse: 'x', x: [0, 1.2] },
{ art: 'zylinder', rolle: 'rauchrohr', name: 'Stutzen', achse: 'x', y: [2, 'h - 2'], z: [2, 't - 2'] },
] },
],
};
