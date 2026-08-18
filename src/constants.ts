export const W = 1280
export const H = 720
export const TICK_HZ = 120
export const DT = 1 / TICK_HZ

export const COLORS = {
  field: '#0b0e14',
  p1: '#3ae7c4',
  p2: '#ff5c8a',
  ball: '#f2f5f7',
  obstacle: '#ffb454',
  net: '#243044',
  text: '#e6edf3',
  textDim: '#8a94a6',
} as const

export const MONO =
  'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace'

export const BALL_R = 11
export const SERVE_SPEED = 520
export const MAX_SPEED = 980
export const SPEEDUP = 1.04

export const PADDLE_W = 16
export const PADDLE_H = 110
export const PADDLE_HALF = PADDLE_H / 2
export const PADDLE_SPEED = 720
export const AI_SPEED = 560
export const PADDLE_LEFT_X = 48
export const PADDLE_RIGHT_X = 1216
export const PADDLE_MIN_Y = PADDLE_HALF
export const PADDLE_MAX_Y = H - PADDLE_HALF

export const OB_W = 20
export const OB_H = 140
export const OB_HW = OB_W / 2
export const OB_HH = OB_H / 2
export const OB_BASE_A = { cx: 490, cy: 220 }
export const OB_BASE_B = { cx: 790, cy: 500 }
export const OB_AMP = 80
export const OB_PERIOD = 3.6
export const OB_SPIN_RAD = Math.PI / 3

export const COUNTDOWN_TICKS = TICK_HZ
export const COUNTDOWN_S = COUNTDOWN_TICKS / TICK_HZ

export const SPIN_MAX = 900
export const SPIN_PADDLE_FACTOR = 0.85
export const SPIN_HALF_LIFE = 0.8

export const SERVE_MAX_DEG = 30
export const SERVE_MIN_DEG = 6

export const TRAIL_S = 0.13

export const WIN_SCORE = 11

export const DEFAULT_SEED = 0x0ca12025

export const clamp = (v: number, lo: number, hi: number): number =>
  v < lo ? lo : v > hi ? hi : v
