// Aktivität eines Sterns – abgeleitet aus dem Zustand (Innen steuert Außen), nichts davon wird getrennt animiert.
// Kette: Oberflächentemperatur → gibt es eine konvektive Hülle? → mit Rotation entsteht ein Dynamo (Magnetfeld)
// → Flecken, Flares, Protuberanzen, Auswürfe, Chromosphäre, heiße Korona. Ohne Konvektion (heiße Sterne) kein Dynamo,
// dafür treibt das Licht selbst einen Wind an. Kühle Riesen verlieren Masse als staubigen, langsamen Wind.
// Näherungen mit Richtwerten aus der Literatur (Reimers 1975, Nieuwenhuijzen & de Jager 1990, Skumanich 1972).
import { StarState, StellarModel, step } from './model';

export type WindKind = 'none' | 'solar' | 'cool' | 'dust' | 'line' | 'wr';

export interface Activity {
  /** konvektive Hülle an der Oberfläche 0…1 (1 = brodelt, 0 = ruhige Strahlungshülle) */
  conv: number;
  /** Granulationszellen am Umfang (Richtwert) */
  cells: number;
  /** Stärke des Magnetfeld-Dynamos 0…1 */
  dynamo: number;
  spots: number; flares: number; prom: number; storms: number; chromo: number;
  /** heiße Korona 0…1 und ihre Temperatur in Kelvin (0 = keine) */
  corona: number; coronaT: number;
  /** Massenverlust in Sonnenmassen pro Jahr, Windgeschwindigkeit in km/s */
  mdot: number; vWind: number; windKind: WindKind;
  /** Sichtbarkeit des Windes 0…1, Staubschalen 0…1, heißer Wind (bläulich) 0/1 */
  windVis: number; dust: number; hot: number;
  /** Abplattung durch schnelle Rotation 0…0,25, Gasscheibe (Be-Stern) 0…1, ausgebeulter Rand (Überriese) 0…0,06 */
  oblate: number; disk: number; bump: number;
  /** Wolkenbänder (Brauner Zwerg) */
  bands: number;
  /** Rotationsdauer in Tagen (Richtwert) */
  rotDays: number;
}

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const NONE: Activity = {
  conv: 0, cells: 0, dynamo: 0, spots: 0, flares: 0, prom: 0, storms: 0, chromo: 0, corona: 0, coronaT: 0,
  mdot: 0, vWind: 0, windKind: 'none', windVis: 0, dust: 0, hot: 0, oblate: 0, disk: 0, bump: 0, bands: 0, rotDays: 0,
};

