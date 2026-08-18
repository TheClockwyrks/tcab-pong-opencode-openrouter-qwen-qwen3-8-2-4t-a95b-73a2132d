import type { AudioSys } from './audio'
import type { Game, Mode, Side } from './core'

export interface CaromApi {
  readonly version: 1
  readonly now: number
  reset(options?: { seed?: number }): void
  step(ticks: number): void
  setAutoStep(enabled: boolean): void
  snapshot(): ReturnType<Game['snapshot']>
  startMatch(mode: Mode): void
  serve(): void
  setScore(p1: number, p2: number): void
  setPaddle(side: Side, state: { cy?: number; vy?: number }): void
  setBall(
    index: number,
    state: { x?: number; y?: number; vx?: number; vy?: number; spin?: number },
  ): void
  setAiControl(enabled: boolean): void
  setObstacleClock(t: number): void
  keyDown(code: string): void
  keyUp(code: string): void
  press(code: string): void
}

function fail(message: string): never {
  throw new Error(`__carom: ${message}`)
}

function finiteNumber(v: unknown, name: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) {
    fail(`${name} must be a finite number, got ${String(v)}`)
  }
  return v
}

function requireString(v: unknown, name: string): string {
  if (typeof v !== 'string') fail(`${name} must be a string, got ${String(v)}`)
  return v
}

export function installApi(game: Game, audio: AudioSys): CaromApi {
  const loadStart = performance.now()

  const playEvents = (): void => {
    for (const event of game.drainEvents()) {
      switch (event) {
        case 'paddle':
          audio.paddle()
          break
        case 'bounce':
          audio.bounce()
          break
        case 'score':
          audio.score()
          break
        case 'serve':
          audio.serve()
          break
        case 'select':
          audio.select()
          break
        case 'win':
          audio.win()
          break
      }
    }
  }

  const requireLive = (): void => {
    if (game.screen !== 'countdown' && game.screen !== 'playing') {
      fail('no live match on the field (call startMatch first)')
    }
  }

  const requireMatch = (): void => {
    if (
      game.screen !== 'countdown' &&
      game.screen !== 'playing' &&
      game.screen !== 'paused'
    ) {
      fail('no match in progress (call startMatch first)')
    }
  }

  return {
    version: 1,

    get now(): number {
      if (game.autoStepping) return (performance.now() - loadStart) / 1000
      return game.totalTicks / 120
    },

    reset(options?: { seed?: number }): void {
      if (options !== undefined) {
        if (typeof options !== 'object' || options === null || Array.isArray(options)) {
          fail('reset options must be an object')
        }
        if ('seed' in options && options.seed !== undefined) {
          finiteNumber(options.seed, 'options.seed')
        }
      }
      game.apiReset(options?.seed ?? undefined)
    },

    step(ticks: number): void {
      if (typeof ticks !== 'number' || !Number.isInteger(ticks) || ticks < 0) {
        fail(`step(ticks) requires a non-negative integer, got ${String(ticks)}`)
      }
      game.enterManual()
      game.stepTicks(ticks)
      playEvents()
    },

    setAutoStep(enabled: boolean): void {
      game.setAutoStep(Boolean(enabled))
    },

    snapshot(): ReturnType<Game['snapshot']> {
      return game.snapshot()
    },

    startMatch(mode: Mode): void {
      if (mode !== 'solo' && mode !== 'versus') {
        fail('startMatch mode must be "solo" or "versus"')
      }
      game.startMatch(mode)
      game.enterDriverControl()
      playEvents()
    },

    serve(): void {
      requireLive()
      game.enterDriverControl()
      game.serveNow()
      playEvents()
    },

    setScore(p1: number, p2: number): void {
      requireMatch()
      finiteNumber(p1, 'p1')
      finiteNumber(p2, 'p2')
      if (!Number.isInteger(p1) || !Number.isInteger(p2) || p1 < 0 || p2 < 0) {
        fail(`setScore requires non-negative integers, got ${p1}, ${p2}`)
      }
      game.score.p1 = p1
      game.score.p2 = p2
    },

    setPaddle(side: Side, state: { cy?: number; vy?: number }): void {
      requireMatch()
      if (side !== 'left' && side !== 'right') {
        fail('setPaddle side must be "left" or "right"')
      }
      if (typeof state !== 'object' || state === null) {
        fail('setPaddle state must be an object')
      }
      if (state.cy !== undefined) finiteNumber(state.cy, 'state.cy')
      if (state.vy !== undefined) finiteNumber(state.vy, 'state.vy')
      game.enterDriverControl()
      game.setDriverPaddle(side, state)
    },

    setBall(
      index: number,
      state: { x?: number; y?: number; vx?: number; vy?: number; spin?: number },
    ): void {
      requireMatch()
      if (index !== 0) fail('setBall index must be 0 (the single ball in play)')
      if (typeof state !== 'object' || state === null) {
        fail('setBall state must be an object')
      }
      for (const key of ['x', 'y', 'vx', 'vy', 'spin'] as const) {
        if (state[key] !== undefined) finiteNumber(state[key], `state.${key}`)
      }
      game.enterDriverControl()
      game.setDriverBall(state)
    },

    setAiControl(enabled: boolean): void {
      requireMatch()
      if (game.mode !== 'solo') fail('setAiControl only applies in solo mode')
      game.enterDriverControl()
      game.aiControl = Boolean(enabled)
    },

    setObstacleClock(t: number): void {
      requireMatch()
      finiteNumber(t, 't')
      if (t < 0) fail('obstacle clock t must be >= 0')
      game.enterDriverControl()
      game.obstacleClock = t
    },

    keyDown(code: string): void {
      requireString(code, 'code')
      audio.unlock()
      game.keyDown(code)
    },

    keyUp(code: string): void {
      requireString(code, 'code')
      game.keyUp(code)
    },

    press(code: string): void {
      requireString(code, 'code')
      audio.unlock()
      game.keyDown(code)
      game.keyUp(code)
    },
  }
}
