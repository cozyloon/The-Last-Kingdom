/** Music and ambience are synthesised; combat and item sounds are CC0 recordings, with a synthesised stand-in until (or unless) each one loads. */
const SAMPLES = ['swing', 'swing2', 'swing3', 'magic1', 'spell', 'sword-unsheathe', 'metal-small1', 'metal-small2', 'metal-small3', 'metal-ringing', 'coin', 'coin2', 'coin3',
  'bottle', 'bubble', 'chainmail1', 'cloth', 'interface1', 'giant1', 'giant2', 'giant3', 'ogre1', 'ogre2', 'ogre3', 'shade1', 'shade2', 'shade3', 'mnstr1', 'mnstr2', 'mnstr3', 'mnstr4', 'mnstr5'];
export class GameAudio {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private sfx!: GainNode;
  private verb!: ConvolverNode;
  private noiseBuf!: AudioBuffer;
  private nextT = 0;
  private step = 0;
  private note = 3;
  private nextChirp = 0;
  private droneOsc: OscillatorNode[] = [];
  private root = 146.83;
  private scale = [0, 1, 4, 5, 7, 8, 11, 12, 13, 16];
  private stepDur = 0.3;
  private buf = new Map<string, AudioBuffer>();
  intensity = 0; // 0 calm .. 1 combat
  muted = false;
  /** Volume settings, 0..1 each, kept between sessions. */
  vol = { master: 0.85, music: 0.5, sfx: 0.9 };

  constructor() {
    try { Object.assign(this.vol, JSON.parse(localStorage.getItem('the-last-kingdom-volume') || '{}')); } catch { /* keep defaults */ }
  }
  setVolume(kind: 'master' | 'music' | 'sfx', v: number) {
    this.vol[kind] = Math.max(0, Math.min(1, v));
    try { localStorage.setItem('the-last-kingdom-volume', JSON.stringify(this.vol)); } catch { /* ignore */ }
    if (!this.ctx) return;
    if (kind === 'master') this.master.gain.value = this.muted ? 0 : this.vol.master; else this[kind].gain.value = this.vol[kind];
  }

  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const AC: typeof AudioContext | undefined = window.AudioContext || (window as any).webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.connect(ctx.destination);
    this.master = ctx.createGain(); this.master.gain.value = this.vol.master; this.master.connect(comp);

    // a generated stone-hall impulse gives every sound a shared space
    const len = Math.floor(ctx.sampleRate * 2.4); const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    this.verb = ctx.createConvolver(); this.verb.buffer = ir;
    const wet = ctx.createGain(); wet.gain.value = 0.32; this.verb.connect(wet); wet.connect(this.master);

