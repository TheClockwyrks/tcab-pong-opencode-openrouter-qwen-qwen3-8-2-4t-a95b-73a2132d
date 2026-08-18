export class AudioSys {
  private ctx: AudioContext | null = null
  private failed = false
  muted = false

  unlock(): void {
    if (this.failed || typeof window === 'undefined') return
    if (!this.ctx) {
      try {
        const ctor =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext
        if (!ctor) {
          this.failed = true
          return
        }
        this.ctx = new ctor()
      } catch {
        this.failed = true
        return
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {})
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted
    return this.muted
  }

  private blip(
    freq: number,
    dur: number,
    type: OscillatorType,
    peak: number,
    glideTo?: number,
  ): void {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return
    try {
      const t0 = this.ctx.currentTime
      const osc = this.ctx.createOscillator()
      const gain = this.ctx.createGain()
      osc.type = type
      osc.frequency.setValueAtTime(freq, t0)
      if (glideTo !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(1, glideTo), t0 + dur)
      }
      gain.gain.setValueAtTime(0.0001, t0)
      gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.006)
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
      osc.connect(gain)
      gain.connect(this.ctx.destination)
      osc.start(t0)
      osc.stop(t0 + dur + 0.02)
    } catch {
      // Audio must never break the game.
    }
  }

  paddle(): void {
    this.blip(740, 0.07, 'square', 0.16)
  }

  bounce(): void {
    this.blip(330, 0.05, 'triangle', 0.14)
  }

  score(): void {
    this.blip(520, 0.18, 'sawtooth', 0.14, 150)
  }

  serve(): void {
    this.blip(440, 0.06, 'sine', 0.12, 660)
  }

  select(): void {
    this.blip(880, 0.04, 'sine', 0.06)
  }

  win(): void {
    this.blip(392, 0.12, 'square', 0.12)
    window.setTimeout(() => this.blip(587, 0.2, 'square', 0.12), 120)
  }
}
