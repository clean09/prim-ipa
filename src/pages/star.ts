// Seite „Sternenleben“ (Port der Desktop-Seite StarLife): Masse wählen, das Leben vorspulen, ins Innere schneiden.
// Innen steuert Außen – Radius, Temperatur, Farbe, Oberfläche und Wind kommen aus dem Modell (star/model.ts).
import { F, L, N, isEn } from '../core/i18n';
import { saveSettings, settings } from '../core/store';
import { h, seg, sheet, fitCanvas } from '../ui/dom';
import { icon } from '../ui/icons';
import { sfx } from '../ui/fx';
import { EL_COLORS, EL_NAMES, StarState, StellarModel, blackbody, fmtYears } from '../star/model';
import { StarView } from '../star/render';
import { activity } from '../star/activity';
import { scramble } from '../ui/motion';
import { go, onHidden } from '../core/nav';
import { takeStarPreset } from '../star/preset';
import { drawHrGrid, hrX, hrY } from '../star/hrplot';
import { drawRefStars, refState } from '../star/refstars';
import { buildCluster } from '../star/clusterview';
import { journeyDwell, journeyLine } from '../star/journey';
import { Yields, yieldsOf } from '../star/yields';
import { StarSound } from '../star/sound';
import '../star/star-extra.css';

