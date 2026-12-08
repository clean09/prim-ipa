// Zukunft der Sonne: Werte aus dem Sternmodell der Seite „Sternenleben“ (StellarModel, m = 1), nur gelesen.
// Reiner Rechenteil ohne DOM und ohne Katalog – lässt sich daher einzeln testen.
import { StellarModel, blackbody, RSunKm } from '../star/model';
import { AU } from './math';

/** Planeten mit großer Halbachse heute (AE); Namen wie im Katalog. */
export const PLANETS: { name: string; en: string; a0: number }[] = [
  { name: 'Merkur', en: 'Mercury', a0: 0.387 }, { name: 'Venus', en: 'Venus', a0: 0.723 }, { name: 'Erde', en: 'Earth', a0: 1.0 },
  { name: 'Mars', en: 'Mars', a0: 1.524 }, { name: 'Jupiter', en: 'Jupiter', a0: 5.203 }, { name: 'Saturn', en: 'Saturn', a0: 9.537 },
  { name: 'Uranus', en: 'Uranus', a0: 19.19 }, { name: 'Neptun', en: 'Neptune', a0: 30.07 },
];

const PHASE_EN: Record<string, string> = {
  'Molekülwolke': 'Molecular cloud', 'Protostern': 'Protostar', 'Hauptreihe': 'Main sequence', 'Unterriese': 'Subgiant', 'Roter Riese': 'Red giant',
  'Helium-Blitz': 'Helium flash', 'Roter Klumpen': 'Red clump (helium burning)', 'Asymptotischer Riesenast': 'Asymptotic giant branch',
  'Planetarischer Nebel': 'Planetary nebula', 'Weißer Zwerg': 'White dwarf',
};

export interface SunSample {
  /** Regler 0 … 1 */ s: number;
  ageYears: number; phase: string; phaseEn: string; seg: number;
  /** Radius in km, R☉, AE */ rKm: number; rSun: number; rAu: number;
  T: number; L: number; M: number;
  /** Faktor der Bahnaufweitung a/a0 = M0/M */ f: number;
  hzIn: number; hzOut: number;
  col: [number, number, number];
  /** Planeten: neue Halbachse (AE), verschluckt, in der bewohnbaren Zone */
  planets: { name: string; en: string; a: number; eaten: boolean; inHz: boolean }[];
}

/** „Heute“ = 4,6 Mrd. Jahre nach Beginn der Wolke (Modell zählt ab Molekülwolke). */
const AGE_NOW = 4.6e9;

export class SunLife {
  readonly model = new StellarModel({ m: 1 });
  readonly M0: number;
  /** Das Modell liefert für 4,6 Mrd. Jahre L ≈ 1,2 L☉ (Hauptreihenstart = 1,0). Die Sonne heute ist per Definition 1,0 → Leuchtkraft auf heute geeicht. */
  private Lnow = 1;
  private pNow: number;
  /** Reglerstellen wichtiger Abschnitte (0 … 1) */
  readonly marks: { id: string; de: string; en: string; s: number }[] = [];

  constructor() {
    const m = this.model, k = Math.max(0, m.segs.findIndex(x => x.group === 1)), sg = m.segs[k];
    const f = Math.min(0.95, Math.max(0, (AGE_NOW - sg.t0) / sg.years));
    this.pNow = m.progressFromU(k + f);
    this.M0 = m.at(k + f).M;
    this.Lnow = m.at(k + f).L;
    const mark = (id: string, de: string, en: string, seg: string, how: 'max' | 'mid' | 'start' | 'end') => {
      const i = m.segs.findIndex(x => x.name === seg); if (i < 0) return;
      let bs = 0, br = -1;
      for (let j = 0; j <= 200; j++) {
        const u = i + (how === 'start' ? 0.02 : how === 'end' ? 0.98 : how === 'mid' ? 0.5 : j / 200 * 0.999);
        const s = this.sToU(u);
        if (how !== 'max') { bs = s; break; }
        const r = m.at(u).R; if (r > br) { br = r; bs = s; }
      }
      this.marks.push({ id, de, en, s: bs });
    };
    this.marks.push({ id: 'now', de: 'Heute', en: 'Today', s: 0 });
    mark('tams', 'Ende Hauptreihe', 'End of main sequence', 'Unterriese', 'start');
    mark('rgb', 'Spitze Roter Riese', 'Red giant tip', 'Roter Riese', 'max');
    mark('hb', 'Heliumbrennen', 'Helium burning', 'Roter Klumpen', 'mid');
    mark('agb', 'Spitze Riesenast (AGB)', 'AGB tip', 'Asymptotischer Riesenast', 'max');
    mark('pn', 'Planetarischer Nebel', 'Planetary nebula', 'Planetarischer Nebel', 'mid');
    mark('wd', 'Weißer Zwerg', 'White dwarf', 'Weißer Zwerg', 'mid');
    mark('end', 'Ausgekühlt', 'Cooled down', 'Weißer Zwerg', 'end');
  }

  /** Stelle u im Modell → Reglerwert 0 … 1 */
  private sToU(u: number) { return (this.model.progressFromU(u) - this.pNow) / (1 - this.pNow); }
  private uOf(s: number) { return this.model.uFromProgress(this.pNow + Math.min(1, Math.max(0, s)) * (1 - this.pNow)); }

  sample(s: number): SunSample {
    const u = this.uOf(s), st = this.model.at(u), seg = this.model.segs[st.seg];
    const M = Math.max(0.2, st.M), f = this.M0 / M;
    const rKm = st.R * RSunKm, rAu = rKm / AU;
    const L = st.L / this.Lnow, hzIn = 0.95 * Math.sqrt(L), hzOut = 1.37 * Math.sqrt(L);
    const planets = PLANETS.map(p => { const a = p.a0 * f; return { name: p.name, en: p.en, a, eaten: a < rAu, inHz: a >= hzIn && a <= hzOut }; });
    return { s, ageYears: st.age, phase: seg.name, phaseEn: PHASE_EN[seg.name] ?? seg.name, seg: st.seg, rKm, rSun: st.R, rAu, T: st.T, L, M, f, hzIn, hzOut, col: blackbody(st.T), planets };
  }
}

let inst: SunLife | null = null;
export const sunLife = () => inst ?? (inst = new SunLife());