    this.music = ctx.createGain(); this.music.gain.value = this.vol.music; this.music.connect(this.master); this.music.connect(this.verb);
    this.sfx = ctx.createGain(); this.sfx.gain.value = this.vol.sfx; this.sfx.connect(this.master); this.sfx.connect(this.verb);

    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0); let last = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = last * 0.6 + w * 0.4; d[i] = w * 0.6 + last * 0.8; }

    // drone: tonic and fifth
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 240;
    const dg = ctx.createGain(); dg.gain.value = 0.085; lp.connect(dg); dg.connect(this.music);
    for (const r of [0.5, 0.503, 0.75]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = this.root * r; o.connect(lp); o.start(); this.droneOsc.push(o); }

    // night wind
    const wind = ctx.createBufferSource(); wind.buffer = this.noiseBuf; wind.loop = true;
    const wf = ctx.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 420; wf.Q.value = 0.6;
    const wg = ctx.createGain(); wg.gain.value = 0.045; wind.connect(wf); wf.connect(wg); wg.connect(this.master); wind.start();
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.09; const lg = ctx.createGain(); lg.gain.value = 220; lfo.connect(lg); lg.connect(wf.frequency); lfo.start();

    for (const n of SAMPLES) void fetch(`./assets/sfx/${n}.wav`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((a) => ctx.decodeAudioData(a)).then((b) => this.buf.set(n, b)).catch(() => { /* the synthesised version stays in use */ });

    this.nextT = ctx.currentTime + 0.2;
    setInterval(() => this.schedule(), 120);
  }

  /** Each chapter has its own mode, key and tempo. */
  setRegion(m: { root: number; scale: number[]; step: number }) {
    this.root = m.root; this.scale = m.scale; this.stepDur = m.step; this.note = 3;
    [0.5, 0.503, 0.75].forEach((r, i) => { if (this.droneOsc[i]) this.droneOsc[i].frequency.value = m.root * r; });
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx) this.master.gain.value = this.muted ? 0 : this.vol.master;
    return this.muted;
  }

  private tone(f: number, dur: number, type: OscillatorType, vol: number, dest: AudioNode, when = 0, slideTo = 0, attack = 0.008) {
    const ctx = this.ctx!; const t = ctx.currentTime + when;
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
    return o;
  }

  private noise(dur: number, vol: number, type: BiquadFilterType, freq: number, dest: AudioNode, when = 0, q = 1, sweepTo = 0) {
    const ctx = this.ctx!; const t = ctx.currentTime + when;
    const s = ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  /** Bamboo-flute voice: soft attack, vibrato, a breath of noise. */
  private flute(f: number, dur: number, vol: number, when: number) {
    const ctx = this.ctx!; const o = this.tone(f, dur, 'sine', vol, this.music, when, 0, 0.09);
    const v = ctx.createOscillator(); v.frequency.value = 5.2; const vg = ctx.createGain(); vg.gain.value = f * 0.012;
    v.connect(vg); vg.connect(o.frequency); v.start(ctx.currentTime + when); v.stop(ctx.currentTime + when + dur + 0.1);
    this.tone(f * 2, dur * 0.7, 'sine', vol * 0.22, this.music, when, 0, 0.12);
    this.tone(f * 3, dur * 0.4, 'sine', vol * 0.07, this.music, when, 0, 0.12);
    this.noise(0.16, vol * 0.5, 'bandpass', f * 2, this.music, when, 2);
  }

  /** Hand drum: a pitched skin thump with a slap of noise on top. */
  private drum(f: number, vol: number, when: number, slap = 0.5) {
    this.tone(f * 1.9, 0.2, 'sine', vol, this.music, when, f * 0.75, 0.003);
    this.tone(f * 3.1, 0.07, 'triangle', vol * 0.4, this.music, when, f * 1.6, 0.002);
    this.noise(0.05, vol * slap, 'bandpass', 1400 + f * 4, this.music, when, 1.5);
  }

  private schedule() {
    const ctx = this.ctx; if (!ctx || ctx.state !== 'running') return;
    const S = this.scale, I = this.intensity; const dur = this.stepDur - I * 0.05;
    while (this.nextT < ctx.currentTime + 0.4) {
      const when = this.nextT - ctx.currentTime; const s = this.step % 16;
      if (s % 2 === 0 && Math.random() < (I > 0.5 ? 0.7 : 0.45)) {
        this.note = Math.max(0, Math.min(S.length - 1, this.note + Math.floor(Math.random() * 5) - 2));
        this.flute(this.root * 2 * Math.pow(2, S[this.note] / 12), 1.1 + Math.random() * 0.9, 0.085, when);
      }
      const dv = 0.08 + I * 0.42;
      if ([0, 3, 6, 8, 11, 14].includes(s)) this.drum(s === 0 || s === 8 ? 62 : 84, dv, when, 0.3);
      if (I > 0.25 && s % 2 === 1) this.drum(210, dv * 0.45, when, 0.9);
      if (I > 0.6 && [2, 7, 10, 13, 15].includes(s)) this.drum(150, dv * 0.6, when, 0.7);
      if (I > 0.75 && s === 0) { this.tone(this.root * 0.5, 1.4, 'sawtooth', 0.07, this.music, when, 0, 0.2); this.tone(this.root * 0.75, 1.4, 'sawtooth', 0.05, this.music, when, 0, 0.2); }
      this.nextT += dur; this.step++;
    }
    // crickets, and now and then a distant bird
    if (ctx.currentTime > this.nextChirp) {
      this.nextChirp = ctx.currentTime + 0.7 + Math.random() * 2.2;
      const f = 3900 + Math.random() * 900, v = 0.012 + Math.random() * 0.012;
      for (let i = 0; i < 4 + Math.floor(Math.random() * 4); i++) this.tone(f, 0.035, 'sine', v, this.master, i * 0.062);
      if (Math.random() < 0.12) { const b = 900 + Math.random() * 500; this.tone(b, 0.25, 'sine', 0.02, this.verb, 0.3, b * 1.5, 0.05); this.tone(b * 1.4, 0.3, 'sine', 0.018, this.verb, 0.6, b * 0.9, 0.05); }
    }
  }

  private ok() { return !!this.ctx && this.ctx.state === 'running'; }
  /** Plays one of the named recordings (picked at random); false if none has loaded, so the caller can synthesise instead. */
  private play(names: string[], vol = 1, rate = 1, when = 0): boolean {
    const b = this.buf.get(names[Math.floor(Math.random() * names.length)]); if (!b || !this.ok()) return false;
    const ctx = this.ctx!; const s = ctx.createBufferSource(); s.buffer = b; s.playbackRate.value = rate * (0.94 + Math.random() * 0.12);
    const g = ctx.createGain(); g.gain.value = vol; s.connect(g); g.connect(this.sfx); s.start(ctx.currentTime + when);
    return true;
  }
  /** Steel ringing: a handful of inharmonic partials. */
  private clang(vol: number, pitch = 1) {
    for (const [f, d] of [[1180, 0.22], [1930, 0.16], [2890, 0.11], [4320, 0.07]]) this.tone(f * pitch * (0.97 + Math.random() * 0.06), d, 'sine', vol * 0.5, this.sfx, 0, 0, 0.002);
  }
  swing() { if (this.ok() && !this.play(['swing', 'swing2', 'swing3'], 0.5)) this.noise(0.2, 0.3, 'bandpass', 700, this.sfx, 0, 1.4, 3200); }
  hit() { if (!this.ok()) return; this.noise(0.1, 0.5, 'lowpass', 900, this.sfx, 0, 1, 200); this.tone(120, 0.14, 'sine', 0.4, this.sfx, 0, 50, 0.002); if (!this.play(['metal-small1', 'metal-small2', 'metal-small3'], 0.45)) this.clang(0.12, 0.9 + Math.random() * 0.3); }
  crit() { if (!this.ok()) return; this.hit(); if (!this.play(['metal-ringing'], 0.5)) this.clang(0.3, 1.5); this.tone(70, 0.3, 'sine', 0.5, this.sfx, 0, 35, 0.003); }
  hurt() { if (!this.ok()) return; this.tone(170, 0.25, 'sawtooth', 0.2, this.sfx, 0, 80); this.noise(0.14, 0.4, 'lowpass', 600, this.sfx); this.tone(90, 0.2, 'sine', 0.4, this.sfx, 0, 45); }
  step_() { if (this.ok()) this.noise(0.06, 0.07, 'lowpass', 500 + Math.random() * 300, this.sfx, 0, 1, 150); }
  whirl() { if (this.ok()) for (let i = 0; i < 3; i++) if (!this.play(['swing', 'swing2', 'swing3'], 0.5, 0.85, i * 0.28)) this.noise(0.3, 0.26, 'bandpass', 450, this.sfx, i * 0.28, 1.2, 2600); }
  bow() { if (!this.ok()) return; this.tone(320, 0.14, 'triangle', 0.25, this.sfx, 0, 110, 0.002); this.noise(0.16, 0.2, 'bandpass', 2600, this.sfx, 0.02, 3, 900); }
  bolt() { if (!this.ok() || this.play(['magic1'], 0.3, 1.5)) return; this.tone(900, 0.3, 'sine', 0.16, this.sfx, 0, 300); this.tone(1350, 0.25, 'triangle', 0.08, this.sfx, 0, 500); this.noise(0.2, 0.1, 'highpass', 3000, this.sfx); }
  fire() { if (!this.ok()) return; this.noise(0.7, 0.45, 'lowpass', 2600, this.sfx, 0, 1, 250); this.tone(200, 0.5, 'sawtooth', 0.09, this.sfx, 0, 55); }
  nova() { if (!this.ok()) return; this.play(['magic1'], 0.5, 0.7); this.noise(0.6, 0.4, 'bandpass', 300, this.sfx, 0, 1, 2400); this.tone(110, 0.6, 'sine', 0.4, this.sfx, 0, 40); }
  ward() { if (this.ok() && !this.play(['spell'], 0.5)) [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.9, 'sine', 0.1, this.sfx, i * 0.06, 0, 0.05)); }
  slam() { if (!this.ok()) return; this.tone(85, 0.6, 'sine', 0.8, this.sfx, 0, 26, 0.003); this.noise(0.5, 0.6, 'lowpass', 450, this.sfx, 0, 1, 70); this.noise(0.25, 0.25, 'bandpass', 2200, this.sfx, 0.02, 1); }
  roar() { if (!this.ok() || this.play(['ogre1', 'ogre2', 'ogre3'], 0.6)) return; for (const f of [118, 131, 177]) this.tone(f, 1.0, 'sawtooth', 0.16, this.sfx, 0, f * 0.6, 0.08); this.noise(0.9, 0.3, 'bandpass', 500, this.sfx, 0, 0.8, 250); }
  dodge() { if (this.ok()) this.noise(0.22, 0.22, 'highpass', 1400, this.sfx, 0, 1, 500); }
  arrow() { if (this.ok()) this.noise(0.14, 0.18, 'bandpass', 3000, this.sfx, 0, 4, 1200); }
  death(ghost = false) { if (!this.ok() || this.play(ghost ? ['shade1', 'shade2', 'shade3'] : ['mnstr1', 'mnstr2', 'mnstr3', 'mnstr4', 'mnstr5'], 0.4)) return; this.tone(220, 0.45, 'sawtooth', 0.12, this.sfx, 0, 45); this.noise(0.35, 0.22, 'lowpass', 800, this.sfx, 0, 1, 120); }
  pickup() { if (!this.ok() || this.play(['cloth'], 0.6)) return; this.tone(880, 0.09, 'sine', 0.14, this.sfx); this.tone(1320, 0.16, 'sine', 0.12, this.sfx, 0.07); }
  rare() { if (this.ok()) [660, 880, 1100, 1320].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.12, this.sfx, i * 0.07)); }
  potion() { if (!this.ok() || this.play(['bubble', 'bottle'], 0.7)) return; this.tone(300, 0.35, 'sine', 0.2, this.sfx, 0, 700); this.noise(0.25, 0.08, 'bandpass', 1800, this.sfx, 0, 6, 900); }
  levelUp() { if (this.ok()) [293.7, 370, 440, 587.3, 740].forEach((f, i) => { this.tone(f, 0.8, 'triangle', 0.16, this.sfx, i * 0.11); this.tone(f * 2, 0.6, 'sine', 0.06, this.sfx, i * 0.11); }); }
  quest() { if (this.ok()) [392, 523.3, 659.3].forEach((f, i) => this.tone(f, 0.9, 'sine', 0.16, this.sfx, i * 0.16, 0, 0.03)); }
  portal() { if (!this.ok()) return; this.play(['spell'], 0.5, 0.6); this.tone(120, 1.6, 'sine', 0.3, this.sfx, 0, 900, 0.3); this.noise(1.5, 0.2, 'bandpass', 400, this.sfx, 0, 2, 5000); }
  click() { if (this.ok() && !this.play(['interface1'], 0.4)) this.tone(520, 0.05, 'square', 0.05, this.sfx); }
  coin() { if (this.ok() && !this.play(['coin', 'coin2', 'coin3'], 0.5)) this.pickup(); }
  equip() { if (this.ok() && !this.play(['chainmail1', 'sword-unsheathe'], 0.6)) this.pickup(); }
  bossRoar() { if (this.ok() && !this.play(['giant1', 'giant2', 'giant3'], 0.9, 0.85)) this.roar(); }
}
