// Bekannte Sterne: kleine Auswahl mit grob gerundeten Werten (Spektraltyp, Entfernung, Anfangsmasse, Lebensabschnitt, Ort J2000).
// Die Werte stammen aus dem allgemein bekannten Stand; wo die Fachliteratur stark streut, ist `unsure` gesetzt.
// Der Lebensfortschritt wird erst beim Öffnen des Sternenlebens aus dem Modell der passenden Masse bestimmt (lifeProg).
import { StellarModel } from '../star/model';
import { V, eqToEcl } from './math';

/** Lebensabschnitt: ms = Hauptreihe (f = Anteil 0…1), sub = Unterriese/Übergang, giant = Roter (Über-)Riese, hb = Heliumbrennen, agb = Riesenast */
export type Stage = { s: 'ms' | 'sub' | 'giant' | 'hb' | 'agb'; f: number };

export interface KnownStar {
  id: string; de: string; en: string;
  spect: string; ly: number; m: number; stage: Stage;
  /** Rektaszension, Deklination J2000 in Grad */
  ra: number; dec: number;
  /** Werte stark streuend / grob geschätzt */
  unsure?: boolean;
  /** Kurzer Zusatz (de|en) */
  note?: string;
}

const ms = (f: number): Stage => ({ s: 'ms', f });
const hms = (h: number, m: number, s: number) => (h + m / 60 + s / 3600) * 15;
const dms = (d: number, m: number, s: number) => (d < 0 || Object.is(d, -0) ? -1 : 1) * (Math.abs(d) + m / 60 + s / 3600);

