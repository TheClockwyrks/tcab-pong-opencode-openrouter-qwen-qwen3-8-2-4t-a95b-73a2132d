import { Ai } from './ai'
import {
  BALL_R,
  clamp,
  COUNTDOWN_TICKS,
  DEFAULT_SEED,
  DT,
  H,
  MAX_SPEED,
  OB_AMP,
  OB_BASE_A,
  OB_BASE_B,
  OB_HH,
  OB_HW,
  OB_PERIOD,
  OB_SPIN_RAD,
  PADDLE_HALF,
  PADDLE_LEFT_X,
  PADDLE_MAX_Y,
  PADDLE_MIN_Y,
  PADDLE_RIGHT_X,
  PADDLE_SPEED,
  PADDLE_W,
  SERVE_MAX_DEG,
  SERVE_MIN_DEG,
  SERVE_SPEED,
  SPEEDUP,
  SPIN_HALF_LIFE,
  SPIN_MAX,
  SPIN_PADDLE_FACTOR,
  TRAIL_S,
  W,
  WIN_SCORE,
} from './constants'
import { mulberry32, type Rng } from './rng'

export type Screen = 'title' | 'howto' | 'countdown' | 'playing' | 'paused' | 'matchover'
export type Mode = 'solo' | 'versus'
export type Side = 'left' | 'right'

export interface PaddleState {
  cy: number
  vy: number
}

export interface BallState {
  x: number
  y: number
  vx: number
  vy: number
  spin: number
  held: boolean
}

export interface ObstaclePose {
  cx: number
  cy: number
  theta: number
}

export interface TrailPoint {
  x: number
  y: number
  t: number
}

export type SimEvent = 'paddle' | 'bounce' | 'score' | 'serve' | 'select' | 'win'

export const TITLE_ITEMS = ['SOLO', 'VERSUS', 'HOW TO PLAY']
export const PAUSE_ITEMS = ['RESUME', 'RESTART', 'QUIT TO MENU']
export const OVER_ITEMS = ['PLAY AGAIN', 'MENU']

const MAX_TRAIL = Math.ceil(TRAIL_S * 120) + 4

export class Game {
  screen: Screen = 'title'
  mode: Mode = 'solo'

  menuIndex = 0
  pauseIndex = 0
  overIndex = 0

  score = { p1: 0, p2: 0 }
  winner: Side | null = null

  paddles: Record<Side, PaddleState> = {
    left: { cy: 360, vy: 0 },
    right: { cy: 360, vy: 0 },
  }
  ball: BallState = { x: 640, y: 360, vx: 0, vy: 0, spin: 0, held: true }
  trail: TrailPoint[] = []

  tick = 0
  totalTicks = 0
  obstacleClock = 0
  countdownTicks = COUNTDOWN_TICKS
  serveDir: 1 | -1 = -1

  muted = false
  debug = false
  autoStepping = true
  driverControl = false
  aiControl = false

  private driverVy: Record<Side, number> = { left: 0, right: 0 }
  private rng: Rng = mulberry32(DEFAULT_SEED)
  private keys = new Set<string>()
  private events: SimEvent[] = []

  readonly ai = new Ai()

  get simTime(): number {
    return this.tick / 120
  }

  // ------------------------------------------------------------- input

  keyDown(code: string): boolean {
    this.keys.add(code)
    if (code === 'KeyM') {
      this.toggleMute()
      return true
    }
    if (code === 'Backquote') {
      this.debug = !this.debug
      return true
    }
    switch (this.screen) {
      case 'title':
        return this.menuKey(code, TITLE_ITEMS.length, (i) => {
          if (i === 0) this.startMatch('solo')
          else if (i === 1) this.startMatch('versus')
          else this.screen = 'howto'
        })
      case 'howto':
        if (code === 'Escape' || code === 'Enter' || code === 'Space' || code === 'NumpadEnter') {
          this.screen = 'title'
          this.pushEvent('select')
          return true
        }
        return false
      case 'countdown':
      case 'playing':
        if (code === 'Escape' || code === 'KeyP') {
          this.screen = 'paused'
          this.pauseIndex = 0
          this.pushEvent('select')
          return true
        }
        return this.isMovementCode(code)
      case 'paused':
        return this.menuKey(code, PAUSE_ITEMS.length, (i) => {
          if (i === 0) this.screen = this.ball.held ? 'countdown' : 'playing'
          else if (i === 1) this.newMatch()
          else this.toMenu()
        })
      case 'matchover':
        if (code === 'Escape') {
          this.toMenu()
          this.pushEvent('select')
          return true
        }
        return this.menuKey(code, OVER_ITEMS.length, (i) => {
          if (i === 0) this.newMatch()
          else this.toMenu()
        })
    }
  }

  keyUp(code: string): void {
    this.keys.delete(code)
  }

