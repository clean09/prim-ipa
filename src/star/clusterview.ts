// Ansicht „Sternhaufen“ im HR-Reiter: 300 Sterne gleichen Alters, Altersregler (logarithmisch), Zähler und Abknickpunkt.
import { F, L } from '../core/i18n';
import { fitCanvas, h } from '../ui/dom';
import { AGE_MAX, AGE_MIN, CL_N, Cluster, ClResult } from './cluster';
import { drawHrGrid, hrX, hrY } from './hrplot';
import { blackbody } from './model';
import { drawRefStars } from './refstars';

let shared: Cluster | null = null;       // Modelle nur einmal anlegen (teuer), danach nur noch auswerten
let lastLog = 9;                         // 1 Mrd. Jahre

const ageText = (y: number) =>
  y >= 1e9 ? `${F(y / 1e9, y >= 1e10 ? 1 : 2)} ${L('Mrd. Jahre', 'billion years')}` : `${F(y / 1e6, y >= 1e8 ? 0 : 1)} ${L('Mio. Jahre', 'million years')}`;

export function buildCluster() {
  const canvas = h('canvas', { class: 'vis', style: { height: '260px' } });
  const ageOut = h('div', { class: 'sl-cl-age' });
  const turn = h('div', { class: 'sl-cl-turn' });
  const counts = h('div', { class: 'sl-cl-counts' });
  const slider = h('input', { type: 'range', class: 'sl-range', min: String(Math.log10(AGE_MIN)), max: String(Math.log10(AGE_MAX)), step: '0.005', value: String(lastLog),
    'aria-label': L('Alter des Sternhaufens', 'Cluster age') });
  const ends = h('div', { class: 'sl-cl-ends mono' }, h('span', null, L('1 Mio. J.', '1 M yr')), h('span', null, L('13 Mrd. J.', '13 bn yr')));
  const note = h('p', { class: 'muted small' }, L(
    `${CL_N} Sterne gleichen Alters, Massen nach Salpeter (0,1 bis 60 M☉, fester Zufall). Alter zählt ab Beginn der Hauptreihe. Die Raute markiert den Abknickpunkt: Sterne dieser Masse verlassen jetzt die Hauptreihe. In einem so kleinen Haufen gibt es kaum sehr massereiche Sterne, die Raute läuft also auch ohne Stern darüber weiter nach unten. Die Auswertung ist die des Sternmodells (Näherung).`,
    `${CL_N} stars of the same age, masses following Salpeter (0.1 to 60 M☉, fixed random seed). Age counts from the start of the main sequence. The diamond marks the turn-off: stars of this mass are leaving the main sequence right now. A cluster this small has hardly any very massive stars, so the diamond keeps sliding down even with no star above it. The evaluation uses the star model (an approximation).`));
  const el = h('div', { class: 'sl-cl' }, canvas, h('div', { class: 'sl-cl-head' }, ageOut, turn), counts, slider, ends, note);

  let alive = true, res: ClResult | null = null, raf = 0;
  const evalNow = () => {
    if (!shared) return;
    lastLog = Number(slider.value);
    const age = 10 ** lastLog;
    res = shared.eval(age);
    ageOut.textContent = ageText(age);
    turn.textContent = L('Abknickpunkt ', 'Turn-off ') + (res.turnoff <= 0 ? L('noch nicht erreicht', 'not reached yet') : res.turnoff >= 59.5 ? '≥ 60 M☉' : `≈ ${F(res.turnoff, res.turnoff < 10 ? 2 : 1)} M☉`);
    counts.innerHTML = '';
    const c = res.counts;
    for (const [n, v, col] of [[L('lebend', 'alive'), c.live, '#ffd25a'], [L('Weiße Zwerge', 'White dwarfs'), c.wd, '#bcd2ff'], [L('Neutronensterne', 'Neutron stars'), c.ns, '#b07cff'],
      [L('Schwarze Löcher', 'Black holes'), c.bh, '#8a8fa8']] as [string, number, string][])
      counts.append(h('span', { class: 'badge' }, h('b', { style: { background: col } }), `${n} ${v}`));
    if (c.none) counts.append(h('span', { class: 'badge' }, `${L('explodiert', 'exploded')} ${c.none}`));
  };
  const draw = () => {
    const [g, w, hh] = fitCanvas(canvas);
    drawHrGrid(g, w, hh);
    drawRefStars(g, w, hh);
    if (!res) { g.fillStyle = 'rgba(255,255,255,.6)'; g.font = '13px system-ui, sans-serif'; g.fillText(L('Berechne Sternhaufen …', 'Computing cluster …'), 40, hh / 2); return; }
    for (const s of res.stars) {
      const x = hrX(s.T, w), y = hrY(s.L, hh);
      if (s.kind === 'live') { const [r, gg, b] = blackbody(s.T); g.fillStyle = `rgb(${Math.max(40, r * 255) | 0},${Math.max(40, gg * 255) | 0},${Math.max(40, b * 255) | 0})`; g.beginPath(); g.arc(x, y, 2.6, 0, 7); g.fill(); }
      else { g.fillStyle = s.kind === 'wd' ? 'rgba(190,210,255,.5)' : 'rgba(176,124,255,.5)'; g.beginPath(); g.arc(x, y, 2, 0, 7); g.fill(); }
    }
    if (res.turnoff > 0) {
      const x = hrX(res.toT, w), y = hrY(res.toL, hh);
      g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y - 7); g.lineTo(x + 7, y); g.lineTo(x, y + 7); g.lineTo(x - 7, y); g.closePath(); g.stroke();
    }
  };
  const update = () => { evalNow(); draw(); };
  slider.addEventListener('input', () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (alive) update(); }); });

  draw();
  if (shared) update();
  else setTimeout(() => { if (!alive) return; shared = new Cluster(); update(); }, 40);     // erst nach dem ersten Bild: Aufbau dauert einen Moment

  return {
    el, redraw: () => { if (alive) draw(); },
    dispose: () => { alive = false; if (raf) cancelAnimationFrame(raf); },
  };
}
