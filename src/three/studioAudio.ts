/**
 * 100% Procedural Web Audio API Automotive Sound Design Engine (Zero External Files / Zero 404s).
 * Synthesizes damped door/hood/trunk latch thuds, precision switchgear clicks, and a live
 * 1.6L Smartstream inline-4 starter crank + continuous RPM-tracking exhaust/intake hum.
 */
class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  // Continuous 1.6L inline-4 engine oscillators & resonator nodes
  private engineActive = false;
  private oscPrimary: OscillatorNode | null = null;
  private oscHarmonic: OscillatorNode | null = null;
  private oscSub: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return null;
      try {
        this.ctx = new AudioCtor();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) {
      this.stopEngineSound();
    }
  }

  /** Crisp low-amplitude metallic switchgear detent click for finishes & camera presets */
  public playDetentClick() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1450, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.022);

    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.024);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.028);
  }

  /** Realistic damped automotive door / hood / trunk latch thud */
  public playPanelThud(opening: boolean) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // 1. Metallic latch click transient
    const clickOsc = ctx.createOscillator();
    const clickGain = ctx.createGain();
    clickOsc.type = 'square';
    clickOsc.frequency.setValueAtTime(opening ? 980 : 620, now);
    clickOsc.frequency.exponentialRampToValueAtTime(180, now + 0.03);
    clickGain.gain.setValueAtTime(0.04, now);
    clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
    clickOsc.connect(clickGain);
    clickGain.connect(ctx.destination);
    clickOsc.start(now);
    clickOsc.stop(now + 0.035);

    // 2. Deep damped sheet-metal door thump (stronger on close)
    const thumpOsc = ctx.createOscillator();
    const thumpFilter = ctx.createBiquadFilter();
    const thumpGain = ctx.createGain();

    thumpOsc.type = 'sine';
    const startHz = opening ? 96 : 84;
    const endHz = opening ? 48 : 36;
    const dur = opening ? 0.11 : 0.17;
    thumpOsc.frequency.setValueAtTime(startHz, now + 0.01);
    thumpOsc.frequency.exponentialRampToValueAtTime(endHz, now + dur);

    thumpFilter.type = 'lowpass';
    thumpFilter.frequency.setValueAtTime(opening ? 220 : 170, now);

    thumpGain.gain.setValueAtTime(0.001, now);
    thumpGain.gain.linearRampToValueAtTime(opening ? 0.09 : 0.16, now + 0.016);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    thumpOsc.connect(thumpFilter);
    thumpFilter.connect(thumpGain);
    thumpGain.connect(ctx.destination);
    thumpOsc.start(now);
    thumpOsc.stop(now + dur + 0.01);
  }

  /** Brief 1.6L starter motor crank burst when firing up the engine */
  private playStarterCrank(ctx: AudioContext) {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.linearRampToValueAtTime(145, now + 0.12);
    osc.frequency.linearRampToValueAtTime(118, now + 0.22);
    osc.frequency.linearRampToValueAtTime(165, now + 0.34);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(280, now);
    filter.Q.setValueAtTime(2.2, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  /** Smooth RPM-coupled 1.6L 4-cylinder inline-4 idle/rev audio synthesizer */
  public updateEngine(running: boolean, rpm: number) {
    if (!running || this.muted) {
      if (this.engineActive) {
        this.stopEngineSound();
      }
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const clampedRpm = Math.max(650, Math.min(6400, rpm || 780));
    // 4-stroke inline-4 fires 2 cylinders per crankshaft revolution: f = (RPM / 60) * 2
    const firingHz = (clampedRpm / 60) * 2;
    const loadNorm = (clampedRpm - 650) / (6400 - 650);

    if (!this.engineActive) {
      this.engineActive = true;
      this.playStarterCrank(ctx);

      const primary = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      primary.type = 'sawtooth';
      harmonic.type = 'triangle';
      sub.type = 'sine';

      primary.frequency.setValueAtTime(firingHz, now);
      harmonic.frequency.setValueAtTime(firingHz * 2, now);
      sub.frequency.setValueAtTime(firingHz * 0.5, now);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(140 + loadNorm * 480, now);
      filter.Q.setValueAtTime(3.2, now);

      const primaryGain = ctx.createGain();
      primaryGain.gain.value = 0.52;
      const harmonicGain = ctx.createGain();
      harmonicGain.gain.value = 0.28;
      const subGain = ctx.createGain();
      subGain.gain.value = 0.55;

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.042 + loadNorm * 0.038, now + 0.32);

      primary.connect(primaryGain).connect(filter);
      harmonic.connect(harmonicGain).connect(filter);
      sub.connect(subGain).connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      primary.start(now);
      harmonic.start(now);
      sub.start(now);

      this.oscPrimary = primary;
      this.oscHarmonic = harmonic;
      this.oscSub = sub;
      this.engineFilter = filter;
      this.engineGain = gain;
      return;
    }

    if (this.oscPrimary && this.oscHarmonic && this.oscSub && this.engineFilter && this.engineGain) {
      this.oscPrimary.frequency.setTargetAtTime(firingHz, now, 0.08);
      this.oscHarmonic.frequency.setTargetAtTime(firingHz * 2, now, 0.08);
      this.oscSub.frequency.setTargetAtTime(firingHz * 0.5, now, 0.08);
      this.engineFilter.frequency.setTargetAtTime(145 + loadNorm * 560, now, 0.09);
      this.engineGain.gain.setTargetAtTime(0.042 + loadNorm * 0.042, now, 0.1);
    }
  }

  public stopEngineSound() {
    this.engineActive = false;
    const ctx = this.ctx;
    if (ctx && this.engineGain) {
      const now = ctx.currentTime;
      try {
        this.engineGain.gain.cancelScheduledValues(now);
        this.engineGain.gain.setTargetAtTime(0.0005, now, 0.06);
      } catch {
        // Ignore teardown errors
      }
    }
    const p = this.oscPrimary;
    const h = this.oscHarmonic;
    const s = this.oscSub;
    this.oscPrimary = null;
    this.oscHarmonic = null;
    this.oscSub = null;
    this.engineFilter = null;
    this.engineGain = null;

    window.setTimeout(() => {
      try {
        p?.stop();
        h?.stop();
        s?.stop();
        p?.disconnect();
        h?.disconnect();
        s?.disconnect();
      } catch {
        // Already stopped
      }
    }, 180);
  }

  public dispose() {
    this.stopEngineSound();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

export const studioAudio = new StudioAudioEngine();
