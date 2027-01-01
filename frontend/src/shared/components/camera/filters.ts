// Hopomo's own colour filters. One small WebGL program draws every one of them, on the device.
export type Filter = {
  name: string
  exposure?: number; contrast?: number; saturation?: number
  tint?: [number, number, number] // added to the colours
  fade?: number // lifts the blacks
  vignette?: number; soft?: number // darker corners, gentle glow of the neighbours
}

export const FILTERS: Filter[] = [
  { name: 'Original' },
  { name: 'Soft', exposure: 0.05, contrast: 0.92, soft: 0.55 },
  { name: 'Warm', exposure: 0.02, saturation: 1.08, tint: [0.07, 0.02, -0.05] },
  { name: 'Cool', contrast: 1.04, tint: [-0.04, 0, 0.08] },
  { name: 'Vivid', contrast: 1.12, saturation: 1.4 },
  { name: 'Film', contrast: 1.08, saturation: 0.85, tint: [0.04, 0.015, -0.02], fade: 0.06, vignette: 0.35 },
  { name: 'Fade', contrast: 0.86, saturation: 0.75, fade: 0.14 },
  { name: 'Noir', contrast: 1.25, saturation: 0, vignette: 0.3 },
  { name: 'Dusk', exposure: -0.03, contrast: 1.06, tint: [0.06, -0.025, 0.07], vignette: 0.25 },
  { name: 'Mint', exposure: 0.04, saturation: 0.95, tint: [-0.035, 0.05, 0.025], fade: 0.04 },
]

const VERTEX = `attribute vec2 p; varying vec2 uv; uniform float mirror;
void main() { uv = vec2(mirror > 0.5 ? 0.5 - p.x * 0.5 : p.x * 0.5 + 0.5, 0.5 - p.y * 0.5); gl_Position = vec4(p, 0.0, 1.0); }`

const FRAGMENT = `precision mediump float; varying vec2 uv; uniform sampler2D image; uniform vec2 px;
uniform float exposure, contrast, saturation, fade, vignette, soft, amount; uniform vec3 tint;
void main() {
  vec3 original = texture2D(image, uv).rgb;
  vec3 c = original;
  if (soft > 0.0) {
    vec3 around = (texture2D(image, uv + vec2(px.x, px.y)).rgb + texture2D(image, uv - vec2(px.x, px.y)).rgb
      + texture2D(image, uv + vec2(px.x, -px.y)).rgb + texture2D(image, uv - vec2(px.x, -px.y)).rgb) * 0.25;
    c = mix(c, 1.0 - (1.0 - c) * (1.0 - around * 0.35), soft);
  }
  c += exposure;
  c = (c - 0.5) * contrast + 0.5;
  c = mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, saturation);
  c += tint;
  c = c * (1.0 - fade) + fade;
  c *= 1.0 - vignette * smoothstep(0.35, 0.75, distance(uv, vec2(0.5)));
  gl_FragColor = vec4(mix(original, clamp(c, 0.0, 1.0), amount), 1.0);
}`

// Returns a function that draws one video frame through a filter, or null when WebGL is missing.
export function createRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: false })
  if (!gl) return null
  const program = gl.createProgram()!
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  const p = gl.getAttribLocation(program, 'p')
  gl.enableVertexAttribArray(p)
  gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0)
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE)
  for (const filter of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, filter, gl.LINEAR)
  const at = (name: string) => gl.getUniformLocation(program, name)
  const u = Object.fromEntries(['mirror', 'px', 'exposure', 'contrast', 'saturation', 'fade', 'vignette', 'soft', 'amount', 'tint'].map((n) => [n, at(n)]))

  return (video: HTMLVideoElement, filter: Filter, amount: number, mirror: boolean) => {
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video)
    gl.uniform1f(u.mirror, mirror ? 1 : 0)
    gl.uniform2f(u.px, 3 / canvas.width, 3 / canvas.height)
    gl.uniform1f(u.exposure, filter.exposure ?? 0)
    gl.uniform1f(u.contrast, filter.contrast ?? 1)
    gl.uniform1f(u.saturation, filter.saturation ?? 1)
    gl.uniform1f(u.fade, filter.fade ?? 0)
    gl.uniform1f(u.vignette, filter.vignette ?? 0)
    gl.uniform1f(u.soft, filter.soft ?? 0)
    gl.uniform1f(u.amount, amount)
    gl.uniform3fv(u.tint, filter.tint ?? [0, 0, 0])
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }
}