export const KNOWN_STARS: KnownStar[] = [
  { id: 'sirius', de: 'Sirius', en: 'Sirius', spect: 'A1 V', ly: 8.6, m: 2.06, stage: ms(0.22), ra: hms(6, 45, 9), dec: dms(-16, 43, 0), note: 'Hellster Stern der Nacht, mit Weißem Zwerg als Begleiter|Brightest star of the night, with a white dwarf companion' },
  { id: 'canopus', de: 'Canopus', en: 'Canopus', spect: 'A9 II', ly: 310, m: 8, stage: { s: 'hb', f: 0.5 }, ra: hms(6, 24, 0), dec: dms(-52, 42, 0), unsure: true, note: 'Heller Riese, schon nach der Hauptreihe|Bright giant, already past the main sequence' },
  { id: 'acen', de: 'Alpha Centauri A', en: 'Alpha Centauri A', spect: 'G2 V', ly: 4.4, m: 1.1, stage: ms(0.55), ra: hms(14, 39, 36), dec: dms(-60, 50, 0), note: 'Sonnenähnlich, nächstes Sternsystem|Sun-like, nearest star system' },
  { id: 'arcturus', de: 'Arktur', en: 'Arcturus', spect: 'K1.5 III', ly: 37, m: 1.1, stage: { s: 'giant', f: 0.6 }, ra: hms(14, 15, 40), dec: dms(19, 11, 0), note: 'Roter Riese, so wird die Sonne später aussehen|Red giant, a preview of the Sun’s future' },
  { id: 'vega', de: 'Wega', en: 'Vega', spect: 'A0 V', ly: 25, m: 2.1, stage: ms(0.6), ra: hms(18, 36, 56), dec: dms(38, 47, 0) },
  { id: 'capella', de: 'Kapella', en: 'Capella', spect: 'G8 III', ly: 43, m: 2.6, stage: { s: 'hb', f: 0.5 }, ra: hms(5, 16, 41), dec: dms(46, 0, 0), note: 'Zwei gelbe Riesen, die einander umkreisen|Two yellow giants orbiting each other' },
  { id: 'rigel', de: 'Rigel', en: 'Rigel', spect: 'B8 Ia', ly: 860, m: 21, stage: { s: 'sub', f: 0.5 }, ra: hms(5, 14, 32), dec: dms(-8, 12, 0), unsure: true, note: 'Blauer Überriese|Blue supergiant' },
  { id: 'procyon', de: 'Prokyon', en: 'Procyon', spect: 'F5 IV–V', ly: 11.5, m: 1.5, stage: ms(0.9), ra: hms(7, 39, 18), dec: dms(5, 13, 0), note: 'Verlässt gerade die Hauptreihe|Just leaving the main sequence' },
  { id: 'betelgeuse', de: 'Beteigeuze', en: 'Betelgeuse', spect: 'M1–2 Ia–ab', ly: 550, m: 18, stage: { s: 'giant', f: 0.85 }, ra: hms(5, 55, 10), dec: dms(7, 24, 0), unsure: true, note: 'Roter Überriese, Supernova in absehbarer Zeit (astronomisch)|Red supergiant, supernova due soon (in astronomical terms)' },
  { id: 'achernar', de: 'Achernar', en: 'Achernar', spect: 'B6 Vep', ly: 139, m: 6.7, stage: ms(0.8), ra: hms(1, 37, 43), dec: dms(-57, 14, 0), note: 'Extrem abgeplattet durch schnelle Rotation|Strongly flattened by fast rotation' },
  { id: 'hadar', de: 'Hadar', en: 'Hadar', spect: 'B1 III', ly: 390, m: 11, stage: ms(0.95), ra: hms(14, 3, 49), dec: dms(-60, 22, 0), unsure: true },
  { id: 'altair', de: 'Atair', en: 'Altair', spect: 'A7 V', ly: 16.7, m: 1.8, stage: ms(0.5), ra: hms(19, 50, 47), dec: dms(8, 52, 0), unsure: true, note: 'Rotiert in etwa 9 Stunden einmal|Spins once in about 9 hours' },
  { id: 'aldebaran', de: 'Aldebaran', en: 'Aldebaran', spect: 'K5 III', ly: 65, m: 1.2, stage: { s: 'giant', f: 0.5 }, ra: hms(4, 35, 55), dec: dms(16, 31, 0) },
  { id: 'antares', de: 'Antares', en: 'Antares', spect: 'M1.5 Iab', ly: 550, m: 12, stage: { s: 'giant', f: 0.8 }, ra: hms(16, 29, 24), dec: dms(-26, 26, 0), unsure: true, note: 'Roter Überriese|Red supergiant' },
  { id: 'spica', de: 'Spika', en: 'Spica', spect: 'B1 III–IV', ly: 250, m: 11, stage: ms(0.85), ra: hms(13, 25, 12), dec: dms(-11, 10, 0) },
  { id: 'pollux', de: 'Pollux', en: 'Pollux', spect: 'K0 III', ly: 34, m: 2, stage: { s: 'hb', f: 0.5 }, ra: hms(7, 45, 19), dec: dms(28, 2, 0), note: 'Hat einen Planeten|Has a planet' },
  { id: 'fomalhaut', de: 'Fomalhaut', en: 'Fomalhaut', spect: 'A3 V', ly: 25, m: 1.9, stage: ms(0.35), ra: hms(22, 57, 39), dec: dms(-29, 37, 0), note: 'Von einer Staubscheibe umgeben|Surrounded by a dust disk' },
  { id: 'deneb', de: 'Deneb', en: 'Deneb', spect: 'A2 Ia', ly: 2600, m: 19, stage: { s: 'sub', f: 0.6 }, ra: hms(20, 41, 26), dec: dms(45, 17, 0), unsure: true, note: 'Weißer Überriese, sehr weit weg|White supergiant, very far away' },
  { id: 'regulus', de: 'Regulus', en: 'Regulus', spect: 'B8 IVn', ly: 79, m: 3.8, stage: ms(0.8), ra: hms(10, 8, 22), dec: dms(11, 58, 0), unsure: true, note: 'Dreht sich fast bis zum Zerreißen|Spins close to breakup speed' },
  { id: 'castor', de: 'Kastor', en: 'Castor', spect: 'A1 V', ly: 51, m: 2.4, stage: ms(0.5), ra: hms(7, 34, 36), dec: dms(31, 53, 0), unsure: true, note: 'Sechsfach-Sternsystem|Sextuple star system' },
  { id: 'bellatrix', de: 'Bellatrix', en: 'Bellatrix', spect: 'B2 III', ly: 250, m: 8.6, stage: ms(0.92), ra: hms(5, 25, 8), dec: dms(6, 21, 0), unsure: true },
  { id: 'polaris', de: 'Polarstern', en: 'Polaris', spect: 'F7 Ib', ly: 430, m: 5.4, stage: { s: 'hb', f: 0.5 }, ra: hms(2, 31, 49), dec: dms(89, 15, 51), unsure: true, note: 'Pulsierender Überriese (Cepheide)|Pulsating supergiant (Cepheid)' },
  { id: 'proxima', de: 'Proxima Centauri', en: 'Proxima Centauri', spect: 'M5.5 Ve', ly: 4.24, m: 0.12, stage: ms(0.02), ra: hms(14, 29, 43), dec: dms(-62, 40, 46), note: 'Nächster Stern der Sonne, brennt Billionen Jahre|Nearest star to the Sun, burns for trillions of years' },
  { id: 'barnard', de: 'Barnards Stern', en: 'Barnard’s Star', spect: 'M4 V', ly: 5.96, m: 0.16, stage: ms(0.03), ra: hms(17, 57, 48), dec: dms(4, 41, 0), note: 'Größte Eigenbewegung aller Sterne|Largest proper motion of any star' },
  { id: 'wolf359', de: 'Wolf 359', en: 'Wolf 359', spect: 'M6 V', ly: 7.9, m: 0.11, stage: ms(0.01), ra: hms(10, 56, 29), dec: dms(7, 1, 0) },
  { id: 'tauceti', de: 'Tau Ceti', en: 'Tau Ceti', spect: 'G8 V', ly: 11.9, m: 0.78, stage: ms(0.4), ra: hms(1, 44, 4), dec: dms(-15, 56, 0), unsure: true },
  { id: 'epseri', de: 'Epsilon Eridani', en: 'Epsilon Eridani', spect: 'K2 V', ly: 10.5, m: 0.82, stage: ms(0.1), ra: hms(3, 32, 56), dec: dms(-9, 27, 0), unsure: true, note: 'Junger Stern mit Trümmerscheibe|Young star with a debris disk' },
  { id: 'mira', de: 'Mira', en: 'Mira', spect: 'M7 IIIe', ly: 300, m: 1.2, stage: { s: 'agb', f: 0.6 }, ra: hms(2, 19, 21), dec: dms(-2, 58, 0), unsure: true, note: 'Pulsierender Riese auf dem Riesenast – ein Bild der späten Sonne|Pulsating giant on the AGB – a picture of the late Sun' },
  { id: 'alnilam', de: 'Alnilam', en: 'Alnilam', spect: 'B0 Ia', ly: 2000, m: 30, stage: ms(0.9), ra: hms(5, 36, 13), dec: dms(-1, 12, 0), unsure: true, note: 'Mittlerer Gürtelstern des Orion|Middle star of Orion’s belt' },
  { id: 'naos', de: 'Naos (Zeta Puppis)', en: 'Naos (Zeta Puppis)', spect: 'O4 I', ly: 1100, m: 56, stage: ms(0.8), ra: hms(8, 3, 35), dec: dms(-40, 0, 0), unsure: true, note: 'Einer der heißesten sichtbaren Sterne|One of the hottest visible stars' },
  { id: 'algol', de: 'Algol', en: 'Algol', spect: 'B8 V + K0 IV', ly: 90, m: 3.2, stage: ms(0.5), ra: hms(3, 8, 10), dec: dms(40, 57, 0), unsure: true, note: 'Bedeckungsveränderlicher, „Dämonenstern“|Eclipsing binary, the “Demon Star”' },
  { id: 'vycma', de: 'VY Canis Majoris', en: 'VY Canis Majoris', spect: 'M3–4 II', ly: 3000, m: 17, stage: { s: 'giant', f: 0.9 }, ra: hms(7, 22, 58), dec: dms(-25, 46, 0), unsure: true, note: 'Roter Hyperriese, nur im Fernrohr sichtbar|Red hypergiant, telescope only' },
  { id: 'etacar', de: 'Eta Carinae', en: 'Eta Carinae', spect: 'LBV', ly: 7500, m: 100, stage: { s: 'giant', f: 0.7 }, ra: hms(10, 45, 4), dec: dms(-59, 41, 0), unsure: true, note: 'Instabiler Riesenstern, vor Kurzem ausgebrochen|Unstable giant star, erupted in the 1840s' },
];

