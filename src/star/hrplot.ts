// Gemeinsame Achsen des Hertzsprung-Russell-Diagramms (Spur des Sterns, echte Sterne, Sternhaufen).
// x: Temperatur logarithmisch, heiß links (50 000 … 1500 K); y: Leuchtkraft logarithmisch (10⁻⁵ … 10⁷ L☉).
export const hrX = (T: number, w: number) =>
  ((Math.log10(50000) - Math.log10(Math.min(50000, Math.max(T, 1500)))) / (Math.log10(50000) - Math.log10(1500))) * (w - 40) + 30;
export const hrY = (Lx: number, hh: number) => hh - 22 - ((Math.log10(Math.min(1e7, Math.max(Lx, 1e-5))) + 5) / 12) * (hh - 34);

/** Gitter, Beschriftung und gestrichelte Hauptreihe (Referenz) zeichnen. */
export function drawHrGrid(g: CanvasRenderingContext2D, w: number, hh: number) {
  g.clearRect(0, 0, w, hh);
  g.strokeStyle = 'rgba(255,255,255,.07)'; g.fillStyle = 'rgba(255,255,255,.4)'; g.font = '10px ui-monospace, monospace';
  g.lineWidth = 1;
  for (const T of [40000, 20000, 10000, 6000, 4000, 2500]) { const x = hrX(T, w); g.beginPath(); g.moveTo(x, 8); g.lineTo(x, hh - 22); g.stroke(); g.fillText(`${T / 1000}k`, x - 8, hh - 8); }
  for (let e = -4; e <= 6; e += 2) { const y = hrY(10 ** e, hh); g.beginPath(); g.moveTo(30, y); g.lineTo(w, y); g.stroke(); g.fillText(`10${e}`.replace('10-', '10⁻').replace(/\d$/, d => d), 2, y + 3); }
  g.strokeStyle = 'rgba(255,255,255,.18)'; g.setLineDash([3, 4]); g.beginPath();
  for (let m = 0.1; m <= 100; m *= 1.15) {
    const Lx = m < 0.43 ? 0.034 * (m / 0.43) ** 3 : m < 2 ? m ** 4 : m < 20 ? 1.4 * m ** 3.5 : 1.4 * 20 ** 3.5 * (m / 20) ** 2;
    const R = m < 1 ? m ** 0.8 : m ** 0.57; const T = 5772 * (Lx / (R * R)) ** 0.25;
    const x = hrX(T, w), y = hrY(Lx, hh); m === 0.1 ? g.moveTo(x, y) : g.lineTo(x, y);
  }
  g.stroke(); g.setLineDash([]);
}