  clearKeys(): void {
    this.keys.clear()
  }

  toggleMute(): boolean {
    this.muted = !this.muted
    return this.muted
  }

  private isMovementCode(code: string): boolean {
    return (
      code === 'KeyW' ||
      code === 'KeyS' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'KeyA' ||
      code === 'KeyD'
    )
  }

  private menuKey(code: string, count: number, confirm: (index: number) => void): boolean {
    if (code === 'ArrowUp' || code === 'KeyW') {
      this.moveMenu(-1, count)
      return true
    }
    if (code === 'ArrowDown' || code === 'KeyS') {
      this.moveMenu(1, count)
      return true
    }
    if (code === 'Enter' || code === 'Space' || code === 'NumpadEnter') {
      confirm(this.indexForScreen())
      this.pushEvent('select')
      return true
    }
    return false
  }

  private moveMenu(delta: number, count: number): void {
    const i = (this.indexForScreen() + delta + count) % count
    this.setIndexForScreen(i)
    this.pushEvent('select')
  }

  private indexForScreen(): number {
    if (this.screen === 'paused') return this.pauseIndex
    if (this.screen === 'matchover') return this.overIndex
    return this.menuIndex
  }

  private setIndexForScreen(i: number): void {
    if (this.screen === 'paused') this.pauseIndex = i
    else if (this.screen === 'matchover') this.overIndex = i
    else this.menuIndex = i
  }

  // ------------------------------------------------------- match flow

  startMatch(mode: Mode): void {
    this.mode = mode
    this.newMatch()
  }

  private newMatch(): void {
    this.score = { p1: 0, p2: 0 }
    this.winner = null
    this.obstacleClock = 0
    this.resetField(-1)
    this.screen = 'countdown'
  }

  private toMenu(): void {
    this.screen = 'title'
    this.menuIndex = 0
  }

  private resetField(dir: 1 | -1): void {
    this.ball = { x: 640, y: 360, vx: 0, vy: 0, spin: 0, held: true }
    this.trail.length = 0
    this.serveDir = dir
    this.countdownTicks = COUNTDOWN_TICKS
  }

  private doServe(): void {
    const b = this.ball
    const deg = SERVE_MIN_DEG + this.rng() * (SERVE_MAX_DEG - SERVE_MIN_DEG)
    const ang = (deg * Math.PI) / 180
    const sign = this.rng() < 0.5 ? 1 : -1
    b.vx = this.serveDir * SERVE_SPEED * Math.cos(ang)
    b.vy = sign * SERVE_SPEED * Math.sin(ang)
    b.held = false
    this.screen = 'playing'
    this.pushEvent('serve')
  }

  private onPoint(scorer: Side): void {
    if (scorer === 'left') this.score.p1++
    else this.score.p2++
    this.pushEvent('score')
    const lead = Math.abs(this.score.p1 - this.score.p2)
    const top = Math.max(this.score.p1, this.score.p2)
    if (top >= WIN_SCORE && lead >= 2) {
      this.winner = scorer
      this.screen = 'matchover'
      this.overIndex = 0
      this.ball = { x: 640, y: 360, vx: 0, vy: 0, spin: 0, held: true }
      this.trail.length = 0
      this.pushEvent('win')
      return
    }
    this.resetField(scorer === 'left' ? 1 : -1)
    this.screen = 'countdown'
  }

  // ---------------------------------------------------------- stepping

  setAutoStep(enabled: boolean): void {
    this.autoStepping = enabled
  }

  enterManual(): void {
    this.autoStepping = false
  }

  stepTicks(ticks: number): SimEvent[] {
    for (let i = 0; i < ticks; i++) this.stepOnce()
    return this.drainEvents()
  }

  drainEvents(): SimEvent[] {
    return this.events.splice(0)
  }

  private pushEvent(event: SimEvent): void {
    this.events.push(event)
  }

  private stepOnce(): void {
    if (this.screen !== 'countdown' && this.screen !== 'playing') return
    this.tick++
    this.totalTicks++
    if (!this.driverControl) this.obstacleClock += DT
    this.ai.sample(this.simTime, this.ball.y, this.ball.vx)
    this.updatePaddles()
    if (this.screen === 'countdown') {
      this.countdownTicks--
      if (this.countdownTicks <= 0) this.doServe()
      return
    }
    this.updateBall()
  }

