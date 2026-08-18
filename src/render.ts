import {
  COUNTDOWN_TICKS,
  COLORS,
  H,
  MONO,
  OB_H,
  OB_W,
  PADDLE_H,
  PADDLE_LEFT_X,
  PADDLE_RIGHT_X,
  PADDLE_W,
  W,
} from './constants'
import {
  Game,
  OVER_ITEMS,
  PAUSE_ITEMS,
  TITLE_ITEMS,
} from './core'

const r2 = (v: number): number => Math.round(v * 100) / 100

function rr(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

function text(
  ctx: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  size: number,
  color: string,
  opts: {
    align?: CanvasTextAlign
    baseline?: CanvasTextBaseline
    weight?: string
    glow?: string
    spacing?: number
  } = {},
): void {
  ctx.font = `${opts.weight ?? '400'} ${size}px ${MONO}`
  ctx.textAlign = opts.align ?? 'center'
  ctx.textBaseline = opts.baseline ?? 'middle'
  if (opts.spacing !== undefined) ctx.letterSpacing = `${opts.spacing}px`
  ctx.shadowColor = opts.glow ?? 'transparent'
  ctx.shadowBlur = opts.glow ? 22 : 0
  ctx.fillStyle = color
  ctx.fillText(s, x, y)
  ctx.shadowBlur = 0
  if (opts.spacing !== undefined) ctx.letterSpacing = '0px'
}

export function render(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  game: Game,
): void {
  const dpr = window.devicePixelRatio || 1
  const cw = canvas.clientWidth
  const ch = canvas.clientHeight
  const pw = Math.max(1, Math.round(cw * dpr))
  const ph = Math.max(1, Math.round(ch * dpr))
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw
    canvas.height = ph
  }
  const scale = Math.min(cw / W, ch / H)
  const ox = (cw - W * scale) / 2
  const oy = (ch - H * scale) / 2

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.fillStyle = COLORS.field
  ctx.fillRect(0, 0, cw, ch)
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy)
  ctx.save()
  ctx.beginPath()
  ctx.rect(0, 0, W, H)
  ctx.clip()

  const furnitureDim = game.screen === 'title' || game.screen === 'howto' ? 0.45 : 1
  drawField(ctx, game, furnitureDim)
  drawHud(ctx, game)

  switch (game.screen) {
    case 'title':
      drawTitle(ctx, game)
      break
    case 'howto':
      drawHowTo(ctx)
      break
    case 'countdown':
      drawCountdown(ctx, game)
      break
    case 'paused':
      drawPaused(ctx, game)
      break
    case 'matchover':
      drawMatchOver(ctx, game)
      break
    case 'playing':
      break
  }

  if (game.debug) drawDebug(ctx, game)
  ctx.restore()
}

// ------------------------------------------------------------------ field

function drawField(ctx: CanvasRenderingContext2D, game: Game, dim: number): void {
  ctx.save()
  ctx.globalAlpha = dim

  drawNet(ctx)
  drawObstacles(ctx, game)
  drawTrail(ctx, game)
  drawBall(ctx, game)
  drawPaddle(ctx, PADDLE_LEFT_X, game.paddles.left.cy, COLORS.p1)
  drawPaddle(ctx, PADDLE_RIGHT_X, game.paddles.right.cy, COLORS.p2)

  ctx.restore()
}

function drawNet(ctx: CanvasRenderingContext2D): void {
  ctx.strokeStyle = COLORS.net
  ctx.lineWidth = 4
  ctx.setLineDash([12, 16])
  ctx.beginPath()
  ctx.moveTo(640, 16)
  ctx.lineTo(640, H - 16)
  ctx.stroke()
  ctx.setLineDash([])
}

