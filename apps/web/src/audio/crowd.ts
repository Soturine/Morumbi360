/**
 * Ambiente sonoro de torcida SINTETIZADO (ruído filtrado + ondulações), sem gravações de terceiros.
 * Só inicia após ação explícita do usuário. Ilustrativo.
 */
export class CrowdAudio {
  private ctx: AudioContext | null = null;
  private gain: GainNode | null = null;
  private src: AudioBufferSourceNode | null = null;
  private lfoTimer = 0;

  async start(volume: number) {
    if (this.ctx) { this.setVolume(volume); return; }
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) throw new Error('Web Audio indisponível');
    const ctx = new Ctx();
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      // ruído rosa aproximado (Paul Kellet)
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + w * 0.099046;
        b1 = 0.963 * b1 + w * 0.2965164;
        b2 = 0.57 * b2 + w * 1.0526913;
        d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.12;
      }
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 600;
    band.Q.value = 0.6;
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 2400;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(band).connect(low).connect(gain).connect(ctx.destination);
    src.start();
    this.ctx = ctx; this.src = src; this.gain = gain;
    this.setVolume(volume);
    // ondulações lentas (cantos/reações genéricas)
    const swell = () => {
      if (!this.ctx || !this.gain) return;
      const t = this.ctx.currentTime;
      band.frequency.setTargetAtTime(450 + Math.random() * 500, t, 1.5);
      this.lfoTimer = window.setTimeout(swell, 2500 + Math.random() * 4000);
    };
    swell();
  }

  setVolume(v: number) {
    if (this.ctx && this.gain) this.gain.gain.setTargetAtTime(Math.max(0, Math.min(1, v)) * 0.8, this.ctx.currentTime, 0.3);
  }

  stop() {
    clearTimeout(this.lfoTimer);
    this.src?.stop();
    void this.ctx?.close();
    this.ctx = null; this.src = null; this.gain = null;
  }
}
