// Übergabe an das Sternenleben: eine andere Seite (z. B. Sonnensystem → „echter Stern“) legt hier einen Stern ab,
// die Seite Sternenleben holt ihn beim Öffnen einmal ab. Bewusst nur im Speicher, nicht in den Einstellungen.
export interface StarPreset {
  /** Anfangsmasse in Sonnenmassen */
  m: number;
  /** Metallizität Z (Sonne ≈ 0,014); fehlt → Wert der Seite bleibt */
  z?: number;
  /** Lebensfortschritt 0…1, an dem die Seite starten soll; fehlt → üblicher Startpunkt */
  prog?: number;
  /** Anzeigename, z. B. „Beteigeuze“ */
  name?: string;
  /** Kurzer Hinweis unter dem Namen, z. B. Spektraltyp und Entfernung */
  note?: string;
}

let pending: StarPreset | null = null;

export function setStarPreset(p: StarPreset) { pending = p; }

/** Holt die Vorgabe ab und löscht sie (gilt nur für das nächste Öffnen). */
export function takeStarPreset(): StarPreset | null {
  const p = pending;
  pending = null;
  return p;
}