function drawPaddle(
  ctx: CanvasRenderingContext2D,
  x: number,
  cy: number,
  color: string,
): void {
  ctx.save()
  ctx.shadowColor = color
  ctx.shadowBlur = 20
  ctx.fillStyle = color
  rr(ctx, x, cy - PADDLE_H / 2, PADDLE_W, PADDLE_H, 8)
  ctx.fill()
  ctx.fill()
  ctx.restore()
}

function drawObstacles(ctx: CanvasRenderingContext2D, game: Game): void {
  ctx.save()
  ctx.fillStyle = COLORS.obstacle
  ctx.shadowColor = COLORS.obstacle
  ctx.shadowBlur = 18
  for (const pose of game.obstaclePoses()) {
    ctx.save()
    ctx.translate(pose.cx, pose.cy)
    ctx.rotate(pose.theta)
    rr(ctx, -OB_W / 2, -OB_H / 2, OB_W, OB_H, 9)
    ctx.fill()
    ctx.restore()
  }
  ctx.restore()
}

function drawTrail(ctx: CanvasRenderingContext2D, game: Game): void {
  if (game.trail.length < 2) return
  const cutoff = game.simTime - 0.13
  ctx.save()
  ctx.globalCompositeOperation = 'lighter'
  for (const p of game.trail) {
    const age = game.simTime - p.t
    if (p.t < cutoff || age <= 0) continue
    const f = 1 - age / 0.13
    const radius = Math.max(0.5, 11 * (0.15 + 0.75 * f))
    const alpha = 0.28 * f * f
    ctx.globalAlpha = alpha
    ctx.fillStyle = COLORS.ball
    ctx.beginPath()
    ctx.arc(p.x, p.y, radius, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

function drawBall(ctx: CanvasRenderingContext2D, game: Game): void {
  const b = game.ball
  ctx.save()
  ctx.shadowColor = COLORS.ball
  ctx.shadowBlur = 24
  ctx.fillStyle = COLORS.ball
  ctx.beginPath()
  ctx.arc(b.x, b.y, 11, 0, Math.PI * 2)
  ctx.fill()
  ctx.fill()
  ctx.restore()
}

// -------------------------------------------------------------------- HUD

function inMatchScreen(game: Game): boolean {
  return (
    game.screen === 'countdown' ||
    game.screen === 'playing' ||
    game.screen === 'paused' ||
    game.screen === 'matchover'
  )
}

function drawHud(ctx: CanvasRenderingContext2D, game: Game): void {
  if (!inMatchScreen(game)) return
  text(ctx, String(game.score.p1), 520, 40, 76, COLORS.text, {
    align: 'center',
    baseline: 'top',
    weight: '600',
  })
  text(ctx, String(game.score.p2), 760, 40, 76, COLORS.text, {
    align: 'center',
    baseline: 'top',
    weight: '600',
  })
  text(ctx, game.mode === 'solo' ? 'SOLO' : 'VERSUS', 28, 26, 16, COLORS.textDim, {
    align: 'left',
    baseline: 'top',
    weight: '600',
    spacing: 3,
  })
  if (game.muted) {
    text(ctx, 'MUTED', W - 28, 26, 16, COLORS.textDim, {
      align: 'right',
      baseline: 'top',
      weight: '600',
      spacing: 3,
    })
  }
}

// ---------------------------------------------------------------- screens

function dimVeil(ctx: CanvasRenderingContext2D, alpha: number): void {
  ctx.fillStyle = COLORS.field
  ctx.globalAlpha = alpha
  ctx.fillRect(0, 0, W, H)
  ctx.globalAlpha = 1
}

function menuItems(
  ctx: CanvasRenderingContext2D,
  items: string[],
  selected: number,
  top: number,
  gap: number,
  size = 26,
): void {
  items.forEach((item, i) => {
    const y = top + i * gap
    const isSel = i === selected
    if (isSel) {
      ctx.save()
      ctx.shadowColor = COLORS.p1
      ctx.shadowBlur = 18
      ctx.fillStyle = COLORS.p1
      rr(ctx, 640 - 190, y - 24, 380, 48, 10)
      ctx.globalAlpha = 0.08
      ctx.fill()
      ctx.restore()
      text(ctx, `> ${item}`, 640, y, size, COLORS.text, {
        weight: '700',
        glow: COLORS.p1,
        spacing: 4,
      })
    } else {
      text(ctx, item, 640, y, size, COLORS.textDim, { weight: '500', spacing: 4 })
    }
  })
}

function keyHints(ctx: CanvasRenderingContext2D, line: string): void {
  text(ctx, line, 640, H - 28, 14, COLORS.textDim, { spacing: 1 })
}

function drawTitle(ctx: CanvasRenderingContext2D, game: Game): void {
  dimVeil(ctx, 0.5)
  text(ctx, 'CAROM', 640, 244, 118, COLORS.text, {
    weight: '700',
    glow: COLORS.p1,
    spacing: 18,
  })
  text(ctx, 'NEON PADDLE DUEL', 640, 330, 20, COLORS.textDim, {
    weight: '500',
    spacing: 10,
  })
  menuItems(ctx, TITLE_ITEMS, game.menuIndex, 442, 58)
  keyHints(ctx, 'UP/DOWN SELECT    ENTER CONFIRM    M MUTE    ` DEBUG')
}

function drawHowTo(ctx: CanvasRenderingContext2D): void {
  dimVeil(ctx, 0.72)
  text(ctx, 'HOW TO PLAY', 640, 92, 44, COLORS.text, {
    weight: '700',
    glow: COLORS.p2,
    spacing: 8,
  })

  const leftX = 252
  const rightX = 700
  let y = 172

  const head = (s: string, x: number): void => {
    text(ctx, s, x, y, 18, COLORS.obstacle, { align: 'left', weight: '700', spacing: 3 })
  }
  const line = (s: string, x: number): void => {
    text(ctx, s, x, y, 16, COLORS.textDim, { align: 'left' })
  }

  head('MOVEMENT', leftX)
  y += 34
  line('SOLO    W/S or UP/DOWN', leftX)
  y += 26
  line('VERSUS  P1 W/S, P2 UP/DOWN', leftX)
  y += 26
  line('ESC or P pauses. M mutes.', leftX)
  y += 44

  head('SPIN', leftX)
  y += 34
  line('Strike while your paddle is', leftX)
  y += 26
  line('moving: its motion bends the', leftX)
  y += 26
  line("ball's flight. Use the tips", leftX)
  y += 26
  line('to angle your shots.', leftX)
  y += 44

  head('MATCH', leftX)
  y += 34
  line('First to 11, win by 2.', leftX)

  y = 172
  head('OBSTACLES', rightX)
  y += 34
  line('Two live bars sway and spin', rightX)
  y += 26
  line('in mid-field. Bank shots off', rightX)
  y += 26
  line('their tilted faces; they are', rightX)
  y += 26
  line('never where they seem.', rightX)
  y += 44

  head('SCORING', rightX)
  y += 34
  line('Score when the ball passes', rightX)
  y += 26
  line('the edge behind the', rightX)
  y += 26
  line('opposing paddle.', rightX)

  keyHints(ctx, 'ESC RETURN')
}

function drawCountdown(ctx: CanvasRenderingContext2D, game: Game): void {
  const progress = 1 - game.countdownTicks / COUNTDOWN_TICKS
  const b = game.ball
  ctx.save()
  ctx.strokeStyle = COLORS.ball
  ctx.globalAlpha = 0.5
  ctx.lineWidth = 2.5
  ctx.beginPath()
  ctx.arc(b.x, b.y, 17 + 26 * (1 - progress), 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
  const target =
    game.mode === 'solo'
      ? game.serveDir < 0
        ? 'YOU'
        : 'AI'
      : game.serveDir < 0
        ? 'PLAYER ONE'
        : 'PLAYER TWO'
  text(ctx, `SERVE TOWARD ${target}`, 640, 302, 18, COLORS.textDim, {
    weight: '500',
    spacing: 4,
  })
}

function drawPaused(ctx: CanvasRenderingContext2D, game: Game): void {
  dimVeil(ctx, 0.7)
  text(ctx, 'PAUSED', 640, 232, 58, COLORS.text, {
    weight: '700',
    glow: COLORS.p2,
    spacing: 10,
  })
  menuItems(ctx, PAUSE_ITEMS, game.pauseIndex, 372, 58)
  keyHints(ctx, 'UP/DOWN SELECT    ENTER CONFIRM    ESC RESUME')
}

function drawMatchOver(ctx: CanvasRenderingContext2D, game: Game): void {
  dimVeil(ctx, 0.74)
  const winnerText =
    game.mode === 'solo'
      ? game.winner === 'left'
        ? 'YOU WIN'
        : 'AI WINS'
      : game.winner === 'left'
        ? 'PLAYER ONE WINS'
        : 'PLAYER TWO WINS'
  const winColor = game.winner === 'left' ? COLORS.p1 : COLORS.p2
  text(ctx, winnerText, 640, 218, 56, winColor, {
    weight: '700',
    glow: winColor,
    spacing: 8,
  })
  text(ctx, `${game.score.p1}  -  ${game.score.p2}`, 640, 316, 88, COLORS.text, {
    weight: '600',
  })
  menuItems(ctx, OVER_ITEMS, game.overIndex, 452, 58)
  keyHints(ctx, 'UP/DOWN SELECT    ENTER CONFIRM    ESC MENU')
}

// ------------------------------------------------------------------ debug

function drawDebug(ctx: CanvasRenderingContext2D, game: Game): void {
  const s = game.snapshot()
  const lines = [
    `screen   ${s.screen}`,
    `mode     ${s.mode}   step ${game.autoStepping ? 'auto' : 'manual'}`,
    `score    ${s.score.p1} - ${s.score.p2}   t ${r2(s.simTime)}s tick ${game.tick}`,
    `ball     x ${r2(s.ball.x)}  y ${r2(s.ball.y)}`,
    `         vx ${r2(s.ball.vx)}  vy ${r2(s.ball.vy)}`,
    `         spd ${r2(s.ball.speed)}  spin ${r2(s.ball.spin)}  held ${s.ball.held}`,
    `paddle L cy ${r2(s.paddles.left.cy)}  vy ${r2(s.paddles.left.vy)}`,
    `paddle R cy ${r2(s.paddles.right.cy)}  vy ${r2(s.paddles.right.vy)}`,
    `obst A cx ${r2(s.obstacles[0].cx)} cy ${r2(s.obstacles[0].cy)} th ${r2(s.obstacles[0].theta)}`,
    `obst B cx ${r2(s.obstacles[1].cx)} cy ${r2(s.obstacles[1].cy)} th ${r2(s.obstacles[1].theta)}`,
  ]
  const x0 = 16
  const y0 = 486
  const wBox = 342
  const hBox = 222
  ctx.save()
  ctx.globalAlpha = 0.88
  ctx.fillStyle = COLORS.field
  rr(ctx, x0, y0, wBox, hBox, 6)
  ctx.fill()
  ctx.globalAlpha = 1
  ctx.strokeStyle = COLORS.net
  ctx.lineWidth = 1.5
  rr(ctx, x0, y0, wBox, hBox, 6)
  ctx.stroke()
  text(ctx, 'CAROM DEBUG', x0 + 12, y0 + 20, 12, COLORS.textDim, {
    align: 'left',
    weight: '700',
    spacing: 2,
  })
  lines.forEach((ln, i) => {
    text(ctx, ln, x0 + 12, y0 + 42 + i * 17, 13, COLORS.text, { align: 'left' })
  })
  ctx.restore()
}
