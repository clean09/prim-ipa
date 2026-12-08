// Seite „Sonnensystem“ (Port der Desktop-Seite PrimSieb/Solar): alle Planeten, Monde, Asteroiden und Kometen in echtem Maßstab
// auf echten Bahnen zur echten Zeit, Finsternisse, Missionen mit Autopilot und Bildern, Mathematik mit eingesetzten Zahlen.
import { L, F, N, isEn } from '../core/i18n';
import { h, toast } from '../ui/dom';
import { icon } from '../ui/icons';
import { sfx } from '../ui/fx';
import { scramble } from '../ui/motion';
import { setBusy, go as navGo } from '../core/nav';
import { setStarPreset } from '../star/preset';
import { BODIES, Body, BodyKind, KIND_NAME, find, nameOf, tr } from '../solar/catalog';
import { buildCatalog } from '../solar/catalog_data';
import { initEphem, abs, vel } from '../solar/ephem';
import { MISSIONS, Mission, buildMissions } from '../solar/missions';
import { AU, C, jdToMs, km, lightTime, msToJd, nf } from '../solar/math';
import { SolarRender } from '../solar/render';
import { SolarScene } from '../solar/scene';
import { MathPanel } from '../solar/mathpanel';
import { sunLife, SunSample } from '../solar/sunlife';
import { KNOWN_STARS, KnownStar, dirOf, lifeProg } from '../solar/stars';
import '../solar/solar.css';

let ready = false;
function init() {
  if (ready) return;
  buildCatalog(); initEphem(); buildMissions();
  const iss = find('ISS'); if (iss) { iss.surf = 17; iss.albedo = 0.6; }
  ready = true;
}

const RATES: [number, () => string][] = [
  [1 / 86400, () => L('Echtzeit', 'Real time')], [1 / 1440, () => L('1 min/s', '1 min/s')], [1 / 24, () => L('1 Std/s', '1 hr/s')],
  [1, () => L('1 Tag/s', '1 day/s')], [7, () => L('1 Woche/s', '1 week/s')], [30.44, () => L('1 Monat/s', '1 month/s')], [365.25, () => L('1 Jahr/s', '1 yr/s')],
];
type Tab = 'go' | 'mis' | 'ev' | 'info' | 'math' | 'sun' | 'sky';
let lastTab: Tab = 'info';

