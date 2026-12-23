/**
 * Draws answer-sheet bubbles. WebGL2 when it is there, 2D canvas when it is not;
 * both take the same list. Decorative to assistive tech: every value shown here
 * also exists as text.
 */
export interface Bubble {
  /** Centre and radii in CSS pixels. */
  x: number;
  y: number;
  rx: number;
  ry: number;
  /** Printed outline, 0 to 1. */
  ring: number;
  /** Graphite darkness, 0 for none. */
  fill: number;
  /** How much of the scribble has been drawn, 0 to 1. */
  drawn: number;
  /** 0 to 25 prints that letter; -1 prints none. */
  letter: number;
  /** Varies the pencil texture. */
  seed: number;
  /** Outline is dashed: an answer that was lost. */
  dashed: number;
}

export interface BubblePainter {
  readonly kind: 'webgl' | 'canvas';
  resize(width: number, height: number): void;
  paint(bubbles: readonly Bubble[]): void;
  destroy(): void;
}

export interface Palette {
  ink: string;
  graphite: string;
  /** Font for printed letters, as a CSS family list. */
  letterFont: string;
}

const FLOATS = 10;
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

const VERTEX = `#version 300 es
layout(location=0) in vec2 corner;
layout(location=1) in vec4 box;
layout(location=2) in vec4 look;   // ring, fill, drawn, letter
layout(location=3) in vec2 extra;  // seed, dashed
uniform vec2 view;
out vec2 p; flat out vec2 r; flat out vec4 vLook; flat out vec2 vExtra;
void main() {
  r = box.zw; vLook = look; vExtra = extra;
  p = corner * (r + 2.0);
  vec2 at = (box.xy + p) / view * 2.0 - 1.0;
  gl_Position = vec4(at.x, -at.y, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 p; flat in vec2 r; flat in vec4 vLook; flat in vec2 vExtra;
uniform vec3 ink; uniform vec3 graphite; uniform sampler2D letters; uniform float px;
out vec4 color;
float hash(vec2 v) { return fract(sin(dot(v, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 v) {
  vec2 i = floor(v), f = fract(v); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  float k = length(p / r);
  float d = (k - 1.0) * k / max(length(p / (r * r)), 1e-4);   // distance to the edge, in pixels
  float ringA = vLook.x * (1.0 - smoothstep(0.35, 0.35 + px, abs(d + 0.5) - 0.15));
  if (vExtra.y > 0.5) ringA *= step(0.0, sin(atan(p.y, p.x) * 6.0));

  vec2 q = p + vExtra.x * 91.7;
  float edge = d + (noise(q * 0.7) - 0.5) * min(1.6, r.x * 0.15) + 0.5;
  float inside = 1.0 - smoothstep(-0.4, 0.6, edge);
  vec2 along = mat2(0.82, -0.57, 0.57, 0.82) * q;             // the angle a right hand shades at
  float grain = 0.6 * noise(along * vec2(0.22, 1.5)) + 0.4 * noise(q * 2.3);
  float stroke = dot(p / r, vec2(0.62, 0.55)) + (noise(along * vec2(0.3, 1.1)) - 0.5) * 0.5;
  float done = vLook.z >= 1.0 ? 1.0 : 1.0 - smoothstep(-0.15, 0.15, stroke - (vLook.z * 2.6 - 1.3));
  float f = vLook.y;
  float lead = f <= 0.0 ? 0.0 : inside * done * clamp(f * (0.74 + 0.52 * grain), 0.0, 1.0);

  float glyph = 0.0;
  if (vLook.w >= 0.0) {
    vec2 uv = p / (2.0 * min(r.x, r.y) * 1.16) + 0.5;
    if (all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0))))
      glyph = texture(letters, vec2((uv.x + vLook.w) / 26.0, uv.y)).a * 0.78;
  }
  float print = max(ringA, glyph);
  float a = lead + print * (1.0 - lead);
  color = vec4(graphite * lead + ink * print * (1.0 - lead), a);
}`;