export function activity(model: StellarModel, st: StarState): Activity {
  const seg = model.segs[st.seg];
  const look = seg.look;
  if (look === 'BrownDwarf') return { ...NONE, conv: 1, bands: 1, dynamo: 0.25, flares: 0.15, rotDays: 0.4 };
  const proto = look === 'Proto';
  if (!(look === 'Star' || look === 'Flash' || look === 'Nebula' || proto)) return NONE;

  const { M, R, T, L } = st;
  const Rot = model.Rot;                       // 0…1 (Anteil der kritischen Rotation), vom Nutzer wählbar
  const giant = step(8, 40, R);                // 0 Zwerg … 1 Riese
  const ms = seg.group === 1;

  // --- Konvektion: unter ≈ 6300 K reicht die Konvektionszone bis an die Oberfläche, über ≈ 7600 K ist die Hülle ruhig
  const conv = 1 - step(6300, 7600, T);
  const cells = 4000 * Math.pow(Math.max(M, 0.05) / ((T / 5772) * Math.max(R, 1e-3)), 1.15);

  // --- Rotation: kühle Sterne werden durch ihren magnetischen Wind gebremst (Skumanich: ∝ Alter^-½),
  // vollkonvektive Zwerge (< 0,35 M☉) bleiben lange schnell und aktiv; Riesen drehen sich durch das Aufblähen langsam.
  let spin = ms ? 1 - 0.82 * Math.sqrt(clamp(st.prog, 0, 1)) : 0.35;
  if (M < 0.35) spin = Math.max(spin, 0.75);
  if (proto) spin = 1;
  spin *= 0.75 + 0.9 * Rot;
  spin *= 1 - 0.8 * giant;
  spin = clamp(spin, 0, 1);

  // --- Dynamo = Konvektion × Rotation
  const dynamo = clamp(conv * spin * (proto ? 1.2 : 1), 0, 1);
  const dwarfM = 1 - step(0.45, 0.8, M);       // rote Zwerge: wenige große Flecken, heftige Flares
  const spots = clamp(dynamo * (0.8 + 0.6 * dwarfM), 0, 1);
  const flares = clamp(Math.pow(dynamo, 1.4) * (0.7 + 1.1 * dwarfM + (proto ? 0.6 : 0)), 0, 1);
  // Riesen: schwaches, großräumiges Feld – keine Bögen am Rand
  const prom = clamp(dynamo * 1.15 * (1 - giant), 0, 1);
  const storms = clamp(dynamo * 0.8, 0, 1);
  // Kühle Riesen jenseits der „Trennlinie“ haben keine heiße Korona mehr, nur einen kühlen Wind
  const coolGiant = giant * (1 - step(3900, 4700, T));
  const chromo = conv * (0.3 + 0.7 * dynamo) * (1 - 0.5 * coolGiant);
  const corona = conv > 0.05 ? clamp((0.2 + 0.8 * dynamo) * conv * (1 - coolGiant), 0, 1) : 0;
  const coronaT = corona > 0.02 ? 1e6 * (0.8 + 4 * dynamo) : 0;

  // --- Massenverlust
  // kühl: Reimers Ṁ = 4·10⁻¹³ · η · L·R/M ; η klein bei Zwergen (Sonne ≈ 2·10⁻¹⁴), ≈ 0,5 bei Riesen
  const eta = 0.05 + 0.45 * giant;
  let mdot = 4e-13 * eta * L * R / Math.max(M, 0.05);
  // pulsierende Riesen (Mira/AGB): die Pulsation hebt Gas an, Staub bildet sich → „Superwind“
  mdot *= 1 + 60 * st.pulse * giant;
  // heiß: Licht treibt den Wind (Nieuwenhuijzen & de Jager), stärker mit mehr Metallen
  const hotness = step(9000, 14000, T);
  const ndj = 9.6e-15 * Math.pow(L, 1.42) * Math.pow(Math.max(M, 0.05), 0.16) * Math.pow(Math.max(R, 1e-3), 0.81) * Math.pow(model.Z / 0.014, 0.85);
  mdot = Math.max(mdot * (1 - hotness), ndj * hotness);
  const wr = /Wolf/i.test(seg.name);
  if (wr) mdot = Math.max(mdot, 1e-5 * Math.pow(model.Z / 0.014, 0.85));
  mdot = clamp(mdot * model.Wind, 0, 3e-4);
  if (proto) mdot = 1e-8;

  const vEsc = 618 * Math.sqrt(Math.max(M, 0.05) / Math.max(R, 1e-3));
  let vWind: number, windKind: WindKind;
  if (wr) { vWind = clamp(vEsc * 1.6, 1200, 3500); windKind = 'wr'; }
  else if (hotness > 0.5) { vWind = vEsc * (T > 21000 ? 2.6 : 1.3); windKind = 'line'; }
  else if (giant > 0.5) { vWind = clamp(vEsc * 0.5, 8, 60); windKind = T < 3900 && (st.pulse > 0.05 || R > 200) ? 'dust' : 'cool'; }
  else { vWind = clamp(vEsc * 0.7, 150, 900); windKind = 'solar'; }

  // sichtbar ab ≈ 10⁻⁹ M☉/Jahr (darunter zeigt sich der Wind nur über die Korona)
  const windVis = clamp((Math.log10(Math.max(mdot, 1e-16)) + 9) / 4.2, 0, 1);
  const dust = windKind === 'dust' ? clamp(0.3 + 3 * st.pulse, 0, 1) : 0;

  // --- Form: schnelle heiße Sterne sind abgeplattet (an den Polen heller), sehr schnelle B-Sterne schleudern eine Gasscheibe ab
  const fastOk = (1 - giant) * step(6800, 8500, T);
  const oblate = 0.25 * Rot * Rot * fastOk;
  const disk = fastOk * step(10000, 13000, T) * (1 - step(30000, 36000, T)) * step(0.6, 0.95, Rot);
  // Überriesen: die Schwerkraft an der Oberfläche ist so gering, dass Riesenzellen den Rand ausbeulen
  const bump = 0.06 * step(150, 700, R) * (1 - step(3800, 4800, T));

  // Rotationsdauer (Richtwert): Sonne ≈ 25 Tage
  // kühl: ∝ Radius / Drehung; heiß: Anteil der kritischen Drehung (Zerreißgrenze ≈ 0,116 d · R^1,5 / √M)
  const rotCool = 8.5 * R / Math.max(spin, 0.03);
  const rotHot = 0.116 * Math.pow(R, 1.5) / Math.sqrt(Math.max(M, 0.05)) / Math.max(Rot, 0.15);
  const rotDays = clamp(rotCool + (rotHot - rotCool) * fastOk, 0.05, 20000);

  return { conv, cells, dynamo, spots, flares, prom, storms, chromo, corona, coronaT, mdot, vWind, windKind, windVis, dust,
    hot: hotness > 0.5 ? 1 : 0, oblate, disk, bump, bands: 0, rotDays };
}
