/* ==========================================================================
   Aerolith — procedural score & sound.
   No audio files: a slow pad, sparse pentatonic plucks, wind, and synthesized
   feedback. Everything starts on the first user gesture.
   ========================================================================== */

const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);

const CHORDS = [
  [45, 52, 59, 64], // Am7
  [41, 48, 55, 60], // Fmaj7
  [48, 55, 59, 64], // Cmaj7
  [43, 50, 55, 62], // G
];

const PENTA = [69, 72, 74, 76, 79, 81, 84, 86];

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.music = null;
    this.muted = false;
    this.started = false;
    this.timer = null;
    this.chordIndex = 0;
    this.nextChordAt = 0;
    this.nextArpAt = 0;
    this.arpStep = 0;
    this.volume = 0.85;
  }

  init() {
    if (this.ctx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;
    this.master.connect(this.ctx.destination);

    this.music = this.ctx.createGain();
    this.music.gain.value = 0.5;
    this.music.connect(this.master);

    // a little room
    this.delay = this.ctx.createDelay(1.2);
    this.delay.delayTime.value = 0.42;
    this.feedback = this.ctx.createGain();
    this.feedback.gain.value = 0.32;
    this.delay.connect(this.feedback);
    this.feedback.connect(this.delay);
    this.delay.connect(this.music);
  }

  start() {
    this.init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    if (this.started) return;
    this.started = true;
    this.startWind();
    this.nextChordAt = this.ctx.currentTime + 0.2;
    this.nextArpAt = this.ctx.currentTime + 2.4;
    this.timer = setInterval(() => this.schedule(), 200);
  }

  startWind() {
    const ctx = this.ctx;
    const len = 4 * ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      d[i] = last * 3.2;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 480;
    filter.Q.value = 0.6;
    const gain = ctx.createGain();
    gain.gain.value = 0.05;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.028;
    lfo.connect(lfoGain).connect(gain.gain);
    lfo.start();
    src.connect(filter).connect(gain).connect(this.master);
    src.start();
    this.wind = gain;
  }

  schedule() {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    while (this.nextChordAt < now + 0.8) {
      this.playChord(this.nextChordAt);
      this.nextChordAt += 9;
    }
    while (this.nextArpAt < now + 0.8) {
      this.playArp(this.nextArpAt);
      this.nextArpAt += 1.65;
    }
  }

  playChord(t) {
    const notes = CHORDS[this.chordIndex % CHORDS.length];
    this.chordIndex++;
    const dur = 9.4;
    notes.forEach((n, i) => {
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.value = midi(n);
      const detune = ctx.createOscillator();
      detune.frequency.value = 0.1 + i * 0.05;
      const detuneGain = ctx.createGain();
      detuneGain.gain.value = 2.5;
      detune.connect(detuneGain).connect(osc.detune);
      detune.start(t);
      detune.stop(t + dur);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 620 + i * 90;
      filter.Q.value = 0.8;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.032 / (1 + i * 0.35), t + 2.4);
      g.gain.linearRampToValueAtTime(0.0001, t + dur);

      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (pan) pan.pan.value = -0.45 + i * 0.3;

      osc.connect(filter);
      if (pan) filter.connect(pan).connect(g);
      else filter.connect(g);
      g.connect(this.music);
      osc.start(t);
      osc.stop(t + dur + 0.1);
    });
  }

  playArp(t) {
    const ctx = this.ctx;
    const n = PENTA[(this.arpStep * 3 + (this.arpStep % 2)) % PENTA.length];
    this.arpStep++;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = midi(n);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.032, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
    osc.connect(g);
    g.connect(this.music);
    const send = ctx.createGain();
    send.gain.value = 0.55;
    g.connect(send).connect(this.delay);
    osc.start(t);
    osc.stop(t + 1.5);
  }

  /* --------------------------------------------------------------- sfx */

  tone({ freq = 440, to = null, dur = 0.18, type = 'sine', gain = 0.12, delay = 0, sweep = 'exp' }) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  noise({ dur = 0.2, gain = 0.08, freq = 900, q = 1, delay = 0 }) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(f).connect(g).connect(this.master);
    src.start(t);
  }

  jump() {
    this.tone({ freq: 330, to: 660, dur: 0.16, type: 'triangle', gain: 0.1 });
    this.noise({ dur: 0.1, gain: 0.03, freq: 1600 });
  }
  doubleJump() {
    this.tone({ freq: 520, to: 980, dur: 0.2, type: 'triangle', gain: 0.09 });
    this.tone({ freq: 780, to: 1240, dur: 0.18, type: 'sine', gain: 0.05, delay: 0.03 });
  }
  land(power = 1) {
    this.noise({ dur: 0.14, gain: 0.05 * power, freq: 260, q: 0.8 });
    this.tone({ freq: 120, to: 70, dur: 0.12, type: 'sine', gain: 0.06 * power });
  }
  collect() {
    this.tone({ freq: 880, dur: 0.1, type: 'sine', gain: 0.08 });
    this.tone({ freq: 1320, dur: 0.18, type: 'sine', gain: 0.06, delay: 0.07 });
    this.tone({ freq: 1760, dur: 0.22, type: 'sine', gain: 0.035, delay: 0.14 });
  }
  check() {
    [0, 0.09, 0.18].forEach((d, i) => this.tone({ freq: midi(69 + i * 3), dur: 0.3, type: 'sine', gain: 0.06, delay: d }));
  }
  bounce() {
    this.tone({ freq: 180, to: 720, dur: 0.3, type: 'sine', gain: 0.11 });
    this.noise({ dur: 0.18, gain: 0.05, freq: 600 });
  }
  hurt() {
    this.tone({ freq: 420, to: 90, dur: 0.34, type: 'sawtooth', gain: 0.08 });
    this.noise({ dur: 0.2, gain: 0.06, freq: 320 });
  }
  fall() {
    this.tone({ freq: 300, to: 60, dur: 0.7, type: 'sine', gain: 0.08 });
  }
  wake() {
    [60, 64, 67, 72, 76, 79].forEach((n, i) => this.tone({ freq: midi(n), dur: 0.9, type: 'sine', gain: 0.05, delay: i * 0.12 }));
    this.noise({ dur: 1.2, gain: 0.03, freq: 2400 });
  }
  win() {
    [72, 76, 79, 84, 88].forEach((n, i) => this.tone({ freq: midi(n), dur: 0.8, type: 'triangle', gain: 0.06, delay: i * 0.16 }));
  }
  click() {
    this.tone({ freq: 660, to: 880, dur: 0.08, type: 'sine', gain: 0.05 });
  }

  setMuted(m) {
    this.muted = m;
    if (!this.master) return;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.linearRampToValueAtTime(m ? 0 : this.volume, t + 0.15);
  }

  dispose() {
    if (this.timer) clearInterval(this.timer);
  }
}
