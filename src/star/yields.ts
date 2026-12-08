// Elementbilanz „Was der Stern zurückgibt“ – eine GROBE Schätzung (Faktor 2 bei Metallen, bei H/He deutlich besser).
// Das Sternmodell kennt keine Ausbeuten je Element; hier wird aus Anfangsmasse, Überrestmasse und dem Schalenaufbau
// (Helium- und CO-Kernmasse wie im Modell) ausgerechnet, welche Schicht ins All geht. Die Summe stimmt per Konstruktion:
// ausgestoßene Masse + Überrest = Anfangsmasse. Unberücksichtigt: Elemente jenseits von Eisen (s-/r-Prozess),
// Begleiter-Austausch (Masse, die an einen Begleiter geht, zählt hier als „ausgestoßen“).
import { StellarModel } from './model';

export type YieldMethod = 'none' | 'wind' | 'ccsn' | 'pisn' | 'ia';
export interface Yields {
  /** ausgestoßene Masse je Element in M☉, Reihenfolge wie EL_NAMES (H He C N O Ne Mg Si S Fe) */
  ej: number[];
  /** Masse des Überrests in M☉ (0 bei „kein Überrest“) */
  rem: number;
  /** Anfangsmasse */
  m0: number;
  method: YieldMethod;
}

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const vec = (o: Partial<Record<number, number>> = {}) => { const v = new Array(10).fill(0); for (const k in o) v[+k] = o[+k]!; return v; };
const EH = 0, EHE = 1, EC = 2, EN = 3, EO = 4, ENE = 5, EMG = 6, ESI = 7, ES = 8, EFE = 9;

/** Hülle eines Sterns mit leichtem Kern (Wind + Planetarischer Nebel): Anfangszusammensetzung plus Fusionsprodukte aus der Dredge-up-Zone. */
function windEjecta(m0: number, mCore: number, I: number[]): number[] {
  const E = Math.max(m0 - mCore, 0), ej = I.map(x => x * E);
  const he = 0.035 * m0 ** 1.3, bell = clamp(m0 / 1.5, 0, 1) * clamp((6 - m0) / 2, 0, 1);
  const c = 0.0025 * m0 * bell, n = clamp(0.0006 * m0 * m0, 0, 0.04);
  const add = Math.min(he + c + n, 0.5 * ej[EH]);
  const k = (he + c + n) > 0 ? add / (he + c + n) : 0;
  ej[EHE] += he * k; ej[EC] += c * k; ej[EN] += n * k;
  ej[EH] -= add;
  return ej;
}

export function yieldsOf(model: StellarModel): Yields {
  const m0 = model.M0, I = model.init, segs = model.segs;
  const snSeg = segs.find(s => s.look === 'Supernova');
  const sn = model.snType;
  const rem = clamp(model.remnantMass, 0, m0);

  // Brauner Zwerg / planetenartig: nichts geht verloren
  if (m0 < 0.075) return { ej: vec(), rem: m0, m0, method: 'none' };

  // Typ Ia: Wind des Vorläufers + vollständig zerrissener Weißer Zwerg
  if (sn === 'Ia') {
    const wd = segs.find(s => s.look === 'WhiteDwarf')?.m0 ?? 0.8;
    const ej = windEjecta(m0, wd, I);
    const x = [0, 0, 0.02, 0, 0.12, 0.01, 0.04, 0.2, 0.07, 0.54];     // grobe W7/Delayed-Detonation-Werte (Fe ≈ 0,5 M☉ je 1 M☉)
    const s = x.reduce((a, b) => a + b, 0);
    for (let i = 0; i < 10; i++) ej[i] += wd * x[i] / s;
    return { ej, rem: 0, m0, method: 'ia' };
  }

  const collapse = segs.some(s => s.look === 'Collapse') && !segs.some(s => s.name.startsWith('Kernkollaps (Elektroneneinfang)'));
  if (!collapse) {
    // Leicht/mittel: Hülle geht als Wind und Planetarischer Nebel (auch Elektroneneinfang-Supernova: Hülle + wenig Kern)
    return { ej: windEjecta(m0, rem, I), rem, m0, method: snSeg ? 'ccsn' : 'wind' };
  }

  // Massereich: Zwiebelschalen von innen nach außen (Massen aus Modellformeln für He- und CO-Kern)
  const mHe = Math.min(0.1077 * m0 ** 1.35 * (1 + 0.25 * model.Rot), 0.97 * m0);
  const mCO = Math.min(0.62 * mHe ** 1.05, 0.95 * mHe);
  const pisn = mHe >= 64 && mHe < 133;
  const mFe = pisn ? 0 : Math.min(1.4, 0.6 * mCO), rest = mCO - mFe;
  const layers: number[][] = [
    vec({ [EFE]: mFe }),
    vec({ [ESI]: 0.07 * rest, [ES]: 0.03 * rest }),
    vec({ [EO]: 0.66 * rest }),
    vec({ [ENE]: 0.093 * rest, [EMG]: 0.047 * rest }),
    vec({ [EC]: 0.10 * rest }),
    vec({ [EHE]: 0.985 * (mHe - mCO), [EN]: 0.01 * (mHe - mCO), [EC]: 0.005 * (mHe - mCO) }),
    I.map(x => x * Math.max(m0 - mHe, 0)),
  ];
  // Überrest nimmt von innen weg (bei Schwarzen Löchern auch Rückfall äußerer Schichten)
  let left = rem;
  for (const l of layers) {
    const tot = l.reduce((a, b) => a + b, 0);
    const take = Math.min(left, tot);
    if (tot > 0) for (let i = 0; i < 10; i++) l[i] *= 1 - take / tot;
    left -= take;
  }
  const ej = new Array(10).fill(0);
  for (const l of layers) for (let i = 0; i < 10; i++) ej[i] += l[i];

  // Explosives Brennen: ⁵⁶Ni (→ Fe) aus Si/S- und O-Schicht; stärker bei abgestreifter Hülle und bei Paarinstabilität
  let ni = 0;
  if (pisn) ni = mHe * 0.45 * clamp((mHe - 62) / 68, 0, 1) ** 1.5;
  else if (snSeg && rem < m0 - 0.5) ni = sn === 'Ic' ? 0.2 : sn === 'Ib' || sn === 'IIb' ? 0.12 : 0.07;
  ni = Math.min(ni, ej[ESI] + ej[ES] + ej[EO]);
  for (const e of [ESI, ES, EO]) { const t = Math.min(ni, ej[e]); ej[e] -= t; ej[EFE] += t; ni -= t; }
  if (pisn) {   // Sauerstoff wird zu Si/S verbrannt
    const t = Math.min(0.25 * mCO, ej[EO]); ej[EO] -= t; ej[ESI] += 0.8 * t; ej[ES] += 0.2 * t;
  }
  return { ej, rem, m0, method: pisn ? 'pisn' : snSeg ? 'ccsn' : 'wind' };
}
