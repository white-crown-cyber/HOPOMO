// Hopomo's own colour filters. One small WebGL program draws every one of them, on the device.
export type Filter = {
  name: string
  exposure?: number; contrast?: number; saturation?: number
  tint?: [number, number, number] // added to the colours
  fade?: number // lifts the blacks
  vignette?: number; glow?: number // darker corners, brighter light tones (never blurred)
}

export const FILTERS: Filter[] = [
  { name: 'Original' },
  { name: 'Soft', exposure: 0.02, contrast: 0.95, glow: 0.25 },
  { name: 'Warm', exposure: 0.02, saturation: 1.08, tint: [0.07, 0.02, -0.05] },
  { name: 'Cool', contrast: 1.04, tint: [-0.04, 0, 0.08] },
  { name: 'Vivid', contrast: 1.12, saturation: 1.4 },
  { name: 'Film', contrast: 1.08, saturation: 0.85, tint: [0.04, 0.015, -0.02], fade: 0.06, vignette: 0.35 },
  { name: 'Fade', contrast: 0.86, saturation: 0.75, fade: 0.14 },
  { name: 'Noir', contrast: 1.25, saturation: 0, vignette: 0.3 },
  { name: 'Dusk', exposure: -0.03, contrast: 1.06, tint: [0.06, -0.025, 0.07], vignette: 0.25 },
  { name: 'Mint', exposure: 0.04, saturation: 0.95, tint: [-0.035, 0.05, 0.025], fade: 0.04 },
]

const VERTEX = `attribute vec2 p; varying vec2 uv; varying vec2 at; uniform float mirror; uniform vec2 crop;
void main() {
  at = vec2(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  vec2 seen = (at - 0.5) * crop;
  uv = vec2(mirror > 0.5 ? 0.5 - seen.x : 0.5 + seen.x, 0.5 + seen.y);
  gl_Position = vec4(p, 0.0, 1.0);
}`

const FRAGMENT = `precision mediump float; varying vec2 uv; varying vec2 at; uniform sampler2D image; uniform vec2 px;
uniform float exposure, contrast, saturation, fade, vignette, glow, amount, beauty; uniform vec3 tint;

// Beauty: evens out skin-coloured areas only. Neighbours across an edge hardly count, so eyes, hair and lips stay sharp.
vec3 smoothSkin(vec3 middle) {
  float cb = dot(middle, vec3(-0.169, -0.331, 0.5)), cr = dot(middle, vec3(0.5, -0.419, -0.081));
  float skin = smoothstep(0.01, 0.04, cr) * (1.0 - smoothstep(0.16, 0.2, cr)) * smoothstep(-0.18, -0.13, cb) * (1.0 - smoothstep(0.0, 0.03, cb));
  if (skin <= 0.0) return middle;
  vec3 sum = middle;
  float total = 1.0;
  for (int i = 0; i < 16; i++) {
    float turn = float(i) * 2.39996, reach = 2.0 + float(i) * 0.8;
    vec3 near = texture2D(image, uv + vec2(cos(turn), sin(turn)) * reach * px).rgb;
    vec3 gap = near - middle;
    float weight = max(0.0, 1.0 - dot(gap, gap) * 18.0);
    sum += near * weight;
    total += weight;
  }
  float strength = beauty * skin;
  return mix(middle, sum / total, strength * 0.9) + strength * 0.045;
}
void main() {
  vec3 original = texture2D(image, uv).rgb;
  if (beauty > 0.0) original = smoothSkin(original);
  vec3 c = mix(original, 1.0 - (1.0 - original) * (1.0 - original), glow);
  c += exposure;
  c = (c - 0.5) * contrast + 0.5;
  c = mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, saturation);
  c += tint;
  c = c * (1.0 - fade) + fade;
  c *= 1.0 - vignette * smoothstep(0.35, 0.75, distance(at, vec2(0.5)));
  gl_FragColor = vec4(mix(original, clamp(c, 0.0, 1.0), amount), 1.0);
}`

// "crop" is the part of the frame that is kept. Returns a function that draws one video frame through a filter, or null when WebGL is missing.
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
  const u = Object.fromEntries(['mirror', 'crop', 'px', 'exposure', 'contrast', 'saturation', 'fade', 'vignette', 'glow', 'amount', 'beauty', 'tint'].map((n) => [n, at(n)]))

  return (video: HTMLVideoElement, filter: Filter, amount: number, mirror: boolean, beauty = 0, crop: [number, number] = [1, 1]) => {
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video)
    gl.uniform1f(u.mirror, mirror ? 1 : 0)
    gl.uniform2f(u.crop, crop[0], crop[1])
    gl.uniform2f(u.px, crop[0] / canvas.width, crop[1] / canvas.height)
    gl.uniform1f(u.beauty, beauty)
    gl.uniform1f(u.exposure, filter.exposure ?? 0)
    gl.uniform1f(u.contrast, filter.contrast ?? 1)
    gl.uniform1f(u.saturation, filter.saturation ?? 1)
    gl.uniform1f(u.fade, filter.fade ?? 0)
    gl.uniform1f(u.vignette, filter.vignette ?? 0)
    gl.uniform1f(u.glow, filter.glow ?? 0)
    gl.uniform1f(u.amount, amount)
    gl.uniform3fv(u.tint, filter.tint ?? [0, 0, 0])
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }
}
