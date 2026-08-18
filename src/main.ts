import { installApi, type CaromApi } from './api'
import { AudioSys } from './audio'
import { Game, type SimEvent } from './core'
import { render } from './render'

const canvasEl = document.getElementById('game')
if (!canvasEl || !(canvasEl instanceof HTMLCanvasElement)) {
  throw new Error('missing #game canvas')
}
const canvas = canvasEl
const ctxMaybe = canvas.getContext('2d', { alpha: false })
if (!ctxMaybe) throw new Error('canvas 2d unavailable')
const ctx = ctxMaybe

const game = new Game()
const audio = new AudioSys()
const api = installApi(game, audio)
;(window as unknown as { __carom: CaromApi }).__carom = api

const GAME_CODES = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'Enter',
  'NumpadEnter',
  'Space',
  'Escape',
  'KeyP',
  'KeyM',
  'Backquote',
])

window.addEventListener('keydown', (e) => {
  if (!GAME_CODES.has(e.code)) return
  e.preventDefault()
  if (e.repeat) return
  audio.unlock()
  game.keyDown(e.code)
})

window.addEventListener('keyup', (e) => {
  game.keyUp(e.code)
})

window.addEventListener('blur', () => {
  game.clearKeys()
})

function play(events: SimEvent[]): void {
  for (const event of events) {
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

let last = 0
let acc = 0

function loop(tms: number): void {
  const frame = last === 0 ? 0 : Math.min(0.1, Math.max(0, (tms - last) / 1000))
  last = tms
  if (game.autoStepping) {
    acc += frame
    let ticks = Math.floor(acc / (1 / 120))
    if (ticks > 24) {
      ticks = 24
      acc = 0
    }
    if (ticks > 0) {
      acc -= ticks / 120
      if (acc < 0) acc = 0
      play(game.stepTicks(ticks))
    }
  } else {
    acc = 0
  }
  render(canvas, ctx, game)
  requestAnimationFrame(loop)
}

requestAnimationFrame(loop)
