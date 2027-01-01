import { leuchteOf } from './furniture-leuchten.js';
import { istBauteil } from './collision.js';

const MUSTER = [
['ofen', /(kachel|kamin|schweden|pellet|holz|grund)ofen|\bofen\b|kamineinsatz|feuerstelle/],
['teil', /drücker|druckplatte|(?<!mit )armatur|passblende|rückwand|duschset|wannenset|duschwand|duschabtrennung/],
['vorhang', /vorhang|gardine/],
['wandschrank', /spiegelschrank/],
['standspiegel', /standspiegel/],
['spiegel', /spiegel(?!tür)/],
['heizkoerper', /heizk/],
['haken', /hakenleiste/],
['tvboard', /medienwand|tv-?board|lowboard/],
['fernseher', /fernseher/],
['bild', /\bbild(er)?\b|poster/],
['aufsatz', /monitor|laptop|vase|bücher(stapel|reihe)|mikrowelle|toaster|siebträger|kaffeemaschine|aufsatzbecken|sukkulente/],
['nachttisch', /nacht(tisch|k[aä])/],
['couchtisch', /couchtisch/],
['beistelltisch', /beistelltisch/],
['konsole', /konsole/],
['schreibtisch', /schreibtisch/],
['waschtisch', /waschtisch|waschbecken/],
['buerostuhl', /bürostuhl|drehstuhl/],
['stuhl', /stuhl|hocker|freischwinger|pouf/],
['garderobe', /garderobe(?!nst)/],
['staender', /garderobenst/],
['bank', /sitzbank|\bbank\b/],
['sofa', /sofa|couch|récamiere/],
['sessel', /sessel/],
['bett', /bett(?!wäsche|kasten)/],
['wanne', /wanne/],
['dusche', /dusch/],
['wc', /\bwc\b|toilette/],
['geraet', /waschmaschine|trockner|waschturm/],
['haenge', /hängeschrank|dunst/],
['insel', /insel/],
['kueche', /kühlschrank|\bherd\b|spüle|geschirr|küchenzeile|einbauwand|unterschrank|eckschrank|backofen/],
['kommode', /sideboard|kommode|anrichte/],
['regal', /regal|vitrine/],
['schrank', /schrank/],
['esstisch', /tisch/],
['box', /lautsprecher/],
['klein', /mülleimer|papierkorb/],
['pflanze', /pflanze|baum im topf|calathea|philodendron|monstera|palme/],
];
const merke = new Map();
export function artVon(it) {
if (it.walk) return it.walk === 'stair' ? 'treppe' : 'podest';
if (istBauteil(it)) return 'bauteil';
if (leuchteOf(it) || (it.light && !it.model && !it.bau)) return 'leuchte';
if (it.onWall) return 'bruestung';
const text = `${it.model || ''} ${it.name || ''} ${it.bau?.name || ''}`.toLowerCase(); const key = `${text}|${it.cat}|${it.h <= 3}`;
if (!merke.has(key)) merke.set(key, it.h <= 3 ? 'teppich' : MUSTER.find(([, r]) => r.test(text))?.[0] || (it.cat === 'Deko & Pflanzen' ? 'deko' : /^Küche/.test(it.cat || '') ? 'kueche' : 'moebel'));
return merke.get(key);
}

const BEWEGLICH = new Set(['teppich', 'stuhl', 'buerostuhl', 'bank', 'beistelltisch', 'pflanze', 'deko', 'aufsatz', 'klein', 'bild', 'spiegel', 'vorhang', 'haken']);
export const istBeweglich = (it) => { const ort = leuchteOf(it)?.ort; return ort ? ort !== 'boden' : BEWEGLICH.has(artVon(it)) || (artVon(it) === 'leuchte' && it.y0 > 20); };

export const istDoppelbett = (it) => artVon(it) === 'bett' && Math.min(it.w, it.d) >= 135;
