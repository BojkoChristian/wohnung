const fransen = {
art: 'reihe', achse: 'z', max: 40, teile: [{
art: 'reihe', achse: 'z', max: 1.25, teile: [{
art: 'platte', rolle: 'fransen', name: 'Franse', y: [0, 'h * 0.6'], fase: 0,
umriss: [['b', 0.05], ['b', 't - 0.05'], ['b * 0.55', 't * 0.82 + ((i * 3) % 5 - 2) * 0.12'],
['((i * 7) % 5) * 0.22', 't * 0.68 + ((i * 3) % 5 - 2) * 0.2'], ['((i * 7) % 5) * 0.22 + 0.1', 't * 0.3 + ((i * 5) % 4 - 1.5) * 0.2'], ['b * 0.55', 't * 0.18 + ((i * 5) % 4 - 1.5) * 0.12']],
}],
}],
};

export default {
name: 'Teppich Kelim',
katalog: { kategorie: 'Deko & Pflanzen', y0: 0 },
masse: { b: 240, h: 0.6, t: 160 },
grenzen: { b: [60, 450], h: [0.4, 2], t: [40, 300] },
werk: { teppich: 'kelim', fransen: 'leinen-sand' },
var: { f: 'min(5, B / 30)' },   // Länge der Fransen
teile: [
{ art: 'quader', rolle: 'teppich', name: 'Gewebe', x: ['f', 'b - f'], fase: 0.15 },
{ art: 'gruppe', x: [0, 'f'], spiegeln: 'x', teile: [fransen] },
],
};
