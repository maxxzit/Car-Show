// Car sounds made live with the Web Audio API (no audio files): door thunk, starter and a V8-style engine.
export class CarSound {
  constructor() { this.ctx = null; this.on = false; this.engine = null; this.rev = 0; }
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
      this.ctx = new AC(); this.master = this.ctx.createGain(); this.master.gain.value = 0.55; this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }
  noise() {
    if (this._noise) return this._noise;
    const c = this.ctx, b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return (this._noise = b);
  }
  setEnabled(v) { this.on = v; if (v) this.ensure(); else this.stopEngine(true); }
  thunk(delay = 0) {
    if (!this.on) return; const c = this.ensure(); if (!c) return; const t = c.currentTime + delay;
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.2);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.4);
    const n = c.createBufferSource(); n.buffer = this.noise(); const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 1.4;
    const ng = c.createGain(); ng.gain.setValueAtTime(0.35, t); ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
    n.connect(f).connect(ng).connect(this.master); n.start(t); n.stop(t + 0.1);
  }
  whir(delay = 0) { // door strut
    if (!this.on) return; const c = this.ensure(); if (!c) return; const t = c.currentTime + delay;
    const n = c.createBufferSource(); n.buffer = this.noise(); const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 4;
    f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(900, t + 0.9);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.08, t + 0.15); g.gain.linearRampToValueAtTime(0.0001, t + 1.0);
    n.connect(f).connect(g).connect(this.master); n.start(t); n.stop(t + 1.05);
  }
  startEngine() {
    if (!this.on) return; const c = this.ensure(); if (!c || this.engine) return; const t = c.currentTime;
    // starter motor
    const n = c.createBufferSource(); n.buffer = this.noise(); const lf = c.createBiquadFilter(); lf.type = 'lowpass'; lf.frequency.value = 700;
    const cg = c.createGain(); cg.gain.value = 0;
    const crank = c.createOscillator(); crank.type = 'square'; crank.frequency.value = 9; const cdepth = c.createGain(); cdepth.gain.value = 0.18;
    crank.connect(cdepth).connect(cg.gain);
    const env = c.createGain(); env.gain.setValueAtTime(1, t); env.gain.setValueAtTime(1, t + 0.7); env.gain.linearRampToValueAtTime(0, t + 0.8);
    n.connect(lf).connect(cg).connect(env).connect(this.master); n.start(t); n.stop(t + 0.85); crank.start(t); crank.stop(t + 0.85);
    // engine: three detuned oscillators, firing pulses, low-pass and soft clipping
    const e = { oscs: [], t0: t + 0.7 };
    const out = c.createGain(); out.gain.setValueAtTime(0.0001, e.t0); out.gain.exponentialRampToValueAtTime(0.5, e.t0 + 0.08);
    const shaper = c.createWaveShaper(); const curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(x * 2.2); } shaper.curve = curve;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2;
    const pulse = c.createGain(); pulse.gain.value = 0.6; const lfo = c.createOscillator(); lfo.type = 'sine'; const ld = c.createGain(); ld.gain.value = 0.4;
    lfo.connect(ld).connect(pulse.gain);
    for (const [type, mul, gain] of [['sawtooth', 1, 0.5], ['square', 0.5, 0.35], ['sawtooth', 2.01, 0.18]]) {
      const o = c.createOscillator(); o.type = type; const g = c.createGain(); g.gain.value = gain; o.connect(g).connect(pulse); o.start(e.t0); e.oscs.push([o, mul]);
    }
    pulse.connect(shaper).connect(lp).connect(out).connect(this.master); lfo.start(e.t0);
    Object.assign(e, { out, lp, lfo });
    this.engine = e; this.setRev(0.55, 0.25, e.t0); this.setRev(0.02, 1.1, e.t0 + 0.35);
  }
  setRev(r, ramp = 0.15, at) {
    const e = this.engine; if (!e) return; const c = this.ctx; const t = at ?? c.currentTime; this.rev = r;
    const f0 = 34 + r * 130;
    for (const [o, mul] of e.oscs) { o.frequency.cancelScheduledValues(t); o.frequency.setTargetAtTime(f0 * mul, t, ramp / 3); }
    e.lfo.frequency.setTargetAtTime(f0 / 2, t, ramp / 3);
    e.lp.frequency.setTargetAtTime(260 + r * 2200, t, ramp / 3);
  }
  stopEngine(quick) {
    const e = this.engine; if (!e) return; this.engine = null; const c = this.ctx, t = c.currentTime, d = quick ? 0.05 : 0.6;
    e.out.gain.cancelScheduledValues(t); e.out.gain.setValueAtTime(e.out.gain.value, t); e.out.gain.exponentialRampToValueAtTime(0.0001, t + d);
    for (const [o] of e.oscs) o.stop(t + d + 0.05); e.lfo.stop(t + d + 0.05);
  }
  running() { return !!this.engine; }
}