export function mountSolar(root: HTMLElement) {
  init();
  setBusy(false);
  const base = import.meta.env.BASE_URL + 'solar/';
  // ---------------------------------------------------------------- Bühne
  const canvas = h('canvas');
  const labelsEl = h('div', { class: 'sol-labels' });
  const kick = h('div', { class: 'sl-k' }, L('Sonnensystem · echter Maßstab', 'Solar system · true scale'));
  const nameEl = h('div', { class: 'sl-name' });
  const subEl = h('div', { class: 'sl-age' });
  const layerBtn = (label: string, on: boolean, f: (v: boolean) => void) => {
    const b = h('button', { class: 'sol-lb' + (on ? ' on' : ''), onclick: () => { const v = !b.classList.contains('on'); b.classList.toggle('on', v); f(v); sfx.tap(); kickRender(); } }, label);
    return b;
  };
  const sunBtn = layerBtn(L('Zukunft der Sonne', 'Future of the Sun'), false, v => toggleSun(v));
  const starsBtn = layerBtn(L('Sternnamen', 'Star names'), false, v => { showStarNames = v; });
  const playBtn = h('button', { class: 'sl-play', 'aria-label': 'Play' });
  const rateBtn = h('button', { class: 'sol-rate' });
  const dateEl = h('div', { class: 'sol-date' });
  const nowBtn = h('button', { class: 'sol-now' }, L('Jetzt', 'Now'));
  const revBtn = h('button', { class: 'sol-rev', 'aria-label': L('Rückwärts', 'Reverse') }, '⇄');
  // Zukunft der Sonne: eigener Zeitregler statt der Datumsleiste
  const sunPlay = h('button', { class: 'sl-play', 'aria-label': 'Play' });
  const sunRange = h('input', { type: 'range', min: '0', max: '1000', step: '1', value: '0', 'aria-label': L('Zeit der Sonne: heute bis Weißer Zwerg', 'Time of the Sun: today to white dwarf') });
  const sunRead = h('div', { class: 'sol-date' });
  const sunBar = h('div', { class: 'sol-sun' }, sunPlay, h('div', { class: 'sol-tmid' }, sunRead, sunRange));
  const stage = h('div', { class: 'sl-stage sol-stage' }, canvas, labelsEl, sunBar,
    h('div', { class: 'sl-top' }, h('div', { style: { minWidth: '0' } }, kick, nameEl, subEl)),
    h('div', { class: 'sol-time' }, playBtn, h('div', { class: 'sol-tmid' }, dateEl, h('div', { class: 'sol-trow' }, revBtn, rateBtn, nowBtn))));
  const layers = h('div', { class: 'sol-layers' });
  const tabsEl = h('div', { class: 'chips sol-tabs' });
  const body = h('div', { class: 'sol-body' });
  const panel = h('div', { class: 'sl-panel' }, layers, tabsEl, body);
  root.append(h('div', { class: 'sl sol' }, stage, panel));

  let r: SolarRender, sc: SolarScene;
  try { r = new SolarRender(canvas, base); sc = new SolarScene(r); if (import.meta.env.DEV) (window as any).__sol = sc; }
  catch (e: any) { stage.append(h('div', { class: 'card', style: { margin: '90px 16px', position: 'relative' } }, L('Das Sonnensystem braucht WebGL2: ', 'The solar system needs WebGL2: ') + String(e?.message ?? e))); return; }
  r.onTexture = () => kickRender();
  layers.append(
    layerBtn(L('Bahnen', 'Orbits'), sc.showOrbits, v => { sc.showOrbits = v; }),
    layerBtn(L('Namen', 'Labels'), sc.showLabels, v => { sc.showLabels = v; }),
    layerBtn(L('Kleinkörper', 'Small bodies'), sc.showMinor, v => { sc.showMinor = v; }),
    layerBtn(L('Asteroidenwolke', 'Asteroid cloud'), sc.showDots, v => { sc.showDots = v; }),
    sunBtn, starsBtn);
  sunBtn.classList.add('xl'); starsBtn.classList.add('xl');

  // ---------------------------------------------------------------- Zeit
  let rateIdx = 0, reverse = false;
  const syncTime = () => {
    playBtn.innerHTML = ''; playBtn.append(icon(sc.paused ? 'play' : 'pause'));
    const m = Math.abs(sc.rate);
    const k = RATES.findIndex(([v]) => Math.abs(v - m) / v < 0.01);
    rateBtn.textContent = k >= 0 ? RATES[k][1]() : `${nf(m * 86400)}×`;
    revBtn.classList.toggle('on', sc.rate < 0);
  };
  playBtn.addEventListener('click', () => { sc.paused = !sc.paused; syncTime(); sfx.tap(); kickRender(); });
  rateBtn.addEventListener('click', () => { rateIdx = (rateIdx + 1) % RATES.length; sc.rate = RATES[rateIdx][0] * (reverse ? -1 : 1); sc.paused = false; syncTime(); sfx.tap(); });
  revBtn.addEventListener('click', () => { reverse = !reverse; sc.rate = -sc.rate; syncTime(); sfx.tap(); });
  nowBtn.addEventListener('click', () => { endSun(); sc.jd = msToJd(Date.now()); rateIdx = 0; reverse = false; sc.rate = RATES[0][0]; sc.paused = false; sc.startMission(null); renderTab(); syncTime(); sfx.tap(); });
  syncTime();
  const fmtDate = (jd: number) => {
    const d = new Date(jdToMs(jd));
    if (isNaN(d.getTime())) return '–';
    return d.toLocaleString(isEn() ? 'en-GB' : 'de-DE', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: Math.abs(sc.rate) < 1 / 100 ? '2-digit' : undefined, timeZone: 'UTC' }) + ' UTC';
  };

  // ---------------------------------------------------------------- Gesten: ziehen = drehen, zwei Finger = zoomen, tippen = wählen, doppelt = hinfliegen
  const ptrs = new Map<number, { x: number; y: number }>();
  let pinch0 = 0, moved = 0, lastTap = 0, downAt = 0;
  canvas.addEventListener('pointerdown', e => { aim = null; canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0; downAt = performance.now(); if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); } interacting = true; kickRender(); });
  canvas.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; moved += Math.abs(dx) + Math.abs(dy);
    p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 1) sc.orbit(dx * 0.006, dy * 0.006);
    else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch0 > 0 && d > 0) sc.zoom(pinch0 / d); pinch0 = d; }
    kickRender();
  });
  const up = (e: PointerEvent) => {
    const wasSingle = ptrs.size === 1; ptrs.delete(e.pointerId);
    if (ptrs.size === 0) interacting = false;
    if (wasSingle && moved < 8 && performance.now() - downAt < 400) {
      const rc = canvas.getBoundingClientRect(), i = sc.pick(e.clientX - rc.left, e.clientY - rc.top);
      const now = performance.now();
      if (i >= 0) {
        if (now - lastTap < 350 && sc.selected === i) { sc.flyTo(i); sfx.tap(); }
        else { clearStar(); sc.selected = i; showBody(i); sfx.tap(); }
      } else {
        const si = pickStar(e.clientX - rc.left, e.clientY - rc.top);
        if (si) { selectStar(si); sfx.tap(); }
      }
      lastTap = now;
    }
    pinch0 = 0;
  };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { e.preventDefault(); sc.zoom(Math.exp(e.deltaY * 0.0015)); kickRender(); }, { passive: false });

  // ---------------------------------------------------------------- Kopf + Info
  let shownBody = -1;
  function showBody(i: number) {
    if (selStar || sunOn) { shownBody = i; if (lastTab === 'info' || lastTab === 'math') renderTab(); return; }
    if (i !== shownBody) { shownBody = i; scramble(nameEl, nameOf(BODIES[i])); }
    if (lastTab === 'info' || lastTab === 'math') renderTab();
  }
  const liveEls: Record<string, HTMLElement> = {};
  function infoTab() {
    const b = BODIES[sc.selected];
    const vals = h('div', { class: 'tiles sol-live' });
    for (const [k, t] of [['de', L('Abstand zur Erde', 'Distance to Earth')], ['ds', L('Abstand zur Sonne', 'Distance to Sun')], ['lt', L('Licht braucht', 'Light needs')], ['v', L('Geschwindigkeit', 'Speed')]] as const) {
      const v = h('div', { class: 'v' }, '–'); liveEls[k] = v;
      vals.append(h('div', { class: 'tile' }, h('div', { class: 'k' }, t), v));
    }
    const facts = h('div', { class: 'sol-facts' }, b.facts.map(([k, v]) => h('div', null, h('span', null, tr(k)), h('b', null, tr(v)))));
    body.append(
      h('div', { class: 'sol-type' }, tr(b.type)),
      h('div', { class: 'row', style: { gap: '8px', flexWrap: 'wrap' } },
        h('button', { class: 'btn', onclick: () => { sc.flyTo(b.index); sfx.tap(); } }, L('Hinfliegen', 'Fly there')),
        b.index !== sc.target ? h('button', { class: 'btn ghost', onclick: () => { sc.jump(b.index); sfx.tap(); } }, L('Sofort hin', 'Jump there')) : ''),
      vals,
      h('p', { class: 'sl-text' }, tr(b.info)),
      b.approx ? h('p', { class: 'muted small' }, L('Bahnlage nur ungefähr (genaue Phase unbekannt).', 'Orbital position only approximate (exact phase unknown).')) : '',
      h('div', { class: 'sec-h sol-sec' }, h('h2', null, L('Steckbrief', 'Fact sheet'))), facts,
      h('p', { class: 'muted small', style: { marginTop: '14px', lineHeight: '1.5' } }, L(
        'Quellen: Bahnen nach JPL (Planeten, Monde, Kleinkörper SBDB), Pole nach IAU. Oberflächenkarten und Milchstraße: Solar System Scope (CC BY 4.0). Sternkatalog: Yale Bright Star Catalogue (BSC5). Missionsbilder vom PrimSieb-Desktopprogramm gerendert.',
        'Sources: orbits from JPL (planets, moons, small bodies SBDB), poles from IAU. Surface maps and Milky Way: Solar System Scope (CC BY 4.0). Star catalogue: Yale Bright Star Catalogue (BSC5). Mission images rendered by the PrimSieb desktop program.')));
  }
  function updateLive() {
    if (!liveEls.de?.isConnected) return;
    const b = BODIES[sc.selected], p = sc.pos[b.index], e = sc.pos[find('Erde')!.index];
    liveEls.de.textContent = b.name === 'Erde' ? '–' : km(p.sub(e).len);
    liveEls.ds.textContent = b.index === 0 ? '–' : km(p.len);
    liveEls.lt.textContent = b.name === 'Erde' ? '–' : lightTime(p.sub(e).len);
    const v = b.index === 0 ? 0 : vel(b, sc.jd, 0.002).sub(b.parent > 0 ? vel(BODIES[b.parent], sc.jd, 0.002) : abs(BODIES[0], sc.jd)).len / 86400;
    liveEls.v.textContent = b.index === 0 ? '–' : `${nf(v, 2)} km/s`;
  }

  // ---------------------------------------------------------------- Ziele
  function goTab() {
    const q = h('input', { class: 'sol-search', type: 'search', placeholder: L('Name suchen …', 'Search a name …') });
    const list = h('div');
    const fill = () => {
      list.innerHTML = '';
      const s = q.value.trim().toLowerCase();
      const kinds: BodyKind[] = ['Star', 'Planet', 'Dwarf', 'Moon', 'Asteroid', 'Comet', 'Probe', 'Stream'];
      for (const k of kinds) {
        const items = BODIES.filter(b => b.kind === k && (!s || nameOf(b).toLowerCase().includes(s) || b.name.toLowerCase().includes(s)));
        if (!items.length) continue;
        list.append(h('div', { class: 'sol-gh' }, L(KIND_NAME[k][0], KIND_NAME[k][1])),
          h('div', { class: 'chips sol-wrap' }, items.map(b => h('button', { class: 'chip' + (b.index === sc.selected ? ' on' : ''), onclick: () => { clearStar(); sc.startMission(null); sc.flyTo(b.index); showBody(b.index); fill(); sfx.tap(); } },
            b.kind === 'Moon' ? `${nameOf(b)} · ${nameOf(BODIES[b.parent])}` : nameOf(b)))));
      }
    };
    q.addEventListener('input', fill);
    q.addEventListener('keydown', e => { if (e.key === 'Enter') (list.querySelector('.chip') as HTMLElement | null)?.click(); });
    fill();
    body.append(q, list);
  }

  // ---------------------------------------------------------------- Missionen
  const phaseEls: HTMLElement[] = [];
  sc.onPhase = k => { phaseEls.forEach((e, i) => e.classList.toggle('on', i === k)); phaseEls[k]?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' }); };
  function missionsTab() {
    phaseEls.length = 0;
    const m = sc.mission;
    if (m) {
      const mi = MISSIONS.indexOf(m);
      body.append(
        h('div', { class: 'sol-mhead' }, h('div', null, h('div', { class: 'sl-k' }, String(new Date(jdToMs(m.start)).getUTCFullYear())), h('b', null, tr(m.name))),
          h('button', { class: 'btn ghost', onclick: () => { sc.startMission(null); renderTab(); sfx.tap(); } }, L('Beenden', 'End'))),
        m.route ? h('div', { class: 'sol-route' }, tr(m.route)) : '',
        h('p', { class: 'sl-text' }, tr(m.info)),
        h('label', { class: 'switch' }, h('div', null, L('Autopilot (Kamera und Tempo je Abschnitt)', 'Autopilot (camera and speed per phase)')),
          h('input', { type: 'checkbox', checked: sc.autopilot, onchange: (e: Event) => { sc.autopilot = (e.target as HTMLInputElement).checked; } })));
      const list = h('div', { class: 'sol-phases' });
      m.phases.forEach((p, k) => {
        const img = h('img', { src: `${base}missions/mission_${String(mi).padStart(2, '0')}_${String(k).padStart(2, '0')}.jpg`, alt: '', loading: 'lazy' });
        img.addEventListener('error', () => img.remove());
        const el = h('button', { class: 'sol-ph' + (k === sc.missionPhase ? ' on' : ''), onclick: () => { sc.startMission(m, k); sfx.tap(); } },
          img, h('div', null, h('small', null, fmtDate(p.jd)), h('b', null, tr(p.title)), h('p', null, tr(p.text))));
        phaseEls.push(el); list.append(el);
      });
      body.append(list);
      return;
    }
    body.append(h('p', { class: 'muted small' }, L('Echte Zeitpunkte, Startplätze und Vorbeiflüge. Die Bahnen sind aus Transferbahnen (Lambert) zusammengesetzt – die Knicke sind die Triebwerkszündungen.',
      'Real times, launch sites and fly-bys. The paths are built from transfer orbits (Lambert) – the kinks are the engine burns.')));
    for (const m of MISSIONS) {
      body.append(h('button', { class: 'sol-mcard2', onclick: () => { endSun(); sc.startMission(m); renderTab(); sfx.tap(); } },
        h('span', { class: 'y' }, String(new Date(jdToMs(m.start)).getUTCFullYear())),
        h('div', null, h('b', null, tr(m.name)), h('small', null, m.route ? tr(m.route) : `${m.phases.length} ${L('Abschnitte', 'phases')}`)), icon('arrow')));
    }
  }

  // ---------------------------------------------------------------- Ereignisse
  const at = (y: number, mo: number, d: number, hh = 0, mi = 0) => msToJd(Date.UTC(y, mo - 1, d, hh, mi));
  const sunSideYaw = (jd: number) => { const e = abs(find('Erde')!, jd); return Math.atan2(-e.y, -e.x); };
  function go(jd: number, target: string, dist: number, yaw: number, pitch: number, rate: number, dots = false) {
    endSun(); clearStar();
    sc.startMission(null);
    sc.jd = jd; rateIdx = rate; reverse = false; sc.rate = RATES[rate][0]; sc.paused = false; syncTime();
    const t = find(target)!;
    sc.yaw = yaw; sc.pitch = pitch; sc.jump(t.index, dist); showBody(t.index);
    if (dots) { sc.showDots = true; layers.children[3]?.classList.add('on'); }
  }
  function eventsTab() {
    const e26 = at(2026, 8, 12, 17, 46), e27 = at(2027, 8, 2, 10, 7);
    const ev: [string, string, () => void][] = [
      [L('Heute, jetzt', 'Today, now'), L('Erde', 'Earth'), () => { const j = msToJd(Date.now()); go(j, 'Erde', 60000, sunSideYaw(j) + 0.7, 0.35, 0); }],
      [L('Totale Sonnenfinsternis 12.08.2026 (Spanien)', 'Total solar eclipse 12 Aug 2026 (Spain)'), '12.08.2026', () => go(e26, 'Erde', 32000, sunSideYaw(e26) + 0.5, 0.9, 1)],
      [L('Totale Sonnenfinsternis 02.08.2027 (Ägypten)', 'Total solar eclipse 2 Aug 2027 (Egypt)'), '02.08.2027', () => go(e27, 'Erde', 32000, sunSideYaw(e27) + 0.1, 0.35, 1)],
      [L('Totale Mondfinsternis 03.03.2026', 'Total lunar eclipse 3 Mar 2026'), '03.03.2026', () => go(at(2026, 3, 3, 11, 33), 'Mond', 12000, 0.3, 0.1, 1)],
      [L('Apophis rast an der Erde vorbei (13.04.2029)', 'Apophis races past Earth (13 Apr 2029)'), '13.04.2029', () => go(at(2029, 4, 12, 12), 'Erde', 400000, 1.0, 0.5, 2)],
      [L('Halley kehrt zurück (Juli 2061)', 'Halley returns (July 2061)'), '2061', () => go(at(2061, 6, 1), 'Halley', 6e7, 0.5, 0.4, 3)],
      [L('Komet Hale-Bopp (April 1997)', 'Comet Hale-Bopp (April 1997)'), '1997', () => go(at(1997, 3, 25), 'Hale-Bopp', 8e7, 2.0, 0.3, 3)],
      [L('Komet Tsuchinshan-ATLAS (Okt. 2024)', 'Comet Tsuchinshan-ATLAS (Oct 2024)'), '2024', () => go(at(2024, 10, 1), 'Tsuchinshan-ATLAS', 4e7, 1.0, 0.3, 3)],
      [L('Große Konjunktion Jupiter–Saturn (21.12.2020)', 'Great conjunction Jupiter–Saturn (21 Dec 2020)'), '21.12.2020', () => go(at(2020, 12, 21, 18), 'Erde', 2e5, 0.2, 0.1, 2)],
      [L('Perseiden: Erde im Staubstrom (12.08.)', 'Perseids: Earth in the dust stream (12 Aug)'), L('August', 'August'), () => go(at(new Date().getUTCFullYear(), 8, 12), 'Perseiden', 6e7, 0.5, 0.6, 3, true)],
      [L('Saturn-Tagundnachtgleiche (Ringe von der Kante, Mai 2025)', "Saturn's equinox (rings edge-on, May 2025)"), L('Mai 2025', 'May 2025'), () => go(at(2025, 5, 6), 'Saturn', 7e5, 0.6, 0.0, 2)],
      [L('New Horizons fliegt an Pluto vorbei (14.07.2015)', 'New Horizons flies past Pluto (14 Jul 2015)'), '14.07.2015', () => go(at(2015, 7, 14, 11, 50), 'Pluto', 12000, 0.4, 0.3, 1)],
      [L('Der ganze Asteroidengürtel', 'The whole asteroid belt'), L('Hauptgürtel mit Kirkwood-Lücken', 'Main belt with Kirkwood gaps'), () => { const j = msToJd(Date.now()); go(j, 'Sonne', 9 * AU, 0.4, 1.0, 5, true); }],
      [L('Jupiters Trojaner und Hildas', "Jupiter's Trojans and Hildas"), L('Resonanzen mit Jupiter', 'Resonances with Jupiter'), () => { const j = msToJd(Date.now()); go(j, 'Sonne', 16 * AU, 0.2, 1.4, 5, true); }],
    ];
    body.append(h('div', { class: 'sol-ev' }, ev.map(([n, s, f]) => h('button', { onclick: () => { f(); sfx.tap(); kickRender(); } }, h('b', null, n), h('small', null, s)))));
  }

  // ---------------------------------------------------------------- Zukunft der Sonne
  const kick0 = kick.textContent ?? '';
  let sunOn = false, sunPlaying = true, sunS = 0, sunSample: SunSample = sunLife().sample(0);
  let saved: { jd: number; rate: number; paused: boolean; target: number; selected: number; dist: number; yaw: number; pitch: number; rateIdx: number; reverse: boolean; dots: boolean } | null = null;
  const fmtAge = (y: number) => y >= 1e6 ? `${F(y / 1e9, 3)} ${L('Mrd. Jahre', 'billion years')}` : `${N(y)} ${L('Jahre', 'years')}`;
  const fr = (x: number) => (x >= 100 ? N(x) : x >= 1 ? F(x, 1) : F(x, 3));
  const fau = (x: number) => `${F(x, x < 0.1 ? 3 : 2)} ${L('AE', 'AU')}`;
  const fl = (x: number) => (x >= 100 ? N(x) : x >= 1 ? F(x, 1) : x >= 0.01 ? F(x, 3) : x.toExponential(1));
  const pName = (p: { name: string; en: string }) => L(p.name, p.en);
  const syncSunPlay = () => { sunPlay.innerHTML = ''; sunPlay.append(icon(sunPlaying ? 'pause' : 'play')); };
  function applySun() {
    const x = sunSample = sunLife().sample(sunS);
    sc.setSunLife({ rKm: x.rKm, f: x.f, eatenNames: x.planets.filter(p => p.eaten).map(p => p.name), col: x.col });
    sc.hz = { inAu: x.hzIn, outAu: x.hzOut };
    if (document.activeElement !== sunRange) sunRange.value = String(Math.round(sunS * 1000));
    sunRead.textContent = `${fmtAge(x.ageYears)} · ${L(x.phase, x.phaseEn)}`;
  }
  function stepSun(dt: number) {
    if (sunPlaying && !sunDrag) { sunS = Math.min(1, sunS + dt / 75); if (sunS >= 1) { sunPlaying = false; syncSunPlay(); } }
    applySun();
    // Kamera nie in der aufgeblähten Sonne
    if (sc.target === 0 && sc.dist < sunSample.rKm * 1.5) sc.dist = sunSample.rKm * 1.5;
  }
  let sunDrag = false;
  sunRange.addEventListener('pointerdown', () => { sunDrag = true; });
  const sunUp = () => { sunDrag = false; };
  sunRange.addEventListener('pointerup', sunUp); sunRange.addEventListener('pointercancel', sunUp); sunRange.addEventListener('blur', sunUp);
  sunRange.addEventListener('input', () => { sunS = Number(sunRange.value) / 1000; sunPlaying = false; syncSunPlay(); applySun(); updateSunPanel(); sunHud(); kickRender(); });
  sunPlay.addEventListener('click', () => { if (!sunPlaying && sunS >= 0.999) sunS = 0; sunPlaying = !sunPlaying; syncSunPlay(); sfx.tap(); kickRender(); });
  const sunFrame = (x: SunSample) => Math.max(3.3 * AU * x.f, 2.6 * x.rKm);
  function goSun(s: number) { sunS = s; sunPlaying = false; syncSunPlay(); applySun(); sc.flyTo(0, sunFrame(sunSample), 1200); updateSunPanel(); sunHud(); kickRender(); }
  function toggleSun(on: boolean) {
    if (on === sunOn) return;
    if (on) {
      clearStar();
      saved = { jd: sc.jd, rate: sc.rate, paused: sc.paused, target: sc.target, selected: sc.selected, dist: sc.dist, yaw: sc.yaw, pitch: sc.pitch, rateIdx, reverse, dots: sc.showDots };
      sc.showDots = false; layers.children[3]?.classList.remove('on');   // die Wolke kennt keine aufgeweiteten Bahnen
      sc.startMission(null);
      sunOn = true; sunS = 0; sunPlaying = true; syncSunPlay();
      stage.classList.add('sun-on');
      sc.rate = 10; sc.paused = false;                   // Planeten laufen sichtbar auf ihren Bahnen
      applySun();
      sc.pitch = 0.8; sc.jump(0, sunFrame(sunSample)); sc.selected = 0;
      lastTab = 'sun'; renderTabs(); renderTab(); sunHud();
    } else {
      sunOn = false; stage.classList.remove('sun-on');
      sc.setSunLife(null); sc.hz = null;
      if (saved) {
        sc.jd = saved.jd; sc.rate = saved.rate; sc.paused = saved.paused; rateIdx = saved.rateIdx; reverse = saved.reverse;
        sc.yaw = saved.yaw; sc.pitch = saved.pitch; sc.jump(saved.target, saved.dist); sc.selected = saved.selected;
        sc.showDots = saved.dots; layers.children[3]?.classList.toggle('on', saved.dots);
        saved = null;
      }
      sunBtn.classList.remove('on'); shownBody = -1; nameEl.dataset.k = '';
      kick.textContent = kick0; subEl.textContent = '';
      if (lastTab === 'sun') lastTab = 'info';
      renderTabs(); renderTab(); syncTime();
    }
    kickRender();
  }
  function endSun() { if (sunOn) toggleSun(false); }
  function sunHud() {
    const x = sunSample, nm = L(x.phase, x.phaseEn);
    kick.textContent = L('Zukunft der Sonne', 'Future of the Sun');
    if (nameEl.dataset.k !== 'sun:' + nm) { nameEl.dataset.k = 'sun:' + nm; scramble(nameEl, nm); }
    subEl.textContent = `${fmtAge(x.ageYears)} · ${fr(x.rSun)} R☉`;
  }
  const sunVals: Record<string, HTMLElement> = {};
  function sunTab() {
    const row = (k: string, label: string) => { const v = h('b', null, '–'); sunVals[k] = v; return h('div', null, h('span', null, label), v); };
    body.append(
      h('p', { class: 'muted small', style: { lineHeight: '1.5' } }, L(
        'Zeitregler von heute bis zum Weißen Zwerg (Phasen gestaucht, damit auch die kurzen Riesenphasen Platz haben). Die Bahnen weiten sich, weil die Sonne Masse verliert (a = a₀ · M₀ / M). Grüner Ring: bewohnbare Zone. Wessen Bahn kleiner als der Sonnenradius wird, gilt als verschluckt. Werte aus dem Sternmodell der Seite Sternenleben.',
        'Time slider from today to the white dwarf (phases compressed so the short giant phases get room). Orbits widen because the Sun loses mass (a = a₀ · M₀ / M). Green ring: habitable zone. A planet whose orbit lies inside the Sun’s radius counts as engulfed. Values come from the stellar model of the Star Life page.')),
      h('div', { class: 'chips sol-wrap' }, sunLife().marks.map(m => h('button', { class: 'chip sol-mk', onclick: () => { goSun(m.s); sfx.tap(); } }, L(m.de, m.en)))),
      h('div', { class: 'sol-facts' },
        row('age', L('Alter', 'Age')), row('phase', L('Phase', 'Phase')), row('r', L('Radius', 'Radius')), row('l', L('Leuchtkraft', 'Luminosity')), row('t', L('Oberflächentemperatur', 'Surface temperature')),
        row('m', L('Sonnenmasse', 'Solar mass')), row('hz', L('Bewohnbare Zone', 'Habitable zone')), row('inhz', L('Planeten in der Zone', 'Planets in the zone')), row('eaten', L('Verschluckt', 'Engulfed'))),
      h('div', { class: 'sec-h sol-sec' }, h('h2', null, L('Planeten', 'Planets'))),
      h('div', { class: 'sol-facts' }, sunLife().sample(0).planets.map((p, i) => row('p' + i, pName(p)))),
      h('p', { class: 'muted small', style: { lineHeight: '1.5' } }, L(
        'Hinweis: Das Modell ist ein vereinfachtes Einzelsternmodell. Ob die Erde einen Riesen übersteht, hängt von Gezeiten und Massenverlust ab – hier gilt nur der Vergleich der Bahn mit dem Radius.',
        'Note: the model is a simplified single-star model. Whether Earth survives the giant phase depends on tides and mass loss – here only the orbit-versus-radius comparison counts.')));
    updateSunPanel();
  }
  function updateSunPanel() {
    if (!sunOn || !sunVals.age?.isConnected) return;
    const x = sunSample, set = (k: string, v: string) => { if (sunVals[k] && sunVals[k].textContent !== v) sunVals[k].textContent = v; };
    set('age', fmtAge(x.ageYears)); set('phase', L(x.phase, x.phaseEn));
    set('r', `${fr(x.rSun)} R☉ · ${fau(x.rAu)}`); set('l', `${fl(x.L)} L☉`); set('t', `${N(x.T)} K`);
    set('m', `${F(x.M, 2)} M☉${x.f > 1.005 ? ` · ${L('Bahnen ×', 'orbits ×')}${F(x.f, 2)}` : ''}`);
    set('hz', `${F(x.hzIn, x.hzIn < 0.1 ? 3 : 2)} – ${fau(x.hzOut)}`);
    const names = (a: typeof x.planets) => (a.length ? a.map(pName).join(', ') : '–');
    set('inhz', names(x.planets.filter(p => p.inHz && !p.eaten)));
    set('eaten', names(x.planets.filter(p => p.eaten)));
    x.planets.forEach((p, i) => {
      const v = sunVals['p' + i]; if (!v) return;
      const t = `${fau(p.a)}${p.eaten ? ' · ' + L('verschluckt', 'engulfed') : p.inHz ? ' · ' + L('in der Zone', 'in the zone') : ''}`;
      if (v.textContent !== t) v.textContent = t;
      v.style.color = p.eaten ? 'var(--bad)' : p.inHz ? 'var(--good)' : '';
    });
  }

  // ---------------------------------------------------------------- Bekannte Sterne
  let selStar: KnownStar | null = null, showStarNames = false;
  let aim: { y0: number; p0: number; dy: number; p1: number; t0: number } | null = null;
  const starDirs = new Map(KNOWN_STARS.map(s => [s, dirOf(s)]));
  const starName = (s: KnownStar) => L(s.de, s.en);
  const starDist = (s: KnownStar) => `${s.ly < 100 ? F(s.ly, 1) : N(s.ly)} ${L('Lichtjahre', 'light years')}`;
  const stageText = (s: KnownStar) => {
    const { s: k, f } = s.stage;
    if (k === 'ms') return s.m < 0.5 ? L('Hauptreihe (lebt noch Billionen Jahre)', 'Main sequence (lives for trillions of years)') : f < 0.33 ? L('Hauptreihe, früh', 'Main sequence, early') : f < 0.66 ? L('Hauptreihe, mittleres Alter', 'Main sequence, middle-aged') : L('Hauptreihe, spät', 'Main sequence, late');
    if (k === 'sub') return L('Übergang zum Überriesen', 'Transition to supergiant');
    if (k === 'giant') return s.m >= 8 ? L('Roter Überriese, kurz vor dem Ende', 'Red supergiant, near the end') : L('Roter Riese', 'Red giant');
    if (k === 'hb') return L('Heliumbrennen', 'Helium burning');
    return L('Asymptotischer Riesenast', 'Asymptotic giant branch');
  };
  const fmtRa = (ra: number) => { const hh = ra / 15, m = Math.round((hh % 1) * 60); return `${Math.floor(hh) + (m === 60 ? 1 : 0)} h ${m === 60 ? 0 : m} min`; };
  function clearStar() {
    if (!selStar) return;
    selStar = null; sc.skyMark = null; aim = null; shownBody = -1; nameEl.dataset.k = '';
    if (!sunOn) kick.textContent = kick0;
    if (lastTab === 'sky') renderTab();
  }
  function selectStar(s: KnownStar) {
    sc.startMission(null);
    selStar = s; sc.skyMark = starDirs.get(s)!;
    // Die Kamera schaut immer durch ihr Ziel hindurch. Dicht an der Erde würde die Erdkugel den Stern verdecken, deshalb
    // weit zurück (Erde nur noch ein Punkt) und leicht gekippt, damit der Stern frei über dem Erdpunkt steht.
    const earth = find('Erde')!.index, d = starDirs.get(s)!;
    sc.jump(earth, sc.minDist(earth) * 400); sc.selected = earth;
    const pStar = Math.asin(-d.z), tilt = pStar > 0 ? -0.14 : 0.14;
    const y1 = Math.atan2(-d.y, -d.x), p1 = Math.max(-1.45, Math.min(1.45, pStar + tilt)), dy0 = y1 - sc.yaw;
    aim = { y0: sc.yaw, p0: sc.pitch, dy: Math.atan2(Math.sin(dy0), Math.cos(dy0)), p1, t0: performance.now() };
    kick.textContent = L('Bekannter Stern', 'Known star'); nameEl.dataset.k = 'star:' + s.id; scramble(nameEl, starName(s));
    subEl.textContent = `${s.spect} · ${starDist(s)}`;
    if (lastTab !== 'sky') { lastTab = 'sky'; renderTabs(); }
    renderTab(); kickRender();
  }
  function starCard(s: KnownStar) {
    const row = (k: string, v: string) => h('div', null, h('span', null, k), h('b', null, v));
    const i = s.note ? s.note.indexOf('|') : -1, note = s.note ? L(s.note.slice(0, i), s.note.slice(i + 1)) : '';
    return h('div', { class: 'sol-scard' },
      h('div', { class: 'sol-facts' },
        row(L('Spektraltyp', 'Spectral type'), s.spect), row(L('Entfernung', 'Distance'), starDist(s)),
        row(L('Anfangsmasse', 'Initial mass'), `${s.m < 1 ? F(s.m, 2) : F(s.m, 1)} M☉`), row(L('Lebensabschnitt', 'Life stage'), stageText(s)),
        row(L('Ort (J2000)', 'Position (J2000)'), `${fmtRa(s.ra)} · ${F(s.dec, 1)}°`)),
      note ? h('p', { class: 'sl-text' }, note) : '',
      s.unsure ? h('p', { class: 'muted small' }, L('Werte grob gerundet – die Fachliteratur streut hier stark.', 'Values roughly rounded – the literature varies widely here.')) : '',
      h('div', { class: 'row', style: { gap: '8px', flexWrap: 'wrap' } },
        h('button', { class: 'btn primary sol-big', onclick: () => {
          setStarPreset({ m: s.m, prog: lifeProg(s), name: starName(s), note: `${s.spect} · ${starDist(s)}${s.unsure ? L(' (Werte grob)', ' (rough values)') : ''}` });
          navGo('star');
        } }, L('Leben dieses Sterns', 'Life of this star')),
        h('button', { class: 'btn ghost sol-big', onclick: () => { clearStar(); sfx.tap(); } }, L('Auswahl aufheben', 'Clear selection'))));
  }
  function skyTab() {
    body.append(h('p', { class: 'muted small', style: { lineHeight: '1.5' } }, L(
      'Stern wählen: die Ansicht dreht sich von der Erde aus zu ihm, ein Ring markiert ihn. Sterne lassen sich auch am Himmel antippen (Schalter „Sternnamen“ blendet alle Namen ein).',
      'Pick a star: the view turns to it from Earth and a ring marks it. You can also tap stars in the sky (the “Star names” switch shows all names).')));
    const sorted = [...KNOWN_STARS].sort((a, b) => starName(a).localeCompare(starName(b), isEn() ? 'en' : 'de'));
    for (const s of sorted) {
      body.append(h('button', { class: 'sol-star' + (s === selStar ? ' on' : ''), onclick: () => { selectStar(s); sfx.tap(); } },
        h('b', null, starName(s)), h('small', null, `${s.spect} · ${starDist(s)} · ${s.m < 1 ? F(s.m, 2) : F(s.m, 1)} M☉`)));
      if (s === selStar) body.append(starCard(s));
    }
  }
  const starPool: HTMLElement[] = [];
  function starLabels(_now: number) {
    let k = 0;
    if (showStarNames || selStar) {
      for (const s of KNOWN_STARS) {
        if (!showStarNames && s !== selStar) continue;
        const pr = r.project(sc.cam, sc.cam.pos.add(starDirs.get(s)!.mul(5e9)));
        if (!pr || pr[0] < -40 || pr[1] < 110 || pr[0] > r.w / r.dpr + 40 || pr[1] > r.h / r.dpr + 20) continue;
        let el = starPool[k];
        if (!el) { el = h('span'); starPool.push(el); labelsEl.append(el); }
        const nm = starName(s); if (el.textContent !== nm) el.textContent = nm;
        el.className = 'st' + (s === selStar ? ' sel' : '');
        el.style.transform = `translate(${pr[0].toFixed(1)}px, ${(pr[1] + 12).toFixed(1)}px) translateX(-50%)`;
        el.style.display = ''; k++;
      }
    }
    for (let i = k; i < starPool.length; i++) starPool[i].style.display = 'none';
  }
  function pickStar(x: number, y: number): KnownStar | null {
    let best: KnownStar | null = null, bd = 32 * 32;
    for (const s of KNOWN_STARS) {
      const pr = r.project(sc.cam, sc.cam.pos.add(starDirs.get(s)!.mul(5e9)));
      if (!pr) continue;
      const d2 = (pr[0] - x) ** 2 + (pr[1] - y) ** 2;
      if (d2 < bd) { bd = d2; best = s; }
    }
    return best;
  }

  // ---------------------------------------------------------------- Tabs
  const math = new MathPanel();
  const TABS: [Tab, () => string][] = [['info', () => 'Info'], ['go', () => L('Ziele', 'Targets')], ['sky', () => L('Sterne', 'Stars')], ['mis', () => L('Missionen', 'Missions')], ['ev', () => L('Ereignisse', 'Events')], ['math', () => L('Mathe', 'Math')]];
  function renderTabs() {
    tabsEl.innerHTML = '';
    const tabs = sunOn ? [['sun', () => L('Sonne', 'Sun')] as [Tab, () => string], ...TABS] : TABS;
    for (const [t, lab] of tabs) tabsEl.append(h('button', { class: 'chip' + (t === lastTab ? ' on' : ''), onclick: () => { lastTab = t; renderTabs(); renderTab(); sfx.tap(); } }, lab()));
  }
  function renderTab() {
    body.innerHTML = '';
    if (lastTab === 'info') infoTab();
    else if (lastTab === 'go') goTab();
    else if (lastTab === 'mis') missionsTab();
    else if (lastTab === 'ev') eventsTab();
    else if (lastTab === 'sun') sunTab();
    else if (lastTab === 'sky') skyTab();
    else { body.append(math.el); math.update(sc.selected, sc.jd); }
  }
  renderTabs(); renderTab();
  showBody(sc.selected);
  body.append();
  void C;

  // ---------------------------------------------------------------- Bildschleife (nur bei Bedarf schnell)
  let raf = 0, last = performance.now(), interacting = false, lastSlow = 0, lastUi = 0, alive = true;
  const labelPool: HTMLElement[] = [];
  function kickRender() { if (!raf && alive) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  function frame(now: number) {
    raf = 0;
    if (!alive) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    const busyAnim = !sc.paused || sc.flying || interacting;
    // ruhig: 30 Bilder/s genügen, bei Bewegung 60
    if (!busyAnim && now - lastSlow < 33) { raf = requestAnimationFrame(frame); return; }
    lastSlow = now;
    r.resize();
    if (aim) { const u = Math.min(1, (now - aim.t0) / 900), e = u * u * (3 - 2 * u); sc.yaw = aim.y0 + aim.dy * e; sc.pitch = aim.p0 + (aim.p1 - aim.p0) * e; if (u >= 1) aim = null; }
    if (sunOn) stepSun(dt);
    sc.step(dt, now);
    const scene = sc.build(now);
    r.draw(sc.cam, { jd: sc.jd, time: now / 1000, ...scene, dots: sc.showDots, skyB: 0.55, expo: 1, sunTint: sunOn ? sunSample.col : undefined });
    // Beschriftungen
    let k = 0;
    // Beschriftungen ohne Überlappung: Auswahl zuerst, dann große Körper; nichts unter dem Titelblock
    const placed: number[][] = [];
    const prio = (lb: typeof sc.labels[number]) => (lb.b.index === sc.selected ? 0 : lb.b.index === sc.target ? 1 : lb.major ? 2 : 3);
    const order = [...sc.labels].sort((a, b) => prio(a) - prio(b));
    for (const lb of order) {
      const name = nameOf(lb.b), w = name.length * 6.6 + 6, x0 = lb.x - w / 2, y0 = lb.y;
      if (y0 < 132 && prio(lb) > 1) continue;
      if (placed.some(q => x0 < q[2] && x0 + w > q[0] && y0 < q[3] && y0 + 14 > q[1])) continue;
      placed.push([x0, y0, x0 + w, y0 + 14]);
      let el = labelPool[k];
      if (!el) { el = h('span'); labelPool.push(el); labelsEl.append(el); }
      if (el.textContent !== name) el.textContent = name;
      el.className = lb.major ? 'm' : '';
      el.classList.toggle('sel', lb.b.index === sc.selected);
      el.style.transform = `translate(${lb.x.toFixed(1)}px, ${lb.y.toFixed(1)}px) translateX(-50%)`;
      el.style.display = '';
      k++;
    }
    for (let i = k; i < labelPool.length; i++) labelPool[i].style.display = 'none';
    starLabels(now);
    if (now - lastUi > 250) {
      lastUi = now;
      dateEl.textContent = fmtDate(sc.jd);
      const b = BODIES[sc.selected];
      if (sunOn) sunHud();
      else if (selStar) { kick.textContent = L('Bekannter Stern', 'Known star'); subEl.textContent = `${selStar.spect} · ${starDist(selStar)}`; }
      else {
        if (kick.textContent !== kick0) kick.textContent = kick0;
        subEl.textContent = `${tr(b.type)} · ${b.index === sc.target ? L('Abstand', 'distance') + ' ' + km(Math.max(0, sc.dist - b.R)) : km(sc.pos[b.index].sub(sc.cam.pos).len)}`;
      }
      if (sc.target !== shownBody && !sc.flying && !sunOn && !selStar) showBody(sc.target);
      updateLive(); updateSunPanel();
      if (lastTab === 'math') math.update(sc.selected, sc.jd);
    } else if (lastTab === 'math') math.drawDiagram();
    if (busyAnim || lastTab === 'math') raf = requestAnimationFrame(frame);
    else raf = requestAnimationFrame(frame);       // langsamer Takt (s. o.)
  }
  const vis = () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else kickRender(); };
  document.addEventListener('visibilitychange', vis);
  kickRender();
  toast(L('Ziehen: drehen · zwei Finger: zoomen · tippen: wählen · doppelt tippen: hinfliegen', 'Drag: rotate · two fingers: zoom · tap: select · double tap: fly there'), 4200);
  return () => { alive = false; sc.setSunLife(null); sc.skyMark = null; cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', vis); r.gl.getExtension('WEBGL_lose_context')?.loseContext(); };
}

export type { Body, Mission };
