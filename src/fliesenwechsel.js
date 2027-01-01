
function phasen(offsets, n) {
const R = offsets.length; const phase = [0];
for (let r = 1; r <= n; r++) {
const d = offsets[r % R] - offsets[(r - 1) % R];
phase.push((phase[r - 1] + 1 + (Math.abs(d) === 0.5 ? 0 : Math.round(d))) & 1);   // beim halben Versatz überdecken beide gleich viel
}
return phase;
}

export function fliesenwechsel(def, offsets) {
const R = offsets.length;
if (!def.drehWechsel) return { reihen: R, spalten: 1, lage: () => [1, 1] };
const vier = !!def.spiegelWechsel;
let reihen = R; let phase = phasen(offsets, reihen);
while (phase[reihen] !== 0 || (vier && reihen % 2)) { reihen += R; phase = phasen(offsets, reihen); }   // bis sich die Zelle nahtlos schließt
const mod = (a, m) => ((a % m) + m) % m;
return {
reihen, spalten: 2,
lage: (r, i) => {
const s = mod(phase[mod(r, reihen)] + i, 2) ? -1 : 1;
return vier ? [mod(r, 2) ? -1 : 1, s] : [s, s];
},
};
}