/** Richtung am Himmel (Ekliptik, Einheitsvektor) */
export const dirOf = (s: KnownStar): V => eqToEcl(s.ra, s.dec);

/** Lebensfortschritt 0…1 des Sternenlebens für Masse und Abschnitt – aus dem Modell, nicht geraten. */
export function lifeProg(s: KnownStar): number {
  const m = new StellarModel({ m: s.m }), n = m.segs.length;
  const k = Math.max(0, m.segs.findIndex(x => x.group === 1));
  const f = Math.min(0.98, Math.max(0.02, s.stage.f));
  let u = k + f;
  if (s.stage.s === 'sub') u = k + 1 + f;
  else if (s.stage.s === 'giant') u = k + 2 + f;
  else if (s.stage.s === 'hb') u = k + 3 + f;
  else if (s.stage.s === 'agb') { const a = m.segs.findIndex(x => x.name.startsWith('Asymptot')); u = a >= 0 ? a + f : k + 3 + f; }
  // Zwerge: kurze Modellkette (Hauptreihe, dann gleich Blauer/Weißer Zwerg) – nicht über das Ende hinaus
  if (m.segs[k + 1] && s.stage.s !== 'ms') u = Math.min(u, n - 1.02);
  return Math.min(0.999, Math.max(0, m.progressFromU(Math.min(u, n - 0.02))));
}
