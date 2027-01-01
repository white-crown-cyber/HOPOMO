// Hopomo's own face effects, drawn in code. "Face" is where the parts of a face are, in canvas pixels.
export type Point = { x: number; y: number }
export type Face = { eyeL: Point; eyeR: Point; top: Point; nose: Point; chin: Point; width: number }

const PURPLE = '#7c3aed'
const LIGHT = '#c4b5fd'

// Draws around a point, turned with the head. One unit is the width of the face.
function at(ctx: CanvasRenderingContext2D, face: Face, point: Point, draw: (u: number) => void) {
  ctx.save()
  ctx.translate(point.x, point.y)
  ctx.rotate(Math.atan2(face.eyeR.y - face.eyeL.y, face.eyeR.x - face.eyeL.x))
  draw(face.width)
  ctx.restore()
}

const between = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
const eyes = (face: Face) => between(face.eyeL, face.eyeR)

function shape(ctx: CanvasRenderingContext2D, points: number[], u: number) {
  ctx.beginPath()
  for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i] * u, points[i + 1] * u)
  ctx.closePath()
}

function lenses(ctx: CanvasRenderingContext2D, face: Face, fill: string, rim: string) {
  at(ctx, face, eyes(face), (u) => {
    ctx.lineWidth = u * 0.028
    ctx.strokeStyle = rim
    ctx.fillStyle = fill
    for (const side of [-1, 1]) {
      ctx.beginPath()
      ctx.roundRect(side * u * 0.23 - u * 0.17, -u * 0.11, u * 0.34, u * 0.23, u * 0.09)
      ctx.fill()
      ctx.stroke()
    }
    ctx.beginPath()
    ctx.moveTo(-u * 0.06, -u * 0.02)
    ctx.quadraticCurveTo(0, -u * 0.06, u * 0.06, -u * 0.02)
    ctx.moveTo(-u * 0.4, -u * 0.03)
    ctx.lineTo(-u * 0.52, -u * 0.06)
    ctx.moveTo(u * 0.4, -u * 0.03)
    ctx.lineTo(u * 0.52, -u * 0.06)
    ctx.stroke()
  })
}

function heart(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.beginPath()
  ctx.moveTo(x, y + size * 0.6)
  ctx.bezierCurveTo(x - size, y, x - size * 0.6, y - size * 0.7, x, y - size * 0.2)
  ctx.bezierCurveTo(x + size * 0.6, y - size * 0.7, x + size, y, x, y + size * 0.6)
  ctx.fill()
}

export type Effect = { name: string; draw: (ctx: CanvasRenderingContext2D, face: Face, time: number) => void }

export const EFFECTS: Effect[] = [
  { name: 'None', draw: () => {} },
  { name: 'Specs', draw: (ctx, face) => lenses(ctx, face, 'rgba(196, 181, 253, 0.18)', PURPLE) },
  { name: 'Shades', draw: (ctx, face) => lenses(ctx, face, 'rgba(10, 8, 20, 0.88)', '#111') },
  {
    name: 'Crown',
    draw: (ctx, face) => at(ctx, face, face.top, (u) => {
      ctx.fillStyle = '#f5b301'
      shape(ctx, [-0.36, -0.02, -0.4, -0.38, -0.2, -0.2, 0, -0.48, 0.2, -0.2, 0.4, -0.38, 0.36, -0.02], u)
      ctx.fill()
      ctx.fillStyle = PURPLE
      for (const [x, y] of [[-0.4, -0.38], [0, -0.48], [0.4, -0.38], [0, -0.1]]) {
        ctx.beginPath()
        ctx.arc(x * u, y * u, u * 0.04, 0, Math.PI * 2)
        ctx.fill()
      }
    }),
  },
  {
    name: 'Kitten',
    draw: (ctx, face) => {
      at(ctx, face, face.top, (u) => {
        for (const side of [-1, 1]) {
          ctx.fillStyle = '#2a2233'
          shape(ctx, [side * 0.46, 0.14, side * 0.44, -0.3, side * 0.12, -0.04], u)
          ctx.fill()
          ctx.fillStyle = '#f7a8c4'
          shape(ctx, [side * 0.4, 0.04, side * 0.39, -0.18, side * 0.22, -0.03], u)
          ctx.fill()
        }
      })
      at(ctx, face, face.nose, (u) => {
        ctx.fillStyle = '#f7a8c4'
        shape(ctx, [-0.06, -0.02, 0.06, -0.02, 0, 0.05], u)
        ctx.fill()
        ctx.strokeStyle = '#fff'
        ctx.lineWidth = u * 0.008
        for (const side of [-1, 1]) for (const tilt of [-0.06, 0.02, 0.1]) {
          ctx.beginPath()
          ctx.moveTo(side * u * 0.13, u * (0.05 + tilt * 0.3))
          ctx.lineTo(side * u * 0.46, u * (0.05 + tilt))
          ctx.stroke()
        }
      })
    },
  },
  {
    name: 'Hearts',
    draw: (ctx, face, time) => at(ctx, face, face.top, (u) => {
      ctx.fillStyle = '#ff4f7b'
      for (let i = 0; i < 5; i++) {
        const turn = time / 700 + (i * Math.PI * 2) / 5
        heart(ctx, Math.cos(turn) * u * 0.5, -u * 0.2 + Math.sin(turn) * u * 0.12, u * (0.07 + 0.02 * Math.sin(turn)))
      }
    }),
  },
  {
    // A pen line circling the head, like a signature.
    name: 'Halo',
    draw: (ctx, face, time) => at(ctx, face, face.top, (u) => {
      ctx.lineCap = 'round'
      for (const [lift, color, speed] of [[-0.26, PURPLE, 600], [-0.2, LIGHT, -800]] as const) {
        ctx.strokeStyle = color
        ctx.lineWidth = u * 0.025
        const from = time / speed
        ctx.beginPath()
        ctx.ellipse(0, lift * u, u * 0.44, u * 0.11, 0, from, from + Math.PI * 1.6)
        ctx.stroke()
      }
    }),
  },
]

// The scan: a line runs down the face and the points it has passed light up. "done" goes from 0 to 1.
export function drawScan(ctx: CanvasRenderingContext2D, points: Point[], done: number) {
  let top = Infinity, bottom = -Infinity, left = Infinity, right = -Infinity
  for (const p of points) {
    top = Math.min(top, p.y); bottom = Math.max(bottom, p.y)
    left = Math.min(left, p.x); right = Math.max(right, p.x)
  }
  const line = top + (bottom - top) * done
  const dot = Math.max(3, (right - left) / 110)
  ctx.save()
  ctx.fillStyle = LIGHT
  for (const p of points) if (p.y <= line) ctx.fillRect(p.x - dot / 2, p.y - dot / 2, dot, dot)
  ctx.fillStyle = PURPLE
  ctx.fillRect(left - dot * 8, line - dot, right - left + dot * 16, dot * 2)
  ctx.restore()
}
