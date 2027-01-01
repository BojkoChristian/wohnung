import { MOEBEL } from '../moebel/index.js';
import { bauVorlage } from './moebel.js';

export const BAU_PRESETS = Object.fromEntries(Object.entries(MOEBEL).map(([name, plan]) => [`bau_${name}`, bauVorlage(plan)]));
