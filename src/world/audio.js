// 东林漫游 — 程序化音频（WebAudio 合成，无外部素材）
// 风声底噪、白天鸟鸣 / 夜晚虫鸣、脚步、盖章风铃、对话提示音、界面点击

export class AudioEngine {
  constructor(volume = 0.7) {
    this.ctx = null;
    this.enabled = false;
    this.volume = volume;
    this.master = null;
    this.night = 0;      // 0 白天 → 1 夜晚
    this.ambTimer = 1.5;
    this.moving = 0;
    this.ready = false;
  }

  /** 必须在用户手势里调用（首次点击「开始漫游」时） */
  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = (this.ctx = new AC());
      const master = (this.master = ctx.createGain());
      master.gain.value = this.volume;
      master.connect(ctx.destination);

      // ---- 2 秒粉噪缓冲
      const len = Math.floor(ctx.sampleRate * 2);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.2;
      }
      this.noiseBuf = buf;

      // ---- 风：带通粉噪 + 慢速 LFO
      const wind = ctx.createBufferSource();
      wind.buffer = buf; wind.loop = true;
      const bp = (this.windFilter = ctx.createBiquadFilter());
      bp.type = 'bandpass'; bp.frequency.value = 360; bp.Q.value = 0.55;
      const wg = (this.windGain = ctx.createGain());
      wg.gain.value = 0.075;
      wind.connect(bp); bp.connect(wg); wg.connect(master);
      wind.start();
      const lfo = ctx.createOscillator();
      lfo.type = 'sine'; lfo.frequency.value = 0.085;
      const lg = ctx.createGain(); lg.gain.value = 0.038;
      lfo.connect(lg); lg.connect(wg.gain); lfo.start();
      const lfo2 = ctx.createOscillator();
      lfo2.frequency.value = 0.031;
      const lg2 = ctx.createGain(); lg2.gain.value = 90;
      lfo2.connect(lg2); lg2.connect(bp.frequency); lfo2.start();

      this.enabled = true;
      this.ready = true;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch (e) {
      console.warn('[audio] init failed', e);
    }
  }

  setVolume(v) {
    this.volume = v;
    if (this.master) {
      try { this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); } catch (e) { this.master.gain.value = v; }
    }
  }

  setNight(n) { this.night = n; }

  update(dt) {
    if (!this.enabled || !this.ctx) return;
    // 环境声事件：白天鸟鸣，夜晚虫鸣
    this.ambTimer -= dt;
    if (this.ambTimer <= 0) {
      const n = this.night;
      if (Math.random() > n * 0.85) this._chirp();
      else if (Math.random() < 0.75) this._cricket();
      this.ambTimer = 1.6 + Math.random() * 4.2;
    }
  }

  // ------------------------------------------------------------------ 内部合成器
  _env(g, t0, a, peak, dec) {
    g.gain.cancelScheduledValues(t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + dec);
  }

  _tone({ type = 'sine', f0 = 440, f1 = null, dur = 0.18, gain = 0.1, attack = 0.008, delay = 0, pan = 0 }) {
    if (!this.enabled || !this.ctx) return;
    const ctx = this.ctx, t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t0);
    if (f1 && f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    const g = ctx.createGain();
    this._env(g, t0, attack, gain, dur);
    let node = g;
    if (pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      g.connect(p); node = p;
    }
    osc.connect(g); node.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.12);
  }

  _burst({ dur = 0.09, gain = 0.14, type = 'bandpass', f0 = 300, f1 = null, q = 1.0, delay = 0 }) {
    if (!this.enabled || !this.ctx || !this.noiseBuf) return;
    const ctx = this.ctx, t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const flt = ctx.createBiquadFilter();
    flt.type = type; flt.Q.value = q;
    flt.frequency.setValueAtTime(f0, t0);
    if (f1) flt.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(flt); flt.connect(g); g.connect(this.master);
    src.start(t0, Math.random() * 1.5); src.stop(t0 + dur + 0.05);
  }

  // ------------------------------------------------------------------ 对外音效
  /** 脚步：一声闷响 + 一点鞋底摩擦 */
  footstep(run = false) {
    if (!this.enabled) return;
    const k = run ? 1.35 : 1.0;
    this._burst({ dur: 0.085, gain: 0.11 * k, type: 'bandpass', f0: 190 + Math.random() * 70, f1: 90, q: 1.1 });
    this._burst({ dur: 0.045, gain: 0.035 * k, type: 'highpass', f0: 2400 + Math.random() * 900, q: 0.7 });
  }

  /** 草地的沙沙声（用于草坪区域） */
  rustle() {
    if (!this.enabled) return;
    this._burst({ dur: 0.12, gain: 0.045, type: 'highpass', f0: 3200, q: 0.5 });
  }

  /** 打卡：四声清亮的钟琴 */
  chime() {
    if (!this.enabled) return;
    const notes = [659.25, 783.99, 987.77, 1318.51];
    notes.forEach((f, i) => {
      this._tone({ type: 'sine', f0: f, dur: 1.15, gain: 0.13, attack: 0.006, delay: 0.075 * i, pan: (i - 1.5) * 0.12 });
      this._tone({ type: 'sine', f0: f * 2.01, dur: 0.5, gain: 0.035, attack: 0.004, delay: 0.075 * i });
      this._tone({ type: 'triangle', f0: f * 0.5, dur: 0.7, gain: 0.04, attack: 0.01, delay: 0.075 * i });
    });
  }

  /** 全部完成：一小段上行旋律 */
  fanfare() {
    if (!this.enabled) return;
    const seq = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    seq.forEach((f, i) => {
      this._tone({ type: 'sine', f0: f, dur: 1.5, gain: 0.11, attack: 0.01, delay: i * 0.13 });
      this._tone({ type: 'triangle', f0: f * 1.5, dur: 1.0, gain: 0.03, attack: 0.01, delay: i * 0.13 + 0.02 });
    });
  }

  /** 对话打字机的小提示音 */
  blip() {
    if (!this.enabled) return;
    const f = 520 + Math.random() * 140;
    this._tone({ type: 'triangle', f0: f, f1: f * 0.92, dur: 0.045, gain: 0.035, attack: 0.004 });
  }

  /** 界面点击 */
  click() {
    if (!this.enabled) return;
    this._tone({ type: 'sine', f0: 880, f1: 620, dur: 0.07, gain: 0.06, attack: 0.003 });
  }

  /** 时段切换的柔和提示 */
  whoosh() {
    if (!this.enabled) return;
    this._burst({ dur: 0.7, gain: 0.06, type: 'bandpass', f0: 260, f1: 1400, q: 0.8 });
    this._tone({ type: 'sine', f0: 392, f1: 587.33, dur: 0.5, gain: 0.045, attack: 0.08 });
  }

  jump() {
    if (!this.enabled) return;
    this._burst({ dur: 0.12, gain: 0.07, type: 'bandpass', f0: 420, f1: 900, q: 0.7 });
  }

  // ------------------------------------------------------------------ 环境声
  _chirp() {
    const ctx = this.ctx;
    const base = 2300 + Math.random() * 1900;
    const pan = Math.random() * 1.6 - 0.8;
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const t0 = ctx.currentTime + i * (0.11 + Math.random() * 0.05);
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const fa = base * (0.92 + Math.random() * 0.2), fb = fa * (1.12 + Math.random() * 0.22);
      osc.frequency.setValueAtTime(fa, t0);
      osc.frequency.exponentialRampToValueAtTime(fb, t0 + 0.055);
      osc.frequency.exponentialRampToValueAtTime(fa * 0.96, t0 + 0.1);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.022, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.1);
      let out = g;
      if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; }
      osc.connect(g); out.connect(this.master);
      osc.start(t0); osc.stop(t0 + 0.14);
    }
  }

  _cricket() {
    const ctx = this.ctx;
    const base = 4100 + Math.random() * 700;
    const pan = Math.random() * 1.6 - 0.8;
    const pulses = 3 + Math.floor(Math.random() * 4);
    for (let i = 0; i < pulses; i++) {
      const t0 = ctx.currentTime + i * 0.055;
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(base, t0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.012, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.04);
      const flt = ctx.createBiquadFilter();
      flt.type = 'bandpass'; flt.frequency.value = base; flt.Q.value = 6;
      let out = g;
      if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; }
      osc.connect(flt); flt.connect(g); out.connect(this.master);
      osc.start(t0); osc.stop(t0 + 0.06);
    }
  }
}