  private updatePaddles(): void {
    let leftVy = 0
    let rightVy = 0
    if (this.driverControl) {
      leftVy = this.driverVy.left
      rightVy = this.aiControl && this.mode === 'solo' ? this.ai.decide(this.simTime, this.paddles.right.cy) : this.driverVy.right
    } else if (this.mode === 'solo') {
      const up = this.keys.has('KeyW') || this.keys.has('ArrowUp')
      const down = this.keys.has('KeyS') || this.keys.has('ArrowDown')
      leftVy = up === down ? 0 : up ? -PADDLE_SPEED : PADDLE_SPEED
      rightVy = this.ai.decide(this.simTime, this.paddles.right.cy)
    } else {
      const up1 = this.keys.has('KeyW')
      const down1 = this.keys.has('KeyS')
      leftVy = up1 === down1 ? 0 : up1 ? -PADDLE_SPEED : PADDLE_SPEED
      const up2 = this.keys.has('ArrowUp')
      const down2 = this.keys.has('ArrowDown')
      rightVy = up2 === down2 ? 0 : up2 ? -PADDLE_SPEED : PADDLE_SPEED
    }
    this.integratePaddle('left', leftVy)
    this.integratePaddle('right', rightVy)
  }

  private integratePaddle(side: Side, commandedVy: number): void {
    const p = this.paddles[side]
    const next = clamp(p.cy + commandedVy * DT, PADDLE_MIN_Y, PADDLE_MAX_Y)
    p.vy = (next - p.cy) / DT
    p.cy = next
  }

  private updateObstaclePosesForStep(): ObstaclePose[] {
    return this.obstaclePoses()
  }

  private updateBall(): void {
    const b = this.ball
    const speed0 = Math.hypot(b.vx, b.vy)
    if (speed0 > 0 && b.spin !== 0) {
      const inv = 1 / speed0
      b.vx += (-b.vy * inv) * b.spin * DT
      b.vy += (b.vx * inv) * b.spin * DT
      // Renormalize so spin curves the path without changing speed.
      const speed1 = Math.hypot(b.vx, b.vy)
      if (speed1 > 0) {
        const k = speed0 / speed1
        b.vx *= k
        b.vy *= k
      }
    }
    b.spin *= Math.pow(0.5, DT / SPIN_HALF_LIFE)
    if (Math.abs(b.spin) < 0.05) b.spin = 0

    b.x += b.vx * DT
    b.y += b.vy * DT

    if (b.y < BALL_R) {
      b.y = BALL_R
      b.vy = Math.abs(b.vy)
      this.pushEvent('bounce')
    } else if (b.y > H - BALL_R) {
      b.y = H - BALL_R
      b.vy = -Math.abs(b.vy)
      this.pushEvent('bounce')
    }

    this.collidePaddle('left')
    this.collidePaddle('right')

    for (const pose of this.updateObstaclePosesForStep()) this.collideObstacle(pose)

    this.trail.push({ x: b.x, y: b.y, t: this.simTime })
    while (this.trail.length > MAX_TRAIL) this.trail.shift()

    if (b.x < -BALL_R) this.onPoint('right')
    else if (b.x > W + BALL_R) this.onPoint('left')
  }

  private collidePaddle(side: Side): void {
    const b = this.ball
    const p = this.paddles[side]
    const rx = side === 'left' ? PADDLE_LEFT_X : PADDLE_RIGHT_X
    const rx2 = rx + PADDLE_W
    const top = p.cy - PADDLE_HALF
    const bottom = p.cy + PADDLE_HALF
    if (b.x < rx - BALL_R || b.x > rx2 + BALL_R || b.y < top - BALL_R || b.y > bottom + BALL_R) {
      return
    }
    const qx = clamp(b.x, rx, rx2)
    const qy = clamp(b.y, top, bottom)
    const dx = b.x - qx
    const dy = b.y - qy
    if (dx * dx + dy * dy >= BALL_R * BALL_R) return
    const movingIn = side === 'left' ? b.vx < 0 : b.vx > 0
    if (!movingIn) return

    const offset = clamp((b.y - p.cy) / PADDLE_HALF, -1, 1)
    const theta = offset * ((55 * Math.PI) / 180)
    const speed = Math.min(Math.hypot(b.vx, b.vy) * SPEEDUP, MAX_SPEED)
    const dir = side === 'left' ? 1 : -1
    b.vx = dir * speed * Math.cos(theta)
    b.vy = speed * Math.sin(theta)
    b.spin = clamp(b.spin + p.vy * SPIN_PADDLE_FACTOR, -SPIN_MAX, SPIN_MAX)

    if (side === 'left') b.x = rx2 + BALL_R
    else b.x = rx - BALL_R
    this.pushEvent('paddle')
  }

