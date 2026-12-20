/** Music and ambience are synthesised; combat and item sounds are CC0 recordings, with a synthesised stand-in until (or unless) each one loads. */
const SAMPLES = ['swing', 'swing2', 'swing3', 'magic1', 'spell', 'sword-unsheathe', 'metal-small1', 'metal-small2', 'metal-small3', 'metal-ringing', 'coin', 'coin2', 'coin3',
  'bottle', 'bubble', 'chainmail1', 'cloth', 'interface1', 'giant1', 'giant2', 'giant3', 'ogre1', 'ogre2', 'ogre3', 'shade1', 'shade2', 'shade3', 'mnstr1', 'mnstr2', 'mnstr3', 'mnstr4', 'mnstr5'];
/** The score changes with the scene: each place, a fight, a great foe, a flight and a told tale have their own music. */
export type Mood = 'explore' | 'town' | 'jungle' | 'desert' | 'dungeon' | 'story' | 'flight' | 'battle' | 'elite' | 'boss';
const TEMPO: Record<Mood, number> = { explore: 1, town: 1.15, jungle: 1.05, desert: 1.1, dungeon: 1.5, story: 1.3, flight: 0.82, battle: 0.72, elite: 0.66, boss: 0.6 };
const DRONE: Record<Mood, number> = { explore: 0.085, town: 0.04, jungle: 0.06, desert: 0.07, dungeon: 0.13, story: 0.05, flight: 0.05, battle: 0.09, elite: 0.1, boss: 0.12 };
const FIGHT = new Set<Mood>(['battle', 'elite', 'boss']);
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
  /** What the game is showing now; the score follows it (a fight's music lingers a moment after the last blow). */
  mood: Mood = 'explore';
  private cur: Mood = 'explore';
  private moodT = 0;
  private brass!: BiquadFilterNode;
  private droneGain!: GainNode;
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
    const dg = (this.droneGain = ctx.createGain()); dg.gain.value = 0.085; lp.connect(dg); dg.connect(this.music);
    this.brass = ctx.createBiquadFilter(); this.brass.type = 'lowpass'; this.brass.frequency.value = 1150; this.brass.connect(this.music);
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

  /** Plucked string (veena-like): a bright start that dies away quickly. */
  private pluck(f: number, vol: number, when: number) {
    this.tone(f, 0.9, 'triangle', vol, this.music, when, 0, 0.004);
    this.tone(f * 2, 0.4, 'sine', vol * 0.35, this.music, when, 0, 0.004);
    this.tone(f * 3.01, 0.2, 'sine', vol * 0.15, this.music, when, 0, 0.004);
  }
  /** Temple bell: inharmonic partials that ring on. */
  private bell(f: number, vol: number, when: number) {
    for (const [r, d] of [[1, 2.6], [2.76, 1.7], [5.4, 1], [8.9, 0.5]]) this.tone(f * r, d, 'sine', vol / Math.sqrt(r), this.music, when, 0, 0.003);
  }
  /** Held voices that swell and fade. */
  private pad(f: number, dur: number, vol: number, when: number) {
    this.tone(f, dur, 'triangle', vol, this.music, when, 0, dur * 0.3);
    this.tone(f * 1.006, dur, 'sine', vol, this.music, when, 0, dur * 0.3);
  }
  /** War horn. */
  private horn(f: number, dur: number, vol: number, when: number) {
    this.tone(f, dur, 'sawtooth', vol, this.brass, when, 0, 0.07);
    this.tone(f * 1.005, dur, 'sawtooth', vol * 0.8, this.brass, when, 0, 0.07);
    this.tone(f * 0.5, dur, 'sawtooth', vol * 0.6, this.brass, when, 0, 0.07);
  }
  private bass(f: number, dur: number, vol: number, when: number) {
    this.tone(f, dur, 'sawtooth', vol, this.brass, when, 0, 0.01);
    this.tone(f, dur, 'sine', vol, this.music, when, 0, 0.01);
  }

  /** The score turns to a new scene: the bar starts over and the change is marked. */
  private enter(m: Mood) {
    const ctx = this.ctx!, was = this.cur, R = this.root; this.cur = m; this.step = 0; this.nextT = ctx.currentTime + 0.15;
    this.droneGain.gain.setTargetAtTime(DRONE[m], ctx.currentTime, 0.8);
    if (FIGHT.has(m) && (!FIGHT.has(was) || m === 'boss')) {
      for (let i = 0; i < 6; i++) this.drum(70 + i * 9, 0.22 + i * 0.05, i * 0.022 * (6 - i * 0.4), 0.5);
      this.horn(R * (m === 'boss' ? 0.5 : 1), m === 'boss' ? 2.6 : 1.1, 0.08, 0);
      if (m === 'boss') { this.tone(R * 0.25, 3, 'sawtooth', 0.1, this.brass, 0, 0, 0.3); this.noise(2.2, 0.07, 'highpass', 4000, this.music, 0); }
    } else if (m === 'story') this.bell(R * 4, 0.035, 0);
    else if (m === 'town') [0, 4, 7].forEach((n, i) => this.pluck(R * 2 * Math.pow(2, this.scale[n] / 12), 0.06, i * 0.16));
    else if (m === 'dungeon') { this.bell(R, 0.05, 0); this.tone(R * 0.25, 3, 'sine', 0.12, this.music, 0, 0, 0.5); }
    else if (m === 'flight') [0, 2, 4, 7, 9].forEach((n, i) => this.pluck(R * 2 * Math.pow(2, this.scale[n] / 12), 0.06, i * 0.09));
    else if (FIGHT.has(was)) this.flute(R * 2, 2.4, 0.07, 0.1);
  }

  private schedule() {
    const ctx = this.ctx; if (!ctx || ctx.state !== 'running') return;
    if (this.mood === this.cur) this.moodT = ctx.currentTime;
    else if (!(FIGHT.has(this.cur) && !FIGHT.has(this.mood)) || ctx.currentTime - this.moodT > 2.5) this.enter(this.mood);
    const M = this.cur, S = this.scale, R = this.root; const dur = this.stepDur * TEMPO[M];
    const hz = (i: number, oct = 1) => R * oct * Math.pow(2, S[Math.max(0, Math.min(S.length - 1, i))] / 12);
    const walk = (span = 2) => (this.note = Math.max(0, Math.min(S.length - 1, this.note + Math.floor(Math.random() * (span * 2 + 1)) - span)));
    while (this.nextT < ctx.currentTime + 0.4) {
      const when = Math.max(0, this.nextT - ctx.currentTime); const s = this.step % 16, bar = Math.floor(this.step / 16);
      switch (M) {
        case 'explore': // the open road: flute over a walking drum
          if (s % 2 === 0 && Math.random() < 0.45) this.flute(hz(walk(), 2), 1.1 + Math.random() * 0.9, 0.085, when);
          if ([0, 3, 6, 8, 11, 14].includes(s)) this.drum(s % 8 === 0 ? 62 : 84, 0.09, when, 0.3);
          break;
        case 'town': // a safe place: plucked strings, no drums
          if (s % 2 === 0) this.pluck(hz([0, 2, 4, 7, 4, 2, 4, 2][s / 2]), 0.06, when);
          if (s === 0 && bar % 2 === 0) this.flute(hz(walk(1), 2), 2.6, 0.06, when);
          if (s === 8 && Math.random() < 0.5) this.bell(hz(4, 4), 0.018, when);
          break;
        case 'jungle': // rain forest: slow flute, log drums, birds
          if (s % 4 === 0 && Math.random() < 0.5) this.flute(hz(walk(), 2), 1.8, 0.07, when);
          if ([0, 5, 10, 13].includes(s)) this.drum(260, 0.07, when, 0.2);
          if (s === 8) this.drum(58, 0.1, when, 0.2);
          if (Math.random() < 0.07) { const b = 1800 + Math.random() * 900; this.tone(b, 0.18, 'sine', 0.02, this.verb, when, b * 1.4, 0.03); this.tone(b * 1.2, 0.14, 'sine', 0.016, this.verb, when + 0.22, b, 0.03); }
          break;
        case 'desert': // dry sands: a lone string and a frame drum
          if (s % 2 === 0 && Math.random() < 0.6) { const n = walk(1); this.pluck(hz(n), 0.085, when); if (Math.random() < 0.35) this.pluck(hz(n + 1), 0.05, when + dur * 0.5); }
          if ([0, 6, 10].includes(s)) this.drum(74, 0.12, when, 0.25);
          if (s === 3 || s === 13) this.drum(190, 0.06, when, 0.8);
          break;
        case 'dungeon': // under the earth: bells, a held dissonance, a heartbeat
          if (s === 0) this.pad(hz(bar % 2 ? 1 : 0, 0.5), dur * 15, 0.05, when);
          if (s % 4 === 2 && Math.random() < 0.45) this.bell(hz(walk(2), 2), 0.03, when);
          if (s === 0 || s === 2) this.drum(42, 0.14, when, 0.05);
          break;
        case 'story': // a tale being told: held voices and a slow string
          if (s === 0) { this.pad(hz(0), dur * 16, 0.04, when); this.pad(hz(4), dur * 16, 0.03, when); this.pad(hz(bar % 2 ? 5 : 2), dur * 16, 0.025, when); }
          if (s % 4 === 0) this.pluck(hz(walk(1), 2), 0.06, when);
          if (s === 12 && bar % 2) this.flute(hz(this.note, 2), 2.2, 0.05, when);
          break;
        case 'flight': // on the Dandu Monara: a rising run of strings, high flute, shakers
          this.pluck(hz([0, 2, 4, 7, 9, 7, 4, 2][s % 8], 2), s % 4 === 0 ? 0.06 : 0.04, when);
          if (s === 0) { this.flute(hz(walk(1), 4), dur * 10, 0.045, when); this.pad(hz(0), dur * 16, 0.035, when); }
          if (s % 2 === 1) this.noise(0.04, 0.035, 'highpass', 6000, this.music, when);
          if (s % 8 === 0) this.drum(66, 0.12, when, 0.3);
          break;
        default: { // a fight, a champion, a great foe: war drums, a driving bass, horns
          const lvl = M === 'boss' ? 2 : M === 'elite' ? 1 : 0, dv = 0.3 + lvl * 0.07;
          if ([0, 3, 6, 8, 11, 14].includes(s) || (lvl === 2 && s % 4 === 0)) this.drum(s % 8 === 0 ? 58 : 80, dv, when, 0.35);
          if (s % 2 === 1) this.drum(210, dv * 0.45, when, 0.9);
          if ([2, 7, 10, 13, 15].includes(s)) this.drum(150, dv * 0.6, when, 0.7);
          if (bar % 4 === 3 && s >= 12) this.drum(110 + (s - 12) * 20, dv * 0.8, when + dur * 0.5, 0.6);
          if (s % 2 === 0 || lvl > 0) this.bass(hz(lvl === 2 && s % 8 >= 6 ? 1 : 0, 0.5), dur * 0.9, 0.08 + lvl * 0.015, when);
          if (s === 0) this.horn(hz(bar % 2 ? (lvl ? 1 : 4) : 0), dur * (lvl === 2 ? 7 : 3), 0.07, when);
          if (lvl >= 1 && s === 8) this.horn(hz(bar % 2 ? 4 : 3), dur * 3, 0.06, when);
          if (lvl === 2) { if (s === 0) { this.pad(hz(0, 2), dur * 16, 0.035, when); this.pad(hz(bar % 2 ? 1 : 4, 2), dur * 16, 0.03, when); if (bar % 2 === 0) this.noise(1.6, 0.05, 'highpass', 5000, this.music, when); } }
          else if (s % 4 === 2 && Math.random() < 0.5) this.flute(hz(walk(), 2), 0.5, 0.07, when);
        }
      }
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
