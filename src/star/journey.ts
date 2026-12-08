// Geführte Lebensreise: Erklärzeile und Verweildauer je Phase. Innen → Außen: Jede Zeile nennt, was im Kern/in den Schalen
// passiert und woran man es außen sieht (Radius, Farbe, Helligkeit). Zuordnung über den Phasennamen des Modells.
import { L } from '../core/i18n';
import type { Segment } from './model';

type T = [string, string];
const TABLE: [RegExp, T][] = [
  [/^Molekülwolke/, ['Eine kalte Gaswolke stürzt unter ihrer eigenen Schwerkraft zusammen. Innen steigt die Dichte, außen bleibt sie dunkel und kalt.',
    'A cold gas cloud collapses under its own gravity. Inside, the density rises; outside it stays dark and cold.']],
  [/^Protostern/, ['Die Kontraktion heizt den Kern auf, noch ohne Fusion. Der junge Stern leuchtet allein von der frei werdenden Schwerkraftenergie und ist groß und rötlich.',
    'Contraction heats the core, still without fusion. The young star shines purely on released gravitational energy and is large and reddish.']],
  [/^Deuteriumbrennen/, ['Nur der kleine Vorrat an schwerem Wasserstoff fusioniert, ein kurzes Aufflackern. Zu leicht für mehr, deshalb bleibt der Stern klein und schwach.',
    'Only the small stock of heavy hydrogen fuses, a brief flicker. Too light for more, so the object stays small and faint.']],
  [/^Brauner Zwerg/, ['Ohne Fusion kühlt der Stern nur noch aus. Innen entartete Materie, außen wird er über Milliarden Jahre immer röter und dunkler.',
    'With no fusion left, it just cools. Degenerate matter inside; outside it turns redder and darker over billions of years.']],
  [/^Hauptreihe/, ['Im Kern verschmilzt Wasserstoff zu Helium. Gasdruck und Schwerkraft halten sich die Waage, darum bleiben Größe, Farbe und Helligkeit lange fast gleich.',
    'Hydrogen fuses to helium in the core. Gas pressure balances gravity, so size, colour and brightness stay almost constant for a long time.']],
  [/^Blauer Zwerg/, ['Der Rote Zwerg verbrennt fast seinen ganzen Wasserstoff, denn er ist durchmischt. Der Kern wird heißer, deshalb wird die Oberfläche bläulicher.',
    'The red dwarf burns almost all of its hydrogen because it is fully mixed. The core gets hotter, so the surface turns bluer.']],
  [/^Unterriese/, ['Der Kern hat keinen Wasserstoff mehr und zieht sich zusammen. Dabei zündet eine Wasserstoffschale darum, und die Hülle beginnt sich aufzublähen.',
    'The core has run out of hydrogen and contracts. A hydrogen shell around it ignites and the envelope starts to swell.']],
  [/^Roter Riese/, ['Die Schale brennt, der Heliumkern heizt sich auf. Die Hülle bläht sich auf das Hundertfache, kühlt dabei ab und wird rot, aber die Gesamthelligkeit steigt stark.',
    'The shell burns while the helium core heats up. The envelope swells a hundredfold, cooling and turning red, yet the total brightness rises strongly.']],
  [/^Helium-Blitz/, ['Im entarteten Kern zündet das Helium schlagartig, ein Kernfusions-Blitz von Sekunden. Nach außen dringt er nicht, aber der Kern dehnt sich aus und der Stern schrumpft danach.',
    'Helium ignites explosively in the degenerate core, a flash lasting seconds. It never reaches the surface, but the core expands and the star shrinks afterwards.']],
  [/^(Horizontalast|Roter Klumpen|Heliumbrennen)/, ['Der Kern verbrennt Helium zu Kohlenstoff und Sauerstoff, um ihn brennt noch Wasserstoff. Mit neuer Energiequelle wird der Stern kleiner und heißer als zuvor.',
    'The core burns helium into carbon and oxygen while hydrogen still burns around it. With a new energy source the star becomes smaller and hotter than before.']],
  [/^Asymptotischer Riesenast/, ['Zwei Schalen brennen abwechselnd um den toten Kohlenstoff-Sauerstoff-Kern, in Pulsen. Der Stern bläht sich noch weiter auf, pulsiert und bläst einen dichten Wind ab.',
    'Two shells burn in turns around the dead carbon-oxygen core, in pulses. The star swells even more, pulsates and sheds a dense wind.']],
  [/^Kernkollaps \(Elektroneneinfang\)/, ['Im O-Ne-Mg-Kern fangen Kerne Elektronen ein, der tragende Druck bricht weg. Der Kern stürzt in Millisekunden zusammen.',
    'In the O-Ne-Mg core nuclei capture electrons and the supporting pressure vanishes. The core collapses within milliseconds.']],
  [/^Planetarischer Nebel/, ['Die Hülle ist abgeblasen und der heiße nackte Kern strahlt UV-Licht. Das lässt das ausgestoßene Gas leuchten, außen ein Nebel, innen nur ein winziger heißer Stern.',
    'The envelope is gone and the hot bare core emits UV light. That makes the ejected gas glow: a nebula outside, just a tiny hot star inside.']],
  [/^Massenübertragung/, ['Der Riese füllt seine Roche-Grenze, und der Begleiter zieht die Hülle ab. Innen bleibt der Heliumkern, außen schrumpft der Stern in kurzer Zeit.',
    'The giant fills its Roche lobe and the companion pulls off the envelope. The helium core remains inside while the star shrinks quickly outside.']],
  [/^Nackter Heliumstern/, ['Ohne Wasserstoffhülle brennt nur noch der Heliumkern. Der Stern ist klein, blauweiß und sehr heiß.',
    'Without a hydrogen envelope only the helium core burns. The star is small, blue-white and very hot.']],
  [/^Akkretion/, ['Der Weiße Zwerg sammelt Gas vom Begleiter und wird schwerer, dadurch kleiner. Er nähert sich der Chandrasekhar-Grenze von 1,38 Sonnenmassen.',
    'The white dwarf collects gas from its companion and grows heavier, hence smaller. It approaches the Chandrasekhar limit of 1.38 solar masses.']],
  [/^Supernova Typ Ia/, ['Im Kern zündet Kohlenstoff, eine Brennfront zerreißt den Weißen Zwerg vollständig. Das Nickel zerfällt und lässt die Explosion leuchten.',
    'Carbon ignites in the core and a burning front tears the white dwarf apart. Radioactive nickel decays and powers the glow.']],
  [/^Kein Überrest/, ['Die Explosion hat alles verteilt, der Stern ist verschwunden. Nur die Trümmerwolke bleibt, voller neuer Elemente.',
    'The explosion scattered everything and the star is gone. Only the debris cloud remains, full of new elements.']],
  [/^Übergang zum Überriesen/, ['Der Wasserstoff im Kern ist verbraucht. Die Hülle bläht sich in wenigen tausend Jahren auf, fast ohne Helligkeitsänderung.',
    'The core hydrogen is used up. The envelope swells within a few thousand years with almost no change in brightness.']],
  [/Überriese|Wolf-Rayet|Nackter Heliumstern|Veränderlicher/, ['Der Kern verbrennt Helium, darum liegt eine Wasserstoffschale. Außen ein riesiger, leuchtkräftiger Stern, der durch starke Winde Masse verliert.',
    'The core burns helium with a hydrogen shell around it. Outside, a huge, luminous star that loses mass through strong winds.']],
  [/^Kohlenstoffbrennen/, ['Der Kern fusioniert Kohlenstoff, jetzt tragen Neutrinos die Energie davon. Außen merkt man davon fast nichts, nur die Uhr rast.',
    'The core fuses carbon and neutrinos now carry the energy away. Outside you notice almost nothing, but the clock is racing.']],
  [/^Neonbrennen/, ['Gammastrahlen zerschlagen Neonkerne, die Bruchstücke bilden Sauerstoff und Magnesium. Das dauert nur etwa ein Jahr.',
    'Gamma rays break up neon nuclei and the fragments form oxygen and magnesium. It lasts only about a year.']],
  [/^Sauerstoffbrennen/, ['Sauerstoff verschmilzt zu Silizium und Schwefel, in wenigen Monaten. Der Kern bekommt eine Schale nach der anderen, wie eine Zwiebel.',
    'Oxygen fuses to silicon and sulphur within months. The core gains one shell after another, like an onion.']],
  [/^Siliziumbrennen/, ['In einem Tag wird Silizium zu Eisen. Eisen liefert keine Fusionsenergie mehr, der Eisenkern wächst ohne Energiequelle.',
    'Within a day silicon becomes iron. Iron yields no fusion energy, so the iron core grows with no power source.']],
  [/^Kernkollaps/, ['Der Eisenkern wird zu schwer und stürzt in einer Zehntelsekunde auf Neutronenstern-Größe zusammen. Außen sieht man noch nichts.',
    'The iron core becomes too heavy and collapses to neutron-star size in a tenth of a second. Outside, nothing is visible yet.']],
  [/^Paarinstabilität$/, ['Gammaphotonen werden zu Elektron-Positron-Paaren, dem Kern fehlt Strahlungsdruck. Er sackt zusammen und der Sauerstoff zündet explosiv.',
    'Gamma photons turn into electron-positron pairs and the core loses radiation pressure. It sags and the oxygen ignites explosively.']],
  [/^Direkter Kollaps/, ['Der Kern ist so schwer, dass nichts ihn aufhält. Er fällt ohne Explosion in ein Schwarzes Loch, der Stern verschwindet.',
    'The core is so heavy that nothing can stop it. It falls into a black hole without an explosion and the star vanishes.']],
  [/^Gescheiterte Supernova/, ['Die Stoßwelle bleibt stecken, die Neutrinos beleben sie nicht wieder. Der Stern fällt fast ganz in sich zusammen, nur ein schwaches Aufleuchten.',
    'The shock stalls and the neutrinos fail to revive it. The star falls almost entirely inward, with only a faint flash.']],
  [/^Pulsierende/, ['Mehrere Ausbrüche schleudern Hülle ab, dann stürzt der Kern ein. Außen flackert der Stern mehrmals auf.',
    'Several outbursts throw off shells, then the core collapses. Outside, the star flares up several times.']],
  [/Supernova/, ['Die Stoßwelle reißt den Stern auf. Der Ausbruch ist für Wochen heller als eine ganze Galaxie, und es entstehen neue Elemente, die das Gas anreichern.',
    'The shock wave tears the star apart. The outburst outshines a whole galaxy for weeks and creates new elements that enrich the gas.']],
  [/^Weißer Zwerg/, ['Nur der Kern ist übrig, erdgroß und extrem dicht. Er trägt sich durch den Druck seiner Elektronen und kühlt über Milliarden Jahre aus.',
    'Only the core is left, Earth-sized and extremely dense. Electron pressure supports it and it cools over billions of years.']],
  [/^Neutronenstern|^Magnetar/, ['Der Kern ist zu Neutronenmaterie zusammengepresst, 24 Kilometer groß. Er dreht sich rasend schnell und sendet Strahlen wie ein Leuchtturm aus.',
    'The core is squeezed into neutron matter just 24 kilometres across. It spins at high speed and sweeps beams across space like a lighthouse.']],
  [/^Schwarzes Loch/, ['Nichts hält den Kollaps auf. Hinter dem Ereignishorizont verschwindet alle Materie, und selbst Licht entkommt nicht.',
    'Nothing stops the collapse. All matter vanishes behind the event horizon and not even light escapes.']],
];

/** Erklärzeile (1–2 Sätze) zu einer Phase, in der Sprache der App. */
export function journeyLine(seg: Segment): string {
  for (const [re, t] of TABLE) if (re.test(seg.name)) return L(t[0], t[1]);
  return L('Der Stern entwickelt sich weiter, innen verändert sich der Kern, außen Größe, Farbe und Helligkeit.', 'The star keeps evolving: the core changes inside, size, colour and brightness change outside.');
}

/** Sekunden, die eine Phase in der Lebensreise sichtbar bleibt (kurze, wichtige Ereignisse bekommen ihre Zeit). */
export function journeyDwell(seg: Segment): number {
  if (seg.look === 'Supernova') return 9;
  if (seg.event) return 6.5;
  if (seg.group === 5) return 7;
  return 4.5;
}
