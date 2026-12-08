// Sternhaufen: ca. 300 Sterne gleichen Alters mit Massen nach Salpeter (dN/dm ∝ m^-2,35). Jeder Stern wird mit dem
// Sternmodell (StellarModel) zum gemeinsamen Alter ausgewertet. Rein rechnerisch, ohne Oberfläche (auch in Node testbar).
// Alter Null = Beginn der Hauptreihe (die Vor-Hauptreihen-Phase von Wolke und Protostern wird übersprungen).
import { StellarModel, StarState } from './model';

export const CL_N = 300;
export const M_MIN = 0.1, M_MAX = 60;
export const AGE_MIN = 1e6, AGE_MAX = 1.3e10;

export type Kind = 'live' | 'wd' | 'ns' | 'bh' | 'none';
export interface ClStar { m: number; T: number; L: number; kind: Kind }
export interface ClResult {
  stars: ClStar[];
  counts: Record<Kind, number>;
  /** Masse am Abknickpunkt (Sterne dieser Masse verlassen jetzt die Hauptreihe); 0 = noch kein Stern der Welt ist abgeknickt */
  turnoff: number;
  /** Lage des Abknickpunkts im HR-Diagramm (Ende der Hauptreihe) */
  toT: number; toL: number;
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Massen nach Salpeter: Quantile (je Stern ein Streifen der Verteilung, darin zufällig verschoben) → gleichmäßige, aber echte Stichprobe. */
export function salpeterMasses(n = CL_N, seed = 20261208): number[] {
  const r = rng(seed), a = M_MIN ** -1.35, b = M_MAX ** -1.35;
  const out: number[] = [];
  for (let i = 0; i < n; i++) { const q = (i + r()) / n; out.push((a - q * (a - b)) ** (-1 / 1.35)); }
  return out.sort((x, y) => x - y);
}

const kindOf = (look: string): Kind =>
  look === 'WhiteDwarf' || look === 'Nebula' ? 'wd' : look === 'NeutronStar' || look === 'Magnetar' ? 'ns' : look === 'BlackHole' ? 'bh'
    : look === 'Supernova' || look === 'Collapse' || look === 'Nothing' ? 'none' : 'live';

export class Cluster {
  readonly masses: number[];
  private models: StellarModel[] = [];
  private tabM: number[] = []; private tabT: number[] = [];   // log10 Masse, log10 Hauptreihendauer
  private toCache = new Map<number, StellarModel>();

  constructor(n = CL_N, seed?: number) { this.masses = salpeterMasses(n, seed); }

  /** Modelle einmal anlegen (beim ersten Gebrauch). */
  private build() {
    if (this.models.length) return;
    this.models = this.masses.map(m => new StellarModel({ m }));
    for (let i = 0; i <= 48; i++) {
      const lm = Math.log10(M_MIN) + (Math.log10(M_MAX) - Math.log10(M_MIN)) * i / 48;
      const ms = new StellarModel({ m: 10 ** lm }).mainSequence;
      this.tabM.push(lm); this.tabT.push(Math.log10(Math.max(ms.years, 1)));
    }
  }

  /** Masse, deren Hauptreihendauer gerade dem Alter entspricht (log-linear aus der Tabelle). */
  turnoffMass(age: number): number {
    this.build();
    const la = Math.log10(age), T = this.tabT, M = this.tabM;
    if (la >= T[0]) return 0;                         // selbst 0,1 M☉ lebt noch auf der Hauptreihe
    if (la <= T[T.length - 1]) return M_MAX;
    for (let i = 1; i < T.length; i++) if (la >= T[i]) { const f = (la - T[i - 1]) / (T[i] - T[i - 1]); return 10 ** (M[i - 1] + f * (M[i] - M[i - 1])); }
    return M_MAX;
  }

  eval(age: number): ClResult {
    this.build();
    const stars: ClStar[] = [], counts: Record<Kind, number> = { live: 0, wd: 0, ns: 0, bh: 0, none: 0 };
    for (let i = 0; i < this.models.length; i++) {
      const md = this.models[i];
      const s: StarState = md.atAge(md.mainSequence.t0 + age);
      const kind = kindOf(md.segs[s.seg].look);
      counts[kind]++;
      if (kind !== 'bh' && kind !== 'none') stars.push({ m: this.masses[i], T: s.T, L: s.L, kind });
    }
    const turnoff = this.turnoffMass(age);
    let toT = 0, toL = 0;
    if (turnoff > 0) {
      const key = Math.round(Math.log10(turnoff) * 50);
      let md = this.toCache.get(key);
      if (!md) { md = new StellarModel({ m: 10 ** (key / 50) }); this.toCache.set(key, md); }
      const ms = md.mainSequence, e = md.atAge(ms.t0 + ms.years * 0.999);
      toT = e.T; toL = e.L;
    }
    return { stars, counts, turnoff, toT, toL };
  }
}