const svgIcon = (d: string) => { const s = h('span', { style: { display: 'inline-grid', width: '22px', height: '22px', flex: 'none' } }); s.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`; return s; };
const SPK = '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z"/>';
const ICON_ON = () => svgIcon(SPK + '<path d="M15.5 9a4 4 0 010 6M18 6.5a8 8 0 010 11"/>');
const ICON_OFF = () => svgIcon(SPK + '<path d="M16 9.5l5 5M21 9.5l-5 5"/>');
const ICON_ROUTE = () => svgIcon('<path d="M5 19c4 0 3-7 7-7s3-7 7-7"/><circle cx="5" cy="19" r="1.6"/><circle cx="19" cy="5" r="1.6"/>');
const MASSES = [0.05, 0.3, 1, 2, 5, 8, 15, 25, 40, 90, 200];
const GROUP_COL = ['#6c7aa8', '#ffd25a', '#ff8a3d', '#ff4f6d', '#b07cff', '#58c7ff'];
// Keep the model names stable: journeyLine and the simulation use them as keys.
const phaseNames: Record<string, string> = {
  Molekülwolke: 'Molecular cloud', Protostern: 'Protostar', Hauptreihe: 'Main sequence', Unterriese: 'Subgiant',
  'Roter Riese': 'Red giant', 'Helium-Blitz': 'Helium flash', Horizontalast: 'Horizontal branch', 'Roter Klumpen': 'Red clump',
  'Asymptotischer Riesenast': 'Asymptotic giant branch', 'Planetarischer Nebel': 'Planetary nebula', 'Weißer Zwerg': 'White dwarf',
};
const phaseName = (name: string) => L(name, phaseNames[name] ?? name);

const GROUP_NAME = () => [L('Entstehung', 'Birth'), L('Hauptreihe', 'Main sequence'), L('Riese', 'Giant'), L('Spätes Brennen', 'Late burning'), L('Ende', 'End'), L('Überrest', 'Remnant')];
type Tab = 'phase' | 'inside' | 'hr' | 'end';
let lastTab: Tab = 'phase';
let hrMode: 'trace' | 'cluster' = 'trace';

const sci = (x: number, unit = '') => {
  if (!isFinite(x)) return '–';
  if (x === 0) return '0' + unit;
  const e = Math.floor(Math.log10(Math.abs(x)));
  if (e >= -2 && e < 5) return F(x, x < 10 ? 2 : x < 100 ? 1 : 0) + unit;
  const m = x / 10 ** e;
  const sup = String(e).replace(/-/g, '⁻').replace(/\d/g, d => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+d]);
  return `${F(m, 1)}·10${sup}${unit}`;
};

export function mountStar(root: HTMLElement) {
  const saved = settings().star ?? { m: 1, z: 0.014, rot: 0, comp: 0, sep: 0, cut: false };
  // Vorgabe von einer anderen Seite (z. B. „echter Stern“): gilt nur für dieses Öffnen und wird nicht gespeichert
  const preset = takeStarPreset();
  let presetOn = !!preset;
  let opts = { ...saved };
  if (preset) { opts.m = preset.m; if (preset.z != null) opts.z = preset.z; }
  let model = new StellarModel(opts);
  const presetProg = preset?.prog != null ? Math.min(1, Math.max(0, preset.prog)) : -1;
  let prog = presetProg >= 0 ? presetProg : startProg(model);
  let playing = presetProg < 0;
  let st: StarState = model.at(model.uFromProgress(prog));

  // ---------------------------------------------------------------- Bühne
  const canvas = h('canvas');
  const phaseK = h('div', { class: 'sl-k' });
  const phaseN = h('div', { class: 'sl-name' });
  const ageEl = h('div', { class: 'sl-age' });
  const cutBtn = h('button', { class: 'sl-ib' + (opts.cut ? ' on' : ''), 'aria-label': L('Schnitt', 'Cutaway'), onclick: () => {
    view && (view.cut = !view.cut); opts.cut = !!view?.cut; cutBtn.classList.toggle('on', opts.cut); persist(); sfx.tap();
  } }, icon('cut'));
  const setBtn = h('button', { class: 'sl-ib', 'aria-label': L('Was wäre wenn', 'What if'), onclick: () => openWhatIf() }, icon('settings'));
  const presetEl = h('div', { class: 'sl-preset', style: { display: 'none' } });
  const syncPreset = () => {
    presetEl.innerHTML = '';
    const on = presetOn && !!(preset?.name || preset?.note);
    presetEl.style.display = on ? '' : 'none';
    if (on) presetEl.append(h('b', null, preset?.name ?? ''), preset?.note ? h('span', null, preset.note) : '');
  };
  const soundBtn = h('button', { class: 'sl-ib', 'aria-label': L('Ton', 'Sound'), onclick: () => toggleSound() }, ICON_OFF());
  const stage = h('div', { class: 'sl-stage' }, canvas,
    h('div', { class: 'sl-top' }, h('div', { style: { minWidth: '0' } }, presetEl, phaseK, phaseN, ageEl), h('div', { class: 'sl-btns' }, cutBtn, setBtn, soundBtn)));
  // Lebensreise: Knopf unten links, während der Fahrt eine Erklärkarte (Antippen der Bühne bricht ab)
  const jGo = h('button', { class: 'sl-jgo', onclick: () => startJourney() }, ICON_ROUTE(), L('Lebensreise', 'Life journey'));
  const capK = h('small'), capT = h('span'), capH = h('em', null, L('Antippen zum Beenden', 'Tap to stop'));
  const cap = h('div', { class: 'sl-cap', 'aria-live': 'polite', onclick: () => stopJourney() }, capK, capT, capH);
  const hint = h('div', { class: 'sl-hint' });
  stage.append(jGo, cap, hint);
  // Zeitleiste: Phasen als Abschnitte (Breite ∝ Gewicht), Farbe = Lebensabschnitt
  const bar = h('div', { class: 'sl-bar' });
  const thumb = h('div', { class: 'sl-thumb' });
  const playBtn = h('button', { class: 'sl-play', 'aria-label': 'Play', onclick: () => { stopJourney(); playing = !playing; if (playing && prog >= 0.999) prog = 0; syncPlay(); sfx.tap(); } });
  const timeline = h('div', { class: 'sl-time' }, playBtn, h('div', { class: 'sl-track' }, bar, thumb));
  stage.append(timeline);
  const syncPlay = () => { playBtn.innerHTML = ''; playBtn.append(icon(playing ? 'pause' : 'play')); };
  syncPlay();

  // ---------------------------------------------------------------- Bedienfeld
  const massRow = h('div', { class: 'chips sl-mass' });
  const tiles = h('div', { class: 'tiles' });
  const tabSeg = seg<Tab>([['phase', L('Phase', 'Phase')], ['inside', L('Innen', 'Inside')], ['hr', 'HR'], ['end', L('Ende', 'End')]], lastTab, v => { lastTab = v; renderTab(true); });
  const tabBody = h('div', { class: 'sl-body' });
  const panel = h('div', { class: 'sl-panel' }, massRow, tiles, tabSeg.el, tabBody);
  root.append(h('div', { class: 'sl' }, stage, panel));

  let view: StarView | null = null;
  try { view = new StarView(canvas); view.cut = opts.cut; }
  catch (e: any) { stage.append(h('div', { class: 'card', style: { margin: '70px 16px', position: 'relative' } }, L('Das Sternenleben braucht WebGL2: ', 'Star life needs WebGL2: ') + String(e?.message ?? e))); }

  // Masse-Auswahl
  const renderMass = () => {
    massRow.innerHTML = '';
    for (const m of MASSES) massRow.append(h('button', { class: 'chip' + (Math.abs(m - opts.m) < 1e-6 ? ' on' : ''), onclick: () => { setModel({ m }); } }, `${F(m, m < 1 ? 2 : 0).replace(/,00$/, '')} M☉`));
    if (!MASSES.some(m => Math.abs(m - opts.m) < 1e-6)) massRow.prepend(h('button', { class: 'chip on' }, `${F(opts.m, 2)} M☉`));
  };

  function setModel(o: Partial<typeof opts>) {
    stopJourney();
    if ('m' in o || 'z' in o) { presetOn = false; syncPreset(); }
    opts = { ...opts, ...o };
    model = new StellarModel(opts);
    prog = startProg(model);
    playing = true; syncPlay();
    persist();
    renderMass(); buildBar(); lastSeg = -1; shownSeg = -1; hrCache = null; yCache = null;
    sfx.tap();
  }
  function persist() { saveSettings({ star: presetOn ? { ...opts, m: saved.m, z: saved.z } : opts }); }

  function buildBar() {
    bar.innerHTML = '';
    const tot = model.totalWeight;
    model.segs.forEach((s, k) => bar.append(h('i', { style: { flex: String(s.weight / tot), background: GROUP_COL[s.group] }, title: phaseName(s.name), 'data-k': String(k) })));
  }

  // Zeitleiste ziehen
  const track = timeline.querySelector('.sl-track') as HTMLElement;
  let dragging = false;
  const scrub = (e: PointerEvent) => {
    const r = track.getBoundingClientRect();
    prog = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
  };
  track.addEventListener('pointerdown', e => { stopJourney(); dragging = true; playing = false; syncPlay(); track.setPointerCapture(e.pointerId); scrub(e); });
  track.addEventListener('pointermove', e => { if (dragging) scrub(e); });
  track.addEventListener('pointerup', () => { dragging = false; });
  track.addEventListener('pointercancel', () => { dragging = false; });

  // Stern drehen (wischen)
  let px = -1, py = 0;
  canvas.addEventListener('pointerdown', e => { stopJourney(); px = e.clientX; py = e.clientY; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (px < 0 || !view) return;
    view.yaw -= (e.clientX - px) * 0.008; view.pitch = Math.max(-1.3, Math.min(1.3, view.pitch + (e.clientY - py) * 0.008));
    px = e.clientX; py = e.clientY;
  });
  canvas.addEventListener('pointerup', () => { px = -1; });

  // ---------------------------------------------------------------- Kennzahlen + Tabs
  const tileEls: Record<string, HTMLElement> = {};
  const mkTiles = () => {
    tiles.innerHTML = '';
    for (const [k, t] of [['R', L('Radius', 'Radius')], ['T', L('Oberfläche', 'Surface')], ['L', L('Leuchtkraft', 'Luminosity')], ['M', L('Masse', 'Mass')]] as const) {
      const v = h('div', { class: 'v' }, '–');
      tileEls[k] = v;
      tiles.append(h('div', { class: 'tile' }, h('div', { class: 't' }, t), v));
    }
  };
  mkTiles();
  const updTiles = () => {
    const R = st.R, sk = model.segs[st.seg].look;
    tileEls.R.textContent = sk === 'Nothing' ? '–' : R < 0.01 ? `${N(R * 695700)} km` : `${sci(R)} R☉`;
    tileEls.T.textContent = sk === 'BlackHole' || sk === 'Nothing' ? '–' : `${N(st.T)} K`;
    tileEls.L.textContent = sk === 'BlackHole' || sk === 'Nothing' ? '–' : `${sci(st.L)} L☉`;
    tileEls.M.textContent = `${F(st.M, st.M < 10 ? 2 : 1)} M☉`;
    const [r, g, b] = blackbody(st.T);
    tileEls.T.style.color = `rgb(${r * 255 | 0},${g * 255 | 0},${b * 255 | 0})`;
  };

  let lastSeg = -1;
  let hrCanvas: HTMLCanvasElement | null = null;
  let hrCache: { pts: [number, number, number][]; } | null = null;
  let tabT = 0;
  // Oberfläche und Umgebung: Werte aus activity.ts (dieselben, die der Renderer zeichnet), halbsekündlich nachgeführt
  let actEl: HTMLElement | null = null, actT = 0;
  const level = (x: number) => x < 0.04 ? L('keine', 'none') : x < 0.25 ? L('schwach', 'weak') : x < 0.55 ? L('mäßig', 'moderate') : x < 0.85 ? L('stark', 'strong') : L('sehr stark', 'very strong');
  function fillAct() {
    if (!actEl) return;
    const a = activity(model, st);
    actEl.innerHTML = '';
    const lk = model.segs[st.seg].look;
    if (!(lk === 'Star' || lk === 'Flash' || lk === 'Nebula' || lk === 'Proto' || lk === 'BrownDwarf')) return;
    const kv = h('dl', { class: 'kv' });
    const row = (k: string, v: string) => kv.append(h('dt', null, k), h('dd', null, v));
    row(L('Konvektion', 'Convection'), a.bands ? L('Wolkenbänder, voll durchmischt', 'cloud bands, fully mixed')
      : a.conv > 0.5 ? `${L('brodelnde Hülle', 'boiling envelope')} · ≈ ${N(Math.max(6, a.cells))} ${L('Zellen am Umfang', 'cells around')}`
      : a.conv > 0.05 ? L('nur dünne Schicht', 'thin layer only') : L('keine – ruhige Strahlungshülle', 'none – calm radiative envelope'));
    row(L('Magnetfeld', 'Magnetic field'), level(a.dynamo) + (a.conv < 0.05 ? L(' (kein Dynamo ohne Konvektion)', ' (no dynamo without convection)') : ''));
    row(L('Flecken', 'Spots'), level(a.spots));
    row(L('Flares und Stürme', 'Flares and storms'), level(Math.max(a.flares, a.storms)));
    row(L('Korona', 'Corona'), a.coronaT > 0 ? `≈ ${F(a.coronaT / 1e6, 1)} ${L('Mio. K', 'million K')}` : L('keine heiße Korona', 'no hot corona'));
    if (a.mdot > 0) {
      const kind = { none: '', solar: L('magnetischer Wind', 'magnetic wind'), cool: L('kühler Riesenwind', 'cool giant wind'), dust: L('staubiger Riesenwind', 'dusty giant wind'), line: L('vom Licht getrieben', 'driven by light'), wr: L('dichter Wolf-Rayet-Wind', 'dense Wolf-Rayet wind') }[a.windKind];
      row(L('Massenverlust', 'Mass loss'), `${sci(a.mdot)} M☉/${L('Jahr', 'yr')}${kind ? ' · ' + kind : ''}`);
      row(L('Windtempo', 'Wind speed'), `≈ ${N(a.vWind)} km/s`);
    }
    if (a.rotDays > 0) row(L('Rotation', 'Rotation'), a.rotDays < 2 ? `≈ ${F(a.rotDays * 24, 0)} h` : a.rotDays > 730 ? `≈ ${F(a.rotDays / 365.25, 0)} ${L('Jahre', 'years')}` : `≈ ${F(a.rotDays, 0)} ${L('Tage', 'days')}`);
    const extra = [a.oblate > 0.03 ? L('abgeplattet, Pole heller', 'flattened, poles brighter') : '', a.disk > 0.05 ? L('Gasscheibe (Be-Stern)', 'gas disc (Be star)') : '',
      a.bump > 0.01 ? L('Riesenzellen beulen den Rand aus', 'giant cells deform the limb') : '', a.dust > 0.05 ? L('Staubschalen im Wind', 'dust shells in the wind') : ''].filter(Boolean);
    if (extra.length) row(L('Besonderes', 'Special'), extra.join(' · '));
    actEl.append(h('h3', { class: 'lbl', style: { margin: '16px 0 6px' } }, L('Oberfläche und Umgebung', 'Surface and surroundings')), kv,
      h('p', { class: 'muted small', style: { marginTop: '6px' } }, L('Abgeleitet aus Temperatur, Radius, Masse, Leuchtkraft, Alter und Rotation. Richtwerte, keine Messung.', 'Derived from temperature, radius, mass, luminosity, age and rotation. Guide values, not measurements.')));
  }

  function renderTab(force = false) {
    if (lastTab === 'phase' && actEl && !force && st.seg === lastSeg && performance.now() - actT > 500) { actT = performance.now(); fillAct(); }
    if (!force && st.seg === lastSeg && lastTab !== 'hr' && lastTab !== 'inside') return;
    // HR/Innen laufend nachführen, aber nicht in jedem Bild (DOM/2D-Zeichnen)
    const now = performance.now();
    if (!force && st.seg === lastSeg && now - tabT < 150) return;
    tabT = now;
    const s = model.segs[st.seg];
    if (lastTab === 'hr') {
      if (force || !tabBody.querySelector('.sl-hrhead')) buildHr();
      if (hrMode === 'trace') drawHR();
      lastSeg = st.seg;
      return;
    }
    if (lastTab === 'inside') {
      if (force || st.seg !== lastSeg || !tabBody.querySelector('.sl-onion')) {
        tabBody.innerHTML = '';
        tabBody.append(
          h('div', { class: 'sl-onion' }),
          h('h3', { class: 'lbl', style: { margin: '14px 0 6px' } }, L('Kern: Zusammensetzung', 'Core: composition')),
          h('div', { class: 'sl-comp' }), h('div', { class: 'sl-legend' }),
          h('dl', { class: 'kv sl-core' }),
          h('h3', { class: 'lbl', style: { margin: '14px 0 6px' } }, L('Reaktionen', 'Reactions')),
          h('div', { class: 'sl-rx mono' }, s.reactions.length ? s.reactions.map(r => h('div', null, r)) : '–'),
          h('p', { class: 'muted small', style: { marginTop: '10px' } }, L('Tipp: Schnitt-Knopf oben rechts zeigt die Schalen im Stern.', 'Tip: the cut button at the top right shows the shells inside the star.')));
      }
      const on = tabBody.querySelector('.sl-onion') as HTMLElement;
      on.innerHTML = '';
      let prev = 0;
      for (const sh of st.onion) {
        on.append(h('div', { class: 'sl-shell' + (sh.burning ? ' burn' : '') },
          h('span', { class: 'dot', style: { background: EL_COLORS[sh.main] } }),
          h('span', { class: 'nm' }, sh.label), h('span', { class: 'bar' }, h('i', { style: { width: `${Math.max(2, (sh.massFrac - prev) * 100)}%`, background: EL_COLORS[sh.main] } })),
          h('span', { class: 'pc' }, `${F((sh.massFrac - prev) * 100, 0)} %`)));
        prev = sh.massFrac;
      }
      if (!st.onion.length) on.append(h('div', { class: 'muted small' }, L('Keine Schichtung (kein Stern im Gleichgewicht).', 'No layering (no star in equilibrium).')));
      const comp = tabBody.querySelector('.sl-comp') as HTMLElement, leg = tabBody.querySelector('.sl-legend') as HTMLElement;
      comp.innerHTML = ''; leg.innerHTML = '';
      st.core.forEach((x, i) => {
        if (x < 0.004) return;
        comp.append(h('i', { style: { flex: String(x), background: EL_COLORS[i] } }));
        leg.append(h('span', null, h('b', { style: { background: EL_COLORS[i] } }), `${EL_NAMES[i]} ${F(x * 100, x < 0.1 ? 1 : 0)} %`));
      });
      const kv = tabBody.querySelector('.sl-core') as HTMLElement;
      kv.innerHTML = '';
      kv.append(h('dt', null, L('Kern-T', 'Core T')), h('dd', null, `${sci(st.Tc)} K`), h('dt', null, L('Dichte', 'Density')), h('dd', null, `${sci(st.Rho)} g/cm³`),
        h('dt', null, L('Im Kern', 'Core')), h('dd', null, s.core || '–'), s.shellBurn ? h('dt', null, L('Schale', 'Shell')) : '', s.shellBurn ? h('dd', null, s.shellBurn) : '');
      lastSeg = st.seg;
      return;
    }
    if (!force && st.seg === lastSeg) return;
    lastSeg = st.seg;
    tabBody.innerHTML = ''; actEl = null;
    if (lastTab === 'phase') {
      actEl = h('div', { class: 'sl-act' }); fillAct();
      tabBody.append(h('p', { class: 'sl-text' }, s.text || '–'),
        h('div', { class: 'row', style: { flexWrap: 'wrap', gap: '6px' } },
          h('span', { class: 'badge', style: { color: GROUP_COL[s.group], borderColor: GROUP_COL[s.group] } }, GROUP_NAME()[s.group]),
          h('span', { class: 'badge' }, `${L('Dauer', 'Duration')} ≈ ${fmtYears(s.years)}`)),
        actEl,
        isEn() && !phaseNames[s.name] ? h('p', { class: 'muted small', style: { marginTop: '8px' } }, 'This phase description is in German.') : '',
        s.look === 'BlackHole' ? bhButton() : '');
    } else {
      tabBody.append(
        h('div', { class: 'hero', style: { '--tint': '#ff7a3d' } as any }, h('div', { class: 'lbl' }, L('Ende dieses Sterns', 'End of this star')),
          h('div', { class: 'big', style: { fontSize: '26px', marginTop: '6px' } }, model.endingShort),
          h('p', { class: 'sub small', style: { marginTop: '8px' } }, model.ending)),
        h('dl', { class: 'kv' },
          h('dt', null, L('Lebensdauer', 'Lifetime')), h('dd', null, fmtYears(model.segs.filter(x => x.group < 5).reduce((a, x) => a + x.years, 0))),
          h('dt', null, L('Überrest', 'Remnant')), h('dd', null, model.remnant || '–'),
          model.snType ? h('dt', null, 'Supernova') : null, model.snType ? h('dd', null, `Typ ${model.snType}`) : null,
          h('dt', null, L('Phasen', 'Phases')), h('dd', null, String(model.segs.length))),
        yieldsBlock(),
        model.segs[model.segs.length - 1].look === 'BlackHole' ? bhButton() : '',
        h('div', { class: 'sl-phases' }, model.segs.map((x, k) => h('button', { class: 'sl-ph' + (k === st.seg ? ' on' : ''), onclick: () => { stopJourney(); prog = model.progressFromU(k + 0.02); playing = false; syncPlay(); } },
          h('i', { style: { background: GROUP_COL[x.group] } }), h('span', null, phaseName(x.name)), h('small', null, fmtYears(x.years))))));
    }
  }

  // ---------------------------------------------------------------- Elementbilanz + Sprung ins Schwarze Loch
  let yCache: Yields | null = null;
  function yieldsBlock() {
    yCache ??= yieldsOf(model);
    const y = yCache, max = Math.max(y.m0, 1e-9);
    const fm = (v: number) => v >= 10 ? F(v, 1) : v >= 0.1 ? F(v, 2) : v >= 0.001 ? F(v, 3) : L('<0,001', '<0.001');
    const rows: HTMLElement[] = [];
    y.ej.forEach((v, i) => {
      if (v < 0.0005) return;
      rows.push(h('div', { class: 'sl-y' }, h('span', { style: { color: EL_COLORS[i] } }, EL_NAMES[i]),
        h('span', { class: 'bar' }, h('i', { style: { width: `${Math.max(1.5, v / max * 100)}%`, background: EL_COLORS[i] } })), h('span', { class: 'v' }, `${fm(v)} M☉`)));
    });
    if (y.rem > 0) rows.push(h('div', { class: 'sl-y' }, h('span', { style: { color: 'var(--sub)' } }, L('Rest', 'Rem.')),
      h('span', { class: 'bar' }, h('i', { style: { width: `${Math.max(1.5, y.rem / max * 100)}%`, background: '#8a8fa8' } })), h('span', { class: 'v' }, `${fm(y.rem)} M☉`)));
    const how = y.method === 'none' ? L('Dieser Körper stößt praktisch nichts aus.', 'This object ejects practically nothing.')
      : y.method === 'wind' ? L('Hülle als Wind und Planetarischer Nebel.', 'Envelope as wind and planetary nebula.')
        : y.method === 'ia' ? L('Wind des Vorläufers plus der vollständig zerrissene Weiße Zwerg.', 'Wind of the progenitor plus the completely disrupted white dwarf.')
          : y.method === 'pisn' ? L('Der ganze Stern wird ausgestoßen, viel davon als Eisen-Gruppe und Silizium.', 'The whole star is ejected, much of it iron-group elements and silicon.')
            : L('Wind plus Supernova: Schalen von außen nach innen, der Überrest behält den Kern.', 'Wind plus supernova: shells outside in, the remnant keeps the core.');
    return h('div', { style: { marginTop: '16px' } },
      h('h3', { class: 'lbl', style: { margin: '0 0 4px' } }, L('Was der Stern zurückgibt', 'What the star gives back')),
      h('div', { class: 'sl-yl' }, rows),
      h('p', { class: 'muted small', style: { marginTop: '8px' } }, `${how} ` + L(
        `Grobe Schätzung aus Anfangsmasse, Überrest und Schalenaufbau (bei Metallen etwa Faktor 2); ohne Elemente jenseits von Eisen. Summe: ${F(y.ej.reduce((a, b) => a + b, 0), 2)} + ${F(y.rem, 2)} = ${F(y.m0, 2)} M☉.`,
        `Rough estimate from initial mass, remnant and shell structure (about a factor of 2 for metals); no elements beyond iron. Sum: ${F(y.ej.reduce((a, b) => a + b, 0), 2)} + ${F(y.rem, 2)} = ${F(y.m0, 2)} M☉.`)));
  }
  function bhButton() {
    return h('button', { class: 'btn primary sl-bhgo', onclick: () => { stopJourney(); go('bh'); } }, icon('bh'), L('In die Singularität', 'Into the singularity'));
  }

  // ---------------------------------------------------------------- Lebensreise
  let journey = false, jU = 0, jSeg = -1;
  function startJourney() {
    if (journey) return;
    journey = true; jU = 0; jSeg = -1; playing = false; syncPlay();
    jGo.style.display = 'none'; cap.classList.add('on');
    sfx.start();
  }
  function stopJourney() {
    if (!journey) return;
    journey = false; jSeg = -1;
    cap.classList.remove('on'); jGo.style.display = '';
  }
  function stepJourney(dt: number) {
    const n = model.segs.length;
    jU += dt / journeyDwell(model.segs[Math.min(n - 1, Math.floor(jU))]);
    if (jU >= n) { jU = n - 1e-4; prog = model.progressFromU(jU); stopJourney(); return; }   // Ende: stehen bleiben
    prog = model.progressFromU(jU);
    const k = Math.floor(jU);
    if (k !== jSeg) {
      jSeg = k;
      const s = model.segs[k];
      capK.textContent = `${String(k + 1).padStart(2, '0')} / ${String(n).padStart(2, '0')} · ${phaseName(s.name)}`;
      capT.textContent = journeyLine(s);
    }
  }

  // ---------------------------------------------------------------- Ton
  const snd = new StarSound();
  let hintT = 0;
  function showHint(t: string) { hint.textContent = t; hint.classList.add('on'); clearTimeout(hintT); hintT = window.setTimeout(() => hint.classList.remove('on'), 2600); }
  function toggleSound() {
    if (snd.on) snd.dispose();
    else if (!snd.enable()) showHint(settings().sound ? L('Ton lässt sich nicht starten.', 'Sound could not be started.') : L('Ton ist in den Einstellungen ausgeschaltet.', 'Sound is switched off in the settings.'));
    syncSound(); sfx.tap();
  }
  let soundShown: boolean | null = null;
  function syncSound() {
    if (soundShown === snd.on) return;
    soundShown = snd.on;
    soundBtn.classList.toggle('on', snd.on); soundBtn.setAttribute('aria-pressed', String(snd.on));
    soundBtn.innerHTML = ''; soundBtn.append(snd.on ? ICON_ON() : ICON_OFF());
  }
  const offHidden = onHidden(() => { snd.dispose(); syncSound(); });

  // ---------------------------------------------------------------- HR-Diagramm
  let clusterV: ReturnType<typeof buildCluster> | null = null;
  function buildHr() {
    clusterV?.dispose(); clusterV = null;
    tabBody.innerHTML = '';
    const modeSeg = seg<'trace' | 'cluster'>([['trace', L('Dieser Stern', 'This star')], ['cluster', L('Sternhaufen', 'Cluster')]], hrMode, v => { hrMode = v; sfx.tap(); buildHr(); });
    const refChip = h('button', { class: 'chip' + (refState.on ? ' on' : ''), 'aria-pressed': String(refState.on), onclick: () => {
      refState.on = !refState.on; refChip.classList.toggle('on', refState.on); refChip.setAttribute('aria-pressed', String(refState.on)); sfx.tap();
      if (hrMode === 'trace') drawHR(); else clusterV?.redraw();
    } }, L('Echte Sterne', 'Real stars'));
    tabBody.append(h('div', { class: 'sl-hrhead' }, modeSeg.el, refChip));
    if (hrMode === 'cluster') {
      clusterV = buildCluster();
      tabBody.append(clusterV.el);
    } else {
      hrCanvas = h('canvas', { class: 'vis', style: { height: '260px' } });
      hrCanvas.addEventListener('pointerdown', e => hrTap(e));
      tabBody.append(hrCanvas, h('p', { class: 'muted small' }, L('Hertzsprung-Russell-Diagramm: links heiß, rechts kühl, oben hell. Antippen springt zu diesem Zeitpunkt.',
        'Hertzsprung–Russell diagram: hot on the left, cool on the right, bright at the top. Tap to jump to that moment.')));
    }
    tabBody.append(h('p', { class: 'muted small' }, refState.on
      ? L('Ehrlich gesagt: Die farbige Spur ist eine Näherung des Modells. Die Rauten sind gemessene Sterne (Literaturwerte, grob gerundet).',
        'To be clear: the coloured track is the model’s approximation. The diamonds are measured stars (literature values, roughly rounded).')
      : L('Ehrlich gesagt: Die Darstellung kommt aus einem vereinfachten Modell. Mit „Echte Sterne“ siehst du gemessene Sterne zum Vergleich.',
        'To be clear: this view comes from a simplified model. “Real stars” shows measured stars for comparison.')));
  }
  function hrPoints() {
    if (hrCache) return hrCache.pts;
    const pts: [number, number, number][] = [];
    const n = model.segs.length;
    for (let i = 0; i <= 900; i++) {
      const u = (i / 900) * n;
      const k = Math.min(n - 1, Math.floor(u));
      const lk = model.segs[k].look;
      if (lk === 'Cloud' || lk === 'Nothing' || lk === 'BlackHole' || lk === 'Supernova') continue;
      const s = model.at(u);
      pts.push([s.T, s.L, u]);
    }
    hrCache = { pts };
    return pts;
  }
  function drawHR() {
    if (!hrCanvas) return;
    const [g, w, hh] = fitCanvas(hrCanvas);
    drawHrGrid(g, w, hh);
    drawRefStars(g, w, hh);
    const pts = hrPoints();
    g.lineWidth = 2;
    for (let i = 1; i < pts.length; i++) {
      const [T0, L0, u0] = pts[i - 1], [T1, L1, u1] = pts[i];
      if (u1 - u0 > 0.2) continue;
      const [r, gg, b] = blackbody(T1);
      g.strokeStyle = `rgba(${r * 255 | 0},${gg * 255 | 0},${b * 255 | 0},${u1 <= model.uFromProgress(prog) ? 1 : 0.3})`;
      g.beginPath(); g.moveTo(hrX(T0, w), hrY(L0, hh)); g.lineTo(hrX(T1, w), hrY(L1, hh)); g.stroke();
    }
    const lk = model.segs[st.seg].look;
    if (lk !== 'Cloud' && lk !== 'Nothing' && lk !== 'BlackHole') {
      const x = hrX(st.T, w), y = hrY(st.L, hh);
      const [r, gg, b] = blackbody(st.T);
      const gr = g.createRadialGradient(x, y, 0, x, y, 16); gr.addColorStop(0, `rgba(${r * 255 | 0},${gg * 255 | 0},${b * 255 | 0},.8)`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x - 16, y - 16, 32, 32);
      g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fill();
    }
    // Sonne heute (bei „Echte Sterne“ übernimmt die Raute)
    if (refState.on) return;
    g.strokeStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.arc(hrX(5772, w), hrY(1, hh), 4, 0, 7); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.5)'; g.fillText('☉', hrX(5772, w) + 6, hrY(1, hh) - 5);
  }
  function hrTap(e: PointerEvent) {
    if (!hrCanvas) return;
    const r = hrCanvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    let best = 1e9, bu = 0;
    for (const [T, Lx, u] of hrPoints()) { const d = (hrX(T, r.width) - x) ** 2 + (hrY(Lx, r.height) - y) ** 2; if (d < best) { best = d; bu = u; } }
    stopJourney(); prog = model.progressFromU(bu); playing = false; syncPlay();
  }

  // ---------------------------------------------------------------- Was wäre wenn
  function openWhatIf() {
    const zSeg = seg<number>([[0.0002, L('Pop. III', 'Pop. III')], [0.002, L('arm', 'poor')], [0.014, L('Sonne', 'Sun')], [0.03, L('reich', 'rich')]], opts.z, v => setModel({ z: v }));
    const rotSeg = seg<number>([[0, L('keine', 'none')], [0.3, L('mittel', 'medium')], [0.7, L('schnell', 'fast')]], opts.rot, v => setModel({ rot: v }));
    const compSeg = seg<number>([[0, L('allein', 'single')], [0.5, '0,5 M☉'], [1, '1 M☉'], [5, '5 M☉']], opts.comp, v => setModel({ comp: v, sep: v ? (opts.sep || 1) : 0 }));
    const sepSeg = seg<number>([[0.1, '0,1 AE'], [1, '1 AE'], [3, '3 AE'], [30, '30 AE']], opts.sep || 1, v => setModel({ sep: v, comp: opts.comp || 1 }));
    const mIn = h('input', { type: 'range', min: '-1.3', max: '2.4', step: '0.01', value: String(Math.log10(opts.m)) });
    const mOut = h('span', { class: 'sub' }, `${F(opts.m, 2)} M☉`);
    mIn.addEventListener('input', () => { mOut.textContent = `${F(10 ** Number(mIn.value), 2)} M☉`; });
    mIn.addEventListener('change', () => setModel({ m: Math.round(10 ** Number(mIn.value) * 100) / 100 }));
    sheet(L('Was wäre wenn …', 'What if …'),
      h('div', { class: 'stack', style: { gap: '14px' } },
        h('div', { class: 'field' }, h('div', { class: 'row', style: { justifyContent: 'space-between' } }, h('span', { class: 'lbl' }, L('Anfangsmasse', 'Initial mass')), mOut), mIn),
        h('div', { class: 'field' }, h('span', { class: 'lbl' }, L('Metallizität (schwere Elemente)', 'Metallicity (heavy elements)')), zSeg.el),
        h('div', { class: 'field' }, h('span', { class: 'lbl' }, L('Rotation', 'Rotation')), rotSeg.el),
        h('div', { class: 'field' }, h('span', { class: 'lbl' }, L('Begleitstern', 'Companion star')), compSeg.el),
        h('div', { class: 'field' }, h('span', { class: 'lbl' }, L('Abstand zum Begleiter', 'Separation')), sepSeg.el),
        h('p', { class: 'muted small' }, L('Ein naher Begleiter kann dem Riesen die Hülle abziehen (Roche-Grenze) – das ändert das ganze Ende: Helium-Zwerg, Typ IIb/Ib/Ic oder sogar eine Typ-Ia-Supernova.',
          'A close companion can strip the giant’s envelope (Roche limit) – that changes the whole ending: helium dwarf, type IIb/Ib/Ic or even a type Ia supernova.'))));
  }

  // ---------------------------------------------------------------- Schleife
  let alive = true, t0 = performance.now(), last = t0, shownSeg = -1;
  const loop = (now: number) => {
    if (!alive) return;
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (journey) stepJourney(dt);
    else if (playing && !dragging) {
      // ganzes Leben ≈ 60 s, kurze Ereignisse etwas langsamer
      const ev = model.segs[st.seg]?.event ? 0.4 : 1;
      prog += dt / 60 * ev;
      if (prog >= 1) { prog = 1; playing = false; syncPlay(); }
    }
    const u = model.uFromProgress(prog);
    st = model.at(u);
    if (st.seg !== shownSeg) {
      shownSeg = st.seg;
      const s = model.segs[st.seg];
      phaseK.textContent = `${String(st.seg + 1).padStart(2, '0')} / ${String(model.segs.length).padStart(2, '0')} — ${GROUP_NAME()[s.group]}`;
      scramble(phaseN, phaseName(s.name), 380);
      bar.querySelectorAll('i').forEach((e, k) => e.classList.toggle('on', k === st.seg));
      if (s.event && !snd.on) sfx.module();
      if (s.look === 'Supernova' && (playing || journey)) snd.thud();
    }
    if (snd.on) { const lk = model.segs[st.seg].look; snd.update(st.R, st.pulse, lk === 'BlackHole' || lk === 'Nothing'); }
    syncSound();
    ageEl.textContent = `${L('Alter', 'Age')} ${fmtYears(st.age)}`;
    thumb.style.left = `${prog * 100}%`;
    updTiles();
    renderTab();
    if (view && !document.hidden) view.render(model, st, (now - t0) / 1000);
    requestAnimationFrame(loop);
  };

  renderMass(); buildBar(); syncPreset(); renderTab(true);
  requestAnimationFrame(loop);
  // nur zum Prüfen im Entwicklungsserver: Zeitpunkt/Masse setzen
  if (import.meta.env.DEV) (window as any).__star = {
    at: (p: number) => { prog = p; playing = false; syncPlay(); }, seg: (k: number, f = 0.5) => { prog = model.progressFromU(k + f); playing = false; syncPlay(); },
    model: (o: any) => setModel(o), segs: () => model.segs.map(x => x.name), cut: (on: boolean) => { if (view) view.cut = on; },
  };
  return () => { alive = false; clearTimeout(hintT); offHidden(); snd.dispose(); clusterV?.dispose(); view?.dispose(); };
}

/** Start auf der Hauptreihe (das Bild, das man zuerst erwartet). */
function startProg(m: StellarModel) {
  const k = m.segs.findIndex(s => s.group === 1);
  return k >= 0 ? m.progressFromU(k + 0.3) : 0;
}
