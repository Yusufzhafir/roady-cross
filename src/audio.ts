import { SPECIES, type SpeciesId } from './sim/content';
import type { HornId } from './render/vehicles';

type Wave = OscillatorType;

interface Tone {
  f: number;
  /** Glide to this frequency by the end. */
  to?: number;
  at?: number;
  len?: number;
  gain?: number;
  wave?: Wave;
  attack?: number;
  /** Lowpass cutoff. */
  cut?: number;
  vibrato?: [rate: number, depth: number];
  /** Bandpass centre, for vowel-like animal voices. */
  vowel?: number;
}

const midi = (n: number) => 440 * 2 ** ((n - 69) / 12);

/** Every sound is synthesised, so there is nothing to download. */
export class Sound {
  private ctx: AudioContext | null = null;
  private sfx!: GainNode;
  private music!: GainNode;
  private noise!: AudioBuffer;
  private strings = new Map<number, AudioBuffer>();
  private rumble: GainNode | null = null;
  private timer = 0;
  private beat = 0;
  private nextBeat = 0;
  private sfxOn = true;
  private musicOn = true;
  private calm = 1;
  private cornRun = 0;
  private cornAt = 0;

  /** Browsers only allow audio after a tap or key press. */
  unlock() {
    if (this.ctx) {
      if (this.ctx.state !== 'running' && !document.hidden) void this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;
    const master = ctx.createDynamicsCompressor();
    master.threshold.value = -14;
    master.ratio.value = 5;
    master.connect(ctx.destination);
    this.sfx = ctx.createGain();
    this.sfx.gain.value = this.sfxOn ? 0.8 : 0;
    this.sfx.connect(master);
    this.music = ctx.createGain();
    this.music.gain.value = this.musicOn ? 0.34 : 0;
    this.music.connect(master);
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.startRumble();
    this.nextBeat = ctx.currentTime + 0.15;
    this.timer = window.setInterval(() => this.schedule(), 60);
    void ctx.resume();
  }

  configure(sfx: boolean, music: boolean) {
    this.sfxOn = sfx;
    this.musicOn = music;
    if (!this.ctx) return;
    this.sfx.gain.setTargetAtTime(sfx ? 0.8 : 0, this.ctx.currentTime, 0.03);
    this.music.gain.setTargetAtTime(music ? 0.34 * this.calm : 0, this.ctx.currentTime, 0.1);
  }

  /** Quiets the band behind menus, pauses and crashes. */
  duck(level: number) {
    this.calm = level;
    this.configure(this.sfxOn, this.musicOn);
  }

  suspend(hidden: boolean) {
    if (!this.ctx) return;
    if (hidden) void this.ctx.suspend();
    else void this.ctx.resume();
  }

  private tone(t: Tone, out: AudioNode = this.sfx) {
    const { ctx } = this;
    if (!ctx) return;
    const { len = 0.15, gain = 0.2, attack = 0.005 } = t;
    const start = ctx.currentTime + (t.at ?? 0);
    const osc = ctx.createOscillator();
    osc.type = t.wave ?? 'square';
    osc.frequency.setValueAtTime(t.f, start);
    if (t.to) osc.frequency.exponentialRampToValueAtTime(t.to, start + len);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(gain, start + attack);
    amp.gain.setValueAtTime(gain, start + Math.max(attack, len * 0.6));
    amp.gain.exponentialRampToValueAtTime(0.0001, start + len);
    let node: AudioNode = osc;
    if (t.cut || t.vowel) {
      const filter = ctx.createBiquadFilter();
      filter.type = t.vowel ? 'bandpass' : 'lowpass';
      filter.frequency.value = t.vowel ?? t.cut!;
      filter.Q.value = t.vowel ? 2.2 : 0.7;
      node = node.connect(filter);
    }
    if (t.vibrato) {
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      lfo.frequency.value = t.vibrato[0];
      depth.gain.value = t.vibrato[1];
      lfo.connect(depth).connect(osc.frequency);
      lfo.start(start);
      lfo.stop(start + len);
    }
    node.connect(amp).connect(out);
    osc.start(start);
    osc.stop(start + len + 0.02);
  }

  private hiss(len: number, gain: number, from: number, to: number, at = 0, type: BiquadFilterType = 'bandpass', out: AudioNode = this.sfx) {
    const { ctx } = this;
    if (!ctx) return;
    const start = ctx.currentTime + at;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(from, start);
    filter.frequency.exponentialRampToValueAtTime(to, start + len);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, start);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + len);
    src.connect(filter).connect(amp).connect(out);
    src.start(start, Math.random() * 0.5);
    src.stop(start + len + 0.02);
  }

  hop() {
    const f = 88 + Math.random() * 14;
    this.tone({ f, to: f * 1.9, len: 0.11, gain: 0.17, wave: 'sawtooth', cut: 520 });
    this.hiss(0.05, 0.05, 1400, 700, 0.09);
  }

  bump() {
    this.tone({ f: 170, to: 70, len: 0.1, gain: 0.28, wave: 'triangle' });
    this.hiss(0.05, 0.12, 900, 400);
  }

  corn() {
    // Consecutive pickups climb a scale.
    const now = performance.now();
    this.cornRun = now - this.cornAt < 2500 ? Math.min(7, this.cornRun + 1) : 0;
    this.cornAt = now;
    const n = 79 + [0, 2, 4, 7, 9, 12, 14, 16][this.cornRun];
    this.tone({ f: midi(n), len: 0.08, gain: 0.22, wave: 'triangle' });
    this.tone({ f: midi(n + 7), at: 0.06, len: 0.18, gain: 0.22, wave: 'triangle' });
  }

  power() {
    [67, 71, 74, 79].forEach((n, i) => this.tone({ f: midi(n), at: i * 0.055, len: 0.16, gain: 0.12, wave: 'square', cut: 2600 }));
  }

  nitro() {
    this.hiss(1.1, 0.35, 500, 3200);
    this.tone({ f: 90, to: 420, len: 1, gain: 0.16, wave: 'sawtooth', cut: 1200 });
  }

  close() {
    this.hiss(0.22, 0.2, 700, 2600);
    this.tone({ f: midi(83), at: 0.08, len: 0.12, gain: 0.08, wave: 'triangle' });
  }

  crash(heavy = false) {
    this.hiss(0.5, 0.65, 2400, 180, 0, 'lowpass');
    this.tone({ f: 190, to: 38, len: 0.4, gain: 0.5, wave: 'triangle' });
    [0.02, 0.09, 0.2].forEach((at, i) => this.tone({ f: 900 - i * 210, to: 500 - i * 90, at, len: 0.09, gain: 0.08, wave: 'square', cut: 3000 }));
    // A lone hubcap settling.
    [0.85, 0.99, 1.1, 1.19, 1.26, 1.32].forEach((at, i) => this.tone({ f: 1250 + i * 40, at, len: 0.07, gain: 0.05, wave: 'triangle' }));
    if (heavy) this.tone({ f: 70, to: 30, len: 0.8, gain: 0.5, wave: 'sine' });
  }

  splash() {
    this.hiss(0.6, 0.95, 1800, 320);
    for (let i = 0; i < 7; i++) this.tone({ f: 260 + Math.random() * 260, to: 620 + Math.random() * 300, at: 0.25 + i * 0.12, len: 0.07, gain: 0.08, wave: 'sine' });
  }

  shades() {
    this.tone({ f: midi(55), len: 0.12, gain: 0.16, wave: 'sawtooth', cut: 900 });
    this.tone({ f: midi(62), at: 0.12, len: 0.45, gain: 0.16, wave: 'sawtooth', cut: 1100, vibrato: [6, 5] });
  }

  shutter() {
    this.hiss(0.04, 0.3, 5000, 2500);
    this.hiss(0.05, 0.25, 3500, 1800, 0.09);
  }

  warnBell() {
    for (let i = 0; i < 5; i++) this.tone({ f: i % 2 ? 660 : 830, at: i * 0.27, len: 0.22, gain: 0.07, wave: 'triangle' });
  }

  henFall() {
    this.tone({ f: 1500, to: 240, len: 1.6, gain: 0.12, wave: 'sine' });
  }

  click() {
    this.tone({ f: 520, to: 760, len: 0.05, gain: 0.12, wave: 'triangle' });
  }

  deny() {
    this.tone({ f: 196, len: 0.1, gain: 0.12, cut: 900 });
    this.tone({ f: 165, at: 0.11, len: 0.16, gain: 0.12, cut: 900 });
  }

  fanfare(big = false) {
    const notes = big ? [67, 71, 74, 79, 78, 79, 83] : [67, 74, 79];
    notes.forEach((n, i) => {
      this.tone({ f: midi(n), at: i * 0.1, len: i === notes.length - 1 ? 0.5 : 0.13, gain: 0.12, wave: 'sawtooth', cut: 2400 });
      this.tone({ f: midi(n - 12), at: i * 0.1, len: i === notes.length - 1 ? 0.5 : 0.13, gain: 0.09, wave: 'square', cut: 1200 });
    });
  }

  crack(step: number) {
    this.hiss(0.07, 0.4, 3600 - step * 500, 1400);
    this.tone({ f: 420 + step * 130, to: 210, len: 0.08, gain: 0.2, wave: 'triangle' });
  }

  peck() {
    this.tone({ f: 620, to: 300, len: 0.05, gain: 0.16, wave: 'triangle' });
  }

  /** Low, continuous ground shake for stampedes. */
  setRumble(level: number) {
    if (this.rumble && this.ctx) this.rumble.gain.setTargetAtTime(level * 0.75, this.ctx.currentTime, 0.08);
  }

  private startRumble() {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    src.playbackRate.value = 0.35;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 130;
    this.rumble = ctx.createGain();
    this.rumble.gain.value = 0;
    src.connect(filter).connect(this.rumble).connect(this.sfx);
    src.start();
  }

  animal(id: SpeciesId, gain = 1, at = 0) {
    const g = (v: number) => v * gain;
    const r = 0.92 + Math.random() * 0.16;
    switch (SPECIES[id].voice) {
      case 'cluck':
        [0, 0.12, 0.23].forEach((d, i) => this.tone({ f: (i === 2 ? 640 : 430) * r, to: (i === 2 ? 980 : 330) * r, at: at + d, len: i === 2 ? 0.2 : 0.07, gain: g(0.45), wave: 'sawtooth', vowel: 1300 }));
        break;
      case 'quack':
        [0, 0.15].forEach((d) => this.tone({ f: 330 * r, to: 240 * r, at: at + d, len: 0.11, gain: g(0.42), wave: 'sawtooth', vowel: 1150 }));
        break;
      case 'oink':
        [0, 0.13].forEach((d) => this.tone({ f: 150 * r, to: 260 * r, at: at + d, len: 0.1, gain: g(0.5), wave: 'sawtooth', vowel: 720, vibrato: [48, 40] }));
        break;
      case 'baa':
        this.tone({ f: 390 * r, to: 330 * r, at, len: 0.55, gain: g(0.36), wave: 'sawtooth', vowel: 1250, vibrato: [13, 26] });
        break;
      case 'moo':
        this.tone({ f: 118 * r, to: 164 * r, at, len: 0.35, gain: g(0.42), wave: 'sawtooth', cut: 520, attack: 0.08 });
        this.tone({ f: 164 * r, to: 104 * r, at: at + 0.33, len: 0.6, gain: g(0.42), wave: 'sawtooth', cut: 620, attack: 0.02 });
        break;
      case 'honk':
        [0, 0.17].forEach((d) => this.tone({ f: 430 * r, to: 350 * r, at: at + d, len: 0.13, gain: g(0.42), wave: 'sawtooth', vowel: 860 }));
        break;
      case 'neigh':
        this.tone({ f: 1050 * r, to: 420 * r, at, len: 0.75, gain: g(0.3), wave: 'sawtooth', vowel: 1500, vibrato: [15, 90] });
        break;
      case 'squeak':
        [0, 0.1].forEach((d) => this.tone({ f: 1200 * r, to: 1900 * r, at: at + d, len: 0.07, gain: g(0.12), wave: 'triangle' }));
        break;
      case 'growl':
        this.tone({ f: 82 * r, to: 60 * r, at, len: 0.6, gain: g(0.55), wave: 'sawtooth', cut: 460, vibrato: [27, 24], attack: 0.05 });
        break;
      case 'gobble':
        for (let i = 0; i < 6; i++) this.tone({ f: (620 - i * 38) * r, to: (450 - i * 30) * r, at: at + i * 0.06, len: 0.05, gain: g(0.32), wave: 'sawtooth', vowel: 1000 });
        break;
      case 'warble':
        this.tone({ f: 520 * r, to: 1300 * r, at, len: 0.4, gain: g(0.16), wave: 'sine', vibrato: [18, 180] });
        break;
    }
  }

  horn(id: HornId) {
    const chord = (notes: number[], at: number, len: number, gain = 0.13, cut = 1900) =>
      notes.forEach((f) => this.tone({ f, at, len, gain, wave: 'sawtooth', cut, attack: 0.012 }));
    const tune = (notes: number[], step: number, wave: Wave, gain: number, len = step * 1.5) =>
      notes.forEach((n, i) => n && this.tone({ f: midi(n), at: i * step, len, gain, wave }));
    switch (id) {
      case 'beep': chord([466, 587], 0, 0.1); chord([466, 587], 0.15, 0.24); break;
      case 'taxi': chord([415, 523], 0, 0.09); chord([415, 523], 0.12, 0.09); chord([415, 523], 0.24, 0.3); break;
      case 'siren': this.tone({ f: 620, to: 1180, len: 0.26, gain: 0.15, cut: 2400 }); this.tone({ f: 1180, to: 620, at: 0.26, len: 0.26, gain: 0.15, cut: 2400 }); break;
      case 'truck': chord([185, 233, 277], 0, 0.5, 0.15, 1300); break;
      case 'bus': chord([233, 294], 0, 0.16, 0.16, 1200); chord([233, 294], 0.2, 0.32, 0.16, 1200); break;
      case 'jingle': tune([79, 76, 72, 76, 79, 84], 0.085, 'triangle', 0.17, 0.2); break;
      case 'putt': for (let i = 0; i < 4; i++) this.tone({ f: 130, to: 74, at: i * 0.1, len: 0.08, gain: 0.3, wave: 'sawtooth', cut: 700 }); chord([220, 277], 0.4, 0.22, 0.13, 1000); break;
      case 'air': chord([311, 370, 466], 0, 0.55, 0.13, 2600); break;
      case 'race': this.tone({ f: 180, to: 760, len: 0.42, gain: 0.2, wave: 'sawtooth', cut: 2200 }); this.tone({ f: 420, to: 900, at: 0.4, len: 0.2, gain: 0.16, wave: 'sawtooth', cut: 2200 }); break;
      case 'mariachi': tune([67, 72, 76, 79, 0, 76, 79], 0.085, 'sawtooth', 0.09); tune([64, 67, 72, 76, 0, 72, 76], 0.085, 'sawtooth', 0.07); break;
      case 'squeak': this.tone({ f: 900, to: 1500, len: 0.09, gain: 0.16, wave: 'triangle' }); this.tone({ f: 1500, to: 820, at: 0.1, len: 0.13, gain: 0.16, wave: 'triangle' }); break;
      case 'bubbles': for (let i = 0; i < 7; i++) this.tone({ f: 300 + Math.random() * 300, to: 800 + Math.random() * 500, at: i * 0.055, len: 0.06, gain: 0.18, wave: 'sine' }); break;
      case 'boing': this.tone({ f: 130, to: 420, len: 0.5, gain: 0.26, wave: 'triangle', vibrato: [19, 70] }); break;
      case 'quack': this.animal('duck', 1.1); break;
      case 'ding': this.tone({ f: 1760, len: 0.6, gain: 0.16, wave: 'sine' }); this.tone({ f: 3520, len: 0.3, gain: 0.06, wave: 'sine' }); break;
      case 'cluck': this.animal('chicken', 1.1); break;
      case 'bells': for (let i = 0; i < 5; i++) for (const f of [2093, 2637, 3136]) this.tone({ f: f * (1 + Math.random() * 0.01), at: i * 0.1, len: 0.12, gain: 0.045, wave: 'triangle' }); break;
      case 'warble': this.tone({ f: 380, to: 940, len: 0.6, gain: 0.16, wave: 'sine', vibrato: [11, 140] }); break;
      case 'whistle': this.tone({ f: 740, len: 0.4, gain: 0.12, wave: 'triangle', vibrato: [7, 12] }); this.tone({ f: 932, len: 0.4, gain: 0.12, wave: 'triangle', vibrato: [7, 12] }); break;
      case 'rooster':
        [[520, 720, 0, 0.13], [720, 700, 0.15, 0.12], [760, 1020, 0.29, 0.2], [1020, 560, 0.5, 0.42]].forEach(([f, to, at, len]) => this.tone({ f, to, at, len, gain: 0.75, wave: 'sawtooth', vowel: 1600, vibrato: [22, 18] }));
        break;
    }
  }

  /** One plucked banjo string (Karplus-Strong), rendered once per pitch. */
  private string(note: number): AudioBuffer {
    const cached = this.strings.get(note);
    if (cached) return cached;
    const ctx = this.ctx!;
    const rate = ctx.sampleRate;
    const period = Math.round(rate / midi(note));
    const out = ctx.createBuffer(1, Math.floor(rate * 0.9), rate);
    const data = out.getChannelData(0);
    for (let i = 0; i < period; i++) data[i] = Math.random() * 2 - 1;
    for (let i = period; i < data.length; i++) data[i] = (data[i - period] * 0.52 + data[i - period + 1] * 0.48) * 0.988;
    this.strings.set(note, out);
    return out;
  }

  private pluck(note: number, at: number, gain: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.string(note);
    const amp = ctx.createGain();
    amp.gain.value = gain;
    src.connect(amp).connect(this.music);
    src.start(at);
  }

  /** A looping sixteen-bar bluegrass tune: banjo roll, bass, brushes and a sparse lead. */
  private schedule() {
    const ctx = this.ctx!;
    if (ctx.state !== 'running') return;
    // After a background pause, start again from now instead of rushing to catch up.
    if (this.nextBeat < ctx.currentTime - 0.3) this.nextBeat = ctx.currentTime + 0.05;
    const eighth = 60 / 132 / 2;
    while (this.nextBeat < ctx.currentTime + 0.25) {
      const step = this.beat % 8;
      const bar = Math.floor(this.beat / 8) % 16;
      const root = [55, 55, 60, 55, 55, 52, 57, 62, 55, 55, 60, 60, 55, 62, 55, 55][bar];
      const minor = root === 52 || root === 57;
      const triad = [0, minor ? 3 : 4, 7, 12];
      const t = this.nextBeat + (step % 2 ? 0.014 : 0);
      if (this.musicOn) {
        const roll = [0, 1, 2, 3, 1, 2, 3, 2][step];
        this.pluck(root + 12 + triad[roll], t, step % 4 === 0 ? 0.5 : 0.3);
        if (step === 0 || step === 4) this.tone({ f: midi(root - 12 - (step === 4 ? 5 : 0)), at: t - ctx.currentTime, len: 0.24, gain: 0.42, wave: 'triangle' }, this.music);
        if (step % 2 === 1) this.hiss(0.05, step % 4 === 3 ? 0.17 : 0.08, 7000, 5000, t - ctx.currentTime, 'highpass', this.music);
        if (step === 2 || step === 6) this.hiss(0.08, 0.15, 1900, 1200, t - ctx.currentTime, 'bandpass', this.music);
        const lead: Record<number, (number | null)[]> = {
          4: [79, null, 76, null, 74, null, 71, 74], 5: [76, null, null, 74, 71, null, 67, null],
          6: [69, null, 72, null, 76, null, 74, 72], 7: [74, null, null, null, 78, null, 74, null],
          12: [83, null, 81, 79, null, 76, 74, null], 13: [78, null, 74, null, 81, null, 78, null], 14: [79, null, null, 74, null, 71, 67, null],
        };
        const note = lead[bar]?.[step];
        if (note) this.pluck(note, t, 0.55);
      }
      this.nextBeat += eighth;
      this.beat++;
    }
  }

  dispose() {
    window.clearInterval(this.timer);
    void this.ctx?.close();
  }
}
