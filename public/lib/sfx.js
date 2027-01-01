const STORAGE_KEY = "mmduet_sfx_enabled";

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = this.#loadPref();
  }

  #loadPref() {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      return saved === null ? true : saved !== "false";
    } catch {
      return true;
    }
  }

  #savePref() {
    try {
      window.localStorage.setItem(STORAGE_KEY, String(this.enabled));
    } catch {
      // Ignore storage errors (private mode / quota)
    }
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
  }

  toggle() {
    this.enabled = !this.enabled;
    this.#savePref();
    if (this.enabled) this.unlock();
    return this.enabled;
  }

  ready() {
    return this.enabled && this.ctx && this.ctx.state === "running";
  }

  tone(freq, dur, type = "triangle", gainPeak = 0.08, endFreq = null) {
    if (!this.ready()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  noiseBurst(dur = 0.25, gainPeak = 0.1) {
    if (!this.ready()) return;
    const now = this.ctx.currentTime;
    const bufferSize = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(280, now + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
  }

  playClash() {
    this.tone(180, 0.42, "sawtooth", 0.09, 42);
    this.tone(620, 0.18, "triangle", 0.06, 120);
    this.noiseBurst(0.28, 0.12);
  }

  playClick() {
    this.tone(520, 0.06, "sine", 0.045, 720);
  }

  playBounce(freq = 380) {
    this.tone(freq, 0.07, "triangle", 0.05, freq * 0.72);
  }

  playHit(pitch = 1) {
    this.tone(320 * pitch, 0.09, "square", 0.045, 520 * pitch);
  }

  playGoal() {
    this.tone(190, 0.28, "sawtooth", 0.08, 65);
    this.noiseBurst(0.18, 0.08);
  }

  playMatch() {
    this.tone(523.25, 0.12, "triangle", 0.06, 659.25);
    setTimeout(() => this.tone(783.99, 0.18, "triangle", 0.06, 1046.5), 75);
  }

  playWin() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => this.tone(n, 0.22, "triangle", 0.065), idx * 90);
    });
  }
}

export const sfx = new SoundEngine();
