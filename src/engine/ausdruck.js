const FUNKTIONEN = { min: Math.min, max: Math.max, round: Math.round, floor: Math.floor, ceil: Math.ceil, abs: Math.abs };
const STUFEN = [['||'], ['&&'], ['==', '!='], ['<', '<=', '>', '>='], ['+', '-'], ['*', '/', '%']];
const OP = {
'||': (a, b) => a || b, '&&': (a, b) => a && b, '==': (a, b) => a === b, '!=': (a, b) => a !== b,
'<': (a, b) => a < b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b,
'+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b, '%': (a, b) => a % b,
};
const cache = new Map();

function lies(text) {
const zeichen = text.match(/\s*(\d+(?:\.\d+)?|\.\d+|'[^']*'|[A-Za-zÄÖÜäöüß_][\wÄÖÜäöüß]*|==|!=|<=|>=|&&|\|\||\S)/g)?.map((z) => z.trim()) || [];
let k = 0;
const falsch = (was) => { throw new Error(`Ausdruck „${text}“: ${was}`); };
const nimm = (z) => (zeichen[k] === z ? (k++, true) : false);
const muss = (z) => { if (!nimm(z)) falsch(`„${z}“ erwartet`); };
const frage = () => {
const c = stufe(0); if (!nimm('?')) return c;
const a = frage(); muss(':'); const b = frage(); return (v) => (c(v) ? a(v) : b(v));
};
const stufe = (s) => {
if (s === STUFEN.length) return einzeln();
let links = stufe(s + 1);
while (STUFEN[s].includes(zeichen[k])) { const f = OP[zeichen[k++]]; const a = links; const b = stufe(s + 1); links = (v) => f(a(v), b(v)); }
return links;
};
const einzeln = () => {
const z = zeichen[k++];
if (z === undefined) falsch('unvollständig');
if (z === '-') { const a = einzeln(); return (v) => -a(v); }
if (z === '!') { const a = einzeln(); return (v) => !a(v); }
if (z === '(') { const a = frage(); muss(')'); return a; }
if (/^[\d.]/.test(z) && Number.isFinite(Number(z))) { const n = Number(z); return () => n; }
if (z[0] === "'") { const s = z.slice(1, -1); return () => s; }
if (!/^[A-Za-zÄÖÜäöüß_]/.test(z)) falsch(`unerwartetes „${z}“`);
if (nimm('(')) {
const f = Object.hasOwn(FUNKTIONEN, z) ? FUNKTIONEN[z] : falsch(`unbekannte Funktion „${z}“ (es gibt ${Object.keys(FUNKTIONEN).join(', ')})`);
const args = [frage()]; while (nimm(',')) args.push(frage()); muss(')');
return (v) => f(...args.map((a) => a(v)));
}
return (v) => { if (!(z in v)) falsch(`unbekannte Variable „${z}“, bekannt: ${Object.keys(v).join(', ')}`); return v[z]; };
};
const f = frage();
if (k < zeichen.length) falsch(`unerwartetes „${zeichen[k]}“`);
return f;
}

export function rechne(a, vars) {
if (typeof a === 'number' || typeof a === 'boolean') return a;
if (typeof a !== 'string') throw new Error(`Zahl oder Ausdruck erwartet, nicht ${JSON.stringify(a)}`);
let f = cache.get(a);
if (!f) { f = lies(a); if (cache.size > 2000) cache.clear(); cache.set(a, f); }
return f(vars);
}
export function zahl(a, vars) {
const v = Number(rechne(a, vars));
if (!Number.isFinite(v)) throw new Error(`Ausdruck „${a}“ ergibt keine Zahl`);
return v;
}
