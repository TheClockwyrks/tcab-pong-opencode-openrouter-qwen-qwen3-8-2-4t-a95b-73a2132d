import { AI_SPEED } from './constants'

export const REACTION_S = 0.12
export const DEADZONE = 10

interface Sample {
  t: number
  y: number
  vx: number
}

export class Ai {
  private buf: Sample[] = []

  reset(): void {
    this.buf.length = 0
  }

  sample(t: number, ballY: number, ballVx: number): void {
    this.buf.push({ t, y: ballY, vx: ballVx })
    while (this.buf.length > 4 && this.buf[0].t < t - 0.6) this.buf.shift()
  }

  decide(simTime: number, paddleCy: number): number {
    const horizon = simTime - REACTION_S
    let seen: Sample | null = null
    for (let i = this.buf.length - 1; i >= 0; i--) {
      if (this.buf[i].t <= horizon) {
        seen = this.buf[i]
        break
      }
    }
    if (seen !== null && seen.vx > 0) {
      const d = seen.y - paddleCy
      if (Math.abs(d) <= DEADZONE) return 0
      return d > 0 ? AI_SPEED : -AI_SPEED
    }
    const d = 360 - paddleCy
    if (Math.abs(d) <= 4) return 0
    const v = d * 3
    return v > AI_SPEED ? AI_SPEED : v < -AI_SPEED ? -AI_SPEED : v
  }
}