  private collideObstacle(o: ObstaclePose): void {
    const b = this.ball
    const dx = b.x - o.cx
    const dy = b.y - o.cy
    const cos = Math.cos(o.theta)
    const sin = Math.sin(o.theta)
    const lx = dx * cos + dy * sin
    const ly = -dx * sin + dy * cos
    const qx = clamp(lx, -OB_HW, OB_HW)
    const qy = clamp(ly, -OB_HH, OB_HH)
    const px = lx - qx
    const py = ly - qy
    const d2 = px * px + py * py
    if (d2 >= BALL_R * BALL_R) return

    let nlx: number
    let nly: number
    if (d2 > 1e-12) {
      const d = Math.sqrt(d2)
      nlx = px / d
      nly = py / d
    } else {
      const penX = OB_HW - Math.abs(lx)
      const penY = OB_HH - Math.abs(ly)
      if (penX <= penY) {
        nlx = lx >= 0 ? 1 : -1
        nly = 0
      } else {
        nlx = 0
        nly = ly >= 0 ? 1 : -1
      }
    }
    const nx = nlx * cos - nly * sin
    const ny = nlx * sin + nly * cos
    const vn = b.vx * nx + b.vy * ny
    if (vn < 0) {
      b.vx -= 2 * vn * nx
      b.vy -= 2 * vn * ny
      this.pushEvent('bounce')
    }
    const contactX = o.cx + qx * cos - qy * sin
    const contactY = o.cy + qx * sin + qy * cos
    b.x = contactX + nx * (BALL_R + 0.01)
    b.y = contactY + ny * (BALL_R + 0.01)
  }

  obstaclePoses(): ObstaclePose[] {
    const t = this.obstacleClock
    const s = Math.sin((2 * Math.PI * t) / OB_PERIOD)
    const theta = (OB_SPIN_RAD * t) % (2 * Math.PI)
    return [
      { cx: OB_BASE_A.cx, cy: OB_BASE_A.cy + OB_AMP * s, theta },
      { cx: OB_BASE_B.cx, cy: OB_BASE_B.cy - OB_AMP * s, theta },
    ]
  }

  // ----------------------------------------------------- driver bridge

  enterDriverControl(): void {
    if (!this.driverControl) {
      this.driverControl = true
      this.driverVy = { left: 0, right: 0 }
      this.aiControl = false
    }
  }

  clearDriverControl(): void {
    this.driverControl = false
    this.aiControl = false
    this.driverVy = { left: 0, right: 0 }
  }

  setDriverPaddle(side: Side, state: { cy?: number; vy?: number }): void {
    const p = this.paddles[side]
    if (state.cy !== undefined) p.cy = clamp(state.cy, PADDLE_MIN_Y, PADDLE_MAX_Y)
    if (state.vy !== undefined) this.driverVy[side] = state.vy
  }

  setDriverBall(state: {
    x?: number
    y?: number
    vx?: number
    vy?: number
    spin?: number
  }): void {
    const b = this.ball
    if (state.x !== undefined) b.x = state.x
    if (state.y !== undefined) b.y = state.y
    if (state.vx !== undefined) b.vx = state.vx
    if (state.vy !== undefined) b.vy = state.vy
    if (state.spin !== undefined) b.spin = state.spin
    if (b.held && (state.vx !== undefined || state.vy !== undefined)) {
      b.held = false
      if (this.screen === 'countdown') this.screen = 'playing'
      this.clickServeSound()
    }
  }

  serveNow(): void {
    if (this.screen !== 'countdown') this.resetField(this.serveDir)
    this.doServe()
  }

  private clickServeSound(): void {
    this.pushEvent('serve')
  }

  // ------------------------------------------------------- reset / read

  apiReset(seed?: number): void {
    this.rng = mulberry32(seed ?? DEFAULT_SEED)
    this.screen = 'title'
    this.mode = 'solo'
    this.menuIndex = 0
    this.pauseIndex = 0
    this.overIndex = 0
    this.score = { p1: 0, p2: 0 }
    this.winner = null
    this.paddles = {
      left: { cy: 360, vy: 0 },
      right: { cy: 360, vy: 0 },
    }
    this.ball = { x: 640, y: 360, vx: 0, vy: 0, spin: 0, held: true }
    this.trail.length = 0
    this.tick = 0
    this.obstacleClock = 0
    this.countdownTicks = COUNTDOWN_TICKS
    this.serveDir = -1
    this.autoStepping = false
    this.clearDriverControl()
    this.keys.clear()
    this.ai.reset()
    this.events.length = 0
  }

  snapshot() {
    const b = this.ball
    const poses = this.obstaclePoses()
    return {
      version: 1,
      screen: this.screen,
      mode: this.mode,
      score: { p1: this.score.p1, p2: this.score.p2 },
      winner: this.winner,
      muted: this.muted,
      paddles: {
        left: { cy: this.paddles.left.cy, vy: this.paddles.left.vy },
        right: { cy: this.paddles.right.cy, vy: this.paddles.right.vy },
      },
      ball: {
        x: b.x,
        y: b.y,
        vx: b.vx,
        vy: b.vy,
        speed: Math.hypot(b.vx, b.vy),
        spin: b.spin,
        held: b.held,
      },
      obstacles: poses.map((p) => ({ cx: p.cx, cy: p.cy, theta: p.theta })),
      simTime: this.simTime,
    }
  }
}