function rgb(color: string): [number, number, number] {
  const n = parseInt(color.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const density = () => Math.min(2, window.devicePixelRatio || 1);

function webglPainter(canvas: HTMLCanvasElement, palette: Palette): BubblePainter | null {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
  if (!gl || gl.isContextLost()) return null;

  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'shader');
    return shader;
  };
  let program: WebGLProgram;
  try {
    program = gl.createProgram()!;
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'link');
  } catch (error) {
    console.warn('Bubbles: falling back to 2D canvas.', error);
    return null;
  }

  const corners = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, corners);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const instances = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, instances);
  for (const [slot, size, offset] of [[1, 4, 0], [2, 4, 4], [3, 2, 8]] as const) {
    gl.enableVertexAttribArray(slot);
    gl.vertexAttribPointer(slot, size, gl.FLOAT, false, FLOATS * 4, offset * 4);
    gl.vertexAttribDivisor(slot, 1);
  }

  const cell = 64;
  const sheet = document.createElement('canvas');
  sheet.width = cell * 26;
  sheet.height = cell;
  const pen = sheet.getContext('2d')!;
  pen.font = `600 ${cell * 0.72}px ${palette.letterFont}`;
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  [...ALPHABET].forEach((l, i) => pen.fillText(l, (i + 0.5) * cell, cell * 0.54));
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);

  gl.useProgram(program);
  const at = (name: string) => gl.getUniformLocation(program, name);
  gl.uniform3fv(at('ink'), rgb(palette.ink));
  gl.uniform3fv(at('graphite'), rgb(palette.graphite));
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);

  let data = new Float32Array(FLOATS * 256);
  return {
    kind: 'webgl',
    resize(width, height) {
      const d = density();
      canvas.width = Math.round(width * d);
      canvas.height = Math.round(height * d);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(at('view'), width, height);
      gl.uniform1f(at('px'), 1 / d + 0.25);
    },
    paint(bubbles) {
      if (data.length < bubbles.length * FLOATS) data = new Float32Array(bubbles.length * FLOATS * 2);
      let n = 0;
      for (const b of bubbles) {
        data[n++] = b.x;
        data[n++] = b.y;
        data[n++] = b.rx;
        data[n++] = b.ry;
        data[n++] = b.ring;
        data[n++] = b.fill;
        data[n++] = b.drawn;
        data[n++] = b.letter;
        data[n++] = b.seed;
        data[n++] = b.dashed;
      }
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, n), gl.DYNAMIC_DRAW);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, bubbles.length);
    },
    destroy() {
      // The context stays: a canvas can never get a second one, and React may remount this one.
      gl.deleteProgram(program);
      gl.deleteBuffer(corners);
      gl.deleteBuffer(instances);
    },
  };
}

function canvasPainter(canvas: HTMLCanvasElement, palette: Palette): BubblePainter {
  let pen = canvas.getContext('2d')!;
  if (!pen) {
    // A failed WebGL attempt leaves the canvas unusable for 2D, so draw on a fresh one.
    const fresh = canvas.cloneNode() as HTMLCanvasElement;
    canvas.after(fresh);
    canvas.hidden = true;
    canvas = fresh;
    pen = fresh.getContext('2d')!;
  }
  let d = 1;
  return {
    kind: 'canvas',
    resize(width, height) {
      d = density();
      canvas.width = Math.round(width * d);
      canvas.height = Math.round(height * d);
    },
    paint(bubbles) {
      pen.setTransform(d, 0, 0, d, 0, 0);
      pen.clearRect(0, 0, canvas.width, canvas.height);
      pen.textAlign = 'center';
      pen.textBaseline = 'middle';
      for (const b of bubbles) {
        pen.beginPath();
        pen.ellipse(b.x, b.y, Math.max(0, b.rx - 0.5), Math.max(0, b.ry - 0.5), 0, 0, Math.PI * 2);
        if (b.fill > 0) {
          pen.globalAlpha = Math.min(1, b.fill * b.drawn);
          pen.fillStyle = palette.graphite;
          pen.fill();
        }
        pen.globalAlpha = b.ring;
        pen.strokeStyle = palette.ink;
        pen.setLineDash(b.dashed ? [2, 2] : []);
        pen.stroke();
        if (b.letter >= 0) {
          pen.globalAlpha = 0.78 * (1 - b.fill * b.drawn);
          pen.fillStyle = palette.ink;
          pen.font = `600 ${Math.min(b.rx, b.ry) * 1.6}px ${palette.letterFont}`;
          pen.fillText(ALPHABET[b.letter] ?? '', b.x, b.y + 0.5);
        }
      }
      pen.globalAlpha = 1;
    },
    destroy() {},
  };
}

export function createPainter(canvas: HTMLCanvasElement, palette: Palette): BubblePainter {
  const forced = new URLSearchParams(window.location.search).has('nowebgl');
  return (forced ? null : webglPainter(canvas, palette)) ?? canvasPainter(canvas, palette);
}

export function paletteFrom(element: Element): Palette {
  const style = getComputedStyle(element);
  return {
    ink: style.getPropertyValue('--ink').trim(),
    graphite: style.getPropertyValue('--graphite').trim(),
    letterFont: style.fontFamily,
  };
}

/** Mark out of ten to pencil darkness. A zero is still a mark, so it still shows. */
export const darkness = (score: number): number => 0.1 + 0.86 * (score / 10);
