// Echte Vergleichssterne im HR-Diagramm (Ehrlichkeits-Anzeige): gemessene Werte, grob gerundet.
// Quellen sinngemäß: Hipparcos/Gaia-Parallaxen, Standardwerte aus Sternkatalogen und Übersichtsarbeiten; Unsicherheit je nach Stern 5–30 %,
// bei Riesen (Beteigeuze, Antares) deutlich mehr.
import { hrX, hrY } from './hrplot';
import { blackbody } from './model';

export interface RefStar { name: string; T: number; L: number }
export const REF_STARS: RefStar[] = [
  { name: 'Sonne', T: 5772, L: 1 },
  { name: 'Sirius A', T: 9900, L: 25 },
  { name: 'Wega', T: 9600, L: 40 },
  { name: 'Prokyon', T: 6500, L: 7 },
  { name: 'Altair', T: 7700, L: 11 },
  { name: 'Arktur', T: 4300, L: 170 },
  { name: 'Aldebaran', T: 3900, L: 440 },
  { name: 'Beteigeuze', T: 3600, L: 1e5 },
  { name: 'Antares', T: 3700, L: 7.5e4 },
  { name: 'Rigel', T: 12100, L: 1.2e5 },
  { name: 'Proxima', T: 3000, L: 0.0017 },
  { name: 'Barnards Stern', T: 3250, L: 0.0035 },
  { name: 'Sirius B', T: 25200, L: 0.056 },
];

/** Ein-/Ausschalter (gilt für Spur und Sternhaufen; gemerkt, solange die App läuft). */
export const refState = { on: true };

export function drawRefStars(g: CanvasRenderingContext2D, w: number, hh: number) {
  if (!refState.on) return;
  g.font = '9.5px ui-monospace, monospace';
  for (const s of REF_STARS) {
    const x = hrX(s.T, w), y = hrY(s.L, hh);
    const [r, gg, b] = blackbody(s.T);
    g.fillStyle = `rgb(${r * 255 | 0},${gg * 255 | 0},${b * 255 | 0})`;
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, y - 4.5); g.lineTo(x + 4.5, y); g.lineTo(x, y + 4.5); g.lineTo(x - 4.5, y); g.closePath(); g.fill(); g.stroke();
    const tw = g.measureText(s.name).width, left = x + 7 + tw > w - 2;
    g.fillStyle = 'rgba(255,255,255,.78)';
    g.fillText(s.name, left ? x - 7 - tw : x + 7, y + 3);
  }
}
