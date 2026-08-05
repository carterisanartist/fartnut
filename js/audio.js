export class AudioBus {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.labMode = false;
    this.master = null;
  }

  ensure() {
    if (this.ctx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.labMode ? 0.12 : 0.35;
    this.master.connect(this.ctx.destination);
  }

  resume() {
    this.ensure();
    if (this.ctx?.state === "suspended") this.ctx.resume();
  }

  setMuted(m) {
    this.muted = m;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  setLabMode(on) {
    this.labMode = on;
    if (this.master) this.master.gain.value = on ? 0.12 : 0.35;
  }

  tone(freq, dur, type = "sine", gain = 0.2, slide = 0) {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const vol = gain * (this.labMode ? 0.45 : 1);
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  noiseBurst(dur, gain = 0.15, filterFreq = 400) {
    if (this.muted || !this.ctx) return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    const vol = gain * (this.labMode ? 0.4 : 1);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + dur);
  }

  fart() {
    this.resume();
    this.noiseBurst(0.22, 0.22, 280);
    this.tone(90, 0.18, "sawtooth", 0.08, -40);
  }

  chiliFart() {
    this.resume();
    this.noiseBurst(0.28, 0.24, 500);
    this.tone(160, 0.2, "square", 0.07, -80);
  }

  silentFart() {
    this.resume();
    this.tone(70, 0.35, "sine", 0.04, -20);
    this.noiseBurst(0.4, 0.06, 160);
  }

  dash() {
    this.resume();
    this.tone(520, 0.08, "triangle", 0.05, -200);
    this.noiseBurst(0.08, 0.08, 1200);
  }

  pickup() {
    this.resume();
    this.tone(660, 0.07, "square", 0.05);
    setTimeout(() => this.tone(880, 0.08, "square", 0.05), 50);
  }

  hit() {
    this.resume();
    this.tone(220, 0.08, "square", 0.08, -120);
    this.noiseBurst(0.08, 0.1, 900);
  }

  death() {
    this.resume();
    this.tone(180, 0.25, "sawtooth", 0.1, -120);
    this.tone(90, 0.35, "triangle", 0.08, -50);
  }

  reload() {
    this.resume();
    this.tone(420, 0.05, "square", 0.04);
    setTimeout(() => this.tone(520, 0.06, "square", 0.04), 60);
  }

  streak() {
    this.resume();
    [523, 659, 784].forEach((f, i) => setTimeout(() => this.tone(f, 0.1, "triangle", 0.06), i * 70));
  }

  win() {
    this.resume();
    [523, 659, 784, 1046].forEach((f, i) => {
      setTimeout(() => this.tone(f, 0.18, "triangle", 0.08), i * 120);
    });
  }

  lose() {
    this.resume();
    [392, 349, 294, 220].forEach((f, i) => {
      setTimeout(() => this.tone(f, 0.22, "sawtooth", 0.06), i * 140);
    });
  }
}
