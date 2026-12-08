// Leiser Ton, der aus dem Zustand des Sterns folgt: Grundton aus dem Radius (groß = tief, kompakt = hoch, logarithmisch
// 50 … 800 Hz), Lautstärke-Schwebung aus der Pulsation, dumpfer Schlag bei der Supernova. Standard: aus.
// iPhone: AudioContext erst nach Fingertipp (enable() aus dem Klick-Handler), beim Verlassen und bei 'app-hidden' wieder abbauen.
import { settings } from '../core/store';

const F_LOW = 50, F_HIGH = 800, VOL = 0.05;

export class StarSound {
  private ctx: AudioContext | null = null;
  private osc: OscillatorNode | null = null; private osc2: OscillatorNode | null = null;
  private lfo: OscillatorNode | null = null; private lfoGain: GainNode | null = null;
  private master: GainNode | null = null; private tremolo: GainNode | null = null;
  private lastUpd = 0;
  /** Ton ist an (Knopf), unabhängig davon, ob die App-Einstellung gerade Ton erlaubt. */
  get on() { return !!this.ctx; }

  /** Muss aus einem Tipp-Ereignis heraus aufgerufen werden. Gibt false zurück, wenn der Ton nicht starten darf. */
  enable(): boolean {
    if (this.ctx) return true;
    if (!settings().sound) return false;
    try {
      const AC = window.AudioContext ?? (window as any).webkitAudioContext;
      const c: AudioContext = new AC();
      void c.resume();
      const master = c.createGain(); master.gain.value = 0;
      const tremolo = c.createGain(); tremolo.gain.value = 1;
      const osc = c.createOscillator(); osc.type = 'sine'; osc.frequency.value = 150;
      const osc2 = c.createOscillator(); osc2.type = 'triangle'; osc2.frequency.value = 300;
      const g2 = c.createGain(); g2.gain.value = 0.22;
      const lfo = c.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.7;
      const lfoGain = c.createGain(); lfoGain.gain.value = 0;
      lfo.connect(lfoGain).connect(tremolo.gain);
      osc.connect(tremolo); osc2.connect(g2).connect(tremolo);
      tremolo.connect(master).connect(c.destination);
      osc.start(); osc2.start(); lfo.start();
      master.gain.setTargetAtTime(VOL, c.currentTime, 0.4);
      Object.assign(this, { ctx: c, osc, osc2, lfo, lfoGain, master, tremolo });
      return true;
    } catch { this.dispose(); return false; }
  }

  /** Jedes Bild aufrufen (wird intern auf ≈ 15 Hz gedrosselt). R in Sonnenradien, pulse 0 … ≈ 0,3, silent = Schwarzes Loch o. Ä. */
  update(R: number, pulse: number, silent: boolean) {
    const c = this.ctx;
    if (!c || !this.osc || !this.osc2 || !this.master || !this.lfo || !this.lfoGain) return;
    if (!settings().sound) { this.dispose(); return; }
    const now = performance.now();
    if (now - this.lastUpd < 66) return;
    this.lastUpd = now;
    const t = c.currentTime;
    const x = Math.min(1, Math.max(0, (Math.log10(Math.max(R, 1e-6)) + 5) / 8.3));    // 10⁻⁵ … 10³,³ R☉
    const f = F_HIGH * (F_LOW / F_HIGH) ** x;
    this.osc.frequency.setTargetAtTime(f, t, 0.25);
    this.osc2.frequency.setTargetAtTime(f * 2, t, 0.25);
    this.master.gain.setTargetAtTime(silent ? 0 : VOL, t, 0.5);
    const depth = Math.min(0.9, pulse * 3.5);
    this.lfo.frequency.setTargetAtTime(0.5 + pulse * 3, t, 0.3);
    this.lfoGain.gain.setTargetAtTime(depth * 0.5, t, 0.3);
    this.tremolo!.gain.setTargetAtTime(1 - depth * 0.5, t, 0.3);
  }

  /** Dumpfer Schlag (Supernova): fallender Sinus + kurzes tiefes Rauschen. */
  thud() {
    const c = this.ctx;
    if (!c || !this.master) return;
    const t = c.currentTime;
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(28, t + 1.4);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.5, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + 1.7);
    const len = Math.floor(c.sampleRate * 0.6), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
    const n = c.createBufferSource(); n.buffer = buf;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 220;
    const ng = c.createGain(); ng.gain.value = 0.35;
    n.connect(lp).connect(ng).connect(c.destination); n.start(t);
  }

  /** Alles abbauen (Seite verlassen, App im Hintergrund, Ton ausgeschaltet). */
  dispose() {
    const c = this.ctx, nodes = [this.osc, this.osc2, this.lfo], master = this.master;
    this.ctx = null;
    this.osc = this.osc2 = this.lfo = null; this.lfoGain = this.master = this.tremolo = null;
    if (!c) return;
    try { master?.gain.setTargetAtTime(0, c.currentTime, 0.05); } catch { /* ignorieren */ }
    setTimeout(() => {
      for (const n of nodes) { try { n?.stop(); } catch { /* schon gestoppt */ } }
      void c.close().catch(() => {});
    }, 200);
  }
}
