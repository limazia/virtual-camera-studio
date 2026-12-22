import { AURA, ENERGY } from './aura-shaders';
import type { Mask } from './protocol';

const VERTEX = `#version 300 es
uniform float rowsDown;
out vec2 uv;
void main() {
  vec2 position = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  uv = vec2(position.x, position.y * rowsDown) * 0.5 + 0.5;
  gl_Position = vec4(position, 0.0, 1.0);
}`;

/** Flames are soft, so they are drawn small and enlarged. */
const WIDTH = 640;
const ENERGY_WIDTH = 384;
/** A gap in the video must not throw the flames across the picture. */
const MAX_STEP_S = 0.05;

type GL = WebGL2RenderingContext;
type Uniform = (gl: GL, at: WebGLUniformLocation | null) => void;

const number =
  (value: number): Uniform =>
  (gl, at) =>
    gl.uniform1f(at, value);
const unit =
  (value: number): Uniform =>
  (gl, at) =>
    gl.uniform1i(at, value);

/** Starts compiling. Asking for the outcome right away would block the video until it is known. */
function compile(gl: GL, fragment: string): WebGLProgram {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) throw new Error('The graphics context was lost');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  return program;
}

async function compiled(gl: GL, program: WebGLProgram): Promise<void> {
  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  while (parallel && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) {
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`Aura shader: ${gl.getProgramInfoLog(program)}`);
  }
}

function texture(gl: GL, minFilter: number): WebGLTexture {
  const created = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, created);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, minFilter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return created;
}

/**
 * The outline of the person feeds a small buffer of energy, which rises and dies a little each
 * frame. Flames therefore flow and trail behind movement instead of being redrawn from scratch.
 */
export class Aura {
  private readonly canvas = new OffscreenCanvas(WIDTH, 360);
  private readonly gl: GL;
  private readonly flow: WebGLProgram;
  private readonly flames: WebGLProgram;
  private readonly mask: WebGLTexture;
  private readonly buffer: WebGLFramebuffer;
  private energy: [WebGLTexture, WebGLTexture];
  private energyRows = 0;
  private uploaded: Mask | null = null;
  private previousMs = 0;

  constructor() {
    const gl = this.canvas.getContext('webgl2', { antialias: false, depth: false });
    if (!gl?.getExtension('EXT_color_buffer_float')) throw new Error('WebGL 2 is not available');
    this.gl = gl;
    this.flow = compile(gl, ENERGY);
    this.flames = compile(gl, AURA);
    this.mask = texture(gl, gl.LINEAR_MIPMAP_LINEAR);
    this.energy = [texture(gl, gl.LINEAR), texture(gl, gl.LINEAR)];
    this.buffer = gl.createFramebuffer();
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  }

  /** Compiles and draws once out of sight, so that the first aura does not stall the video. */
  async prepare(): Promise<void> {
    await Promise.all([this.flow, this.flames].map((program) => compiled(this.gl, program)));
    const ctx = new OffscreenCanvas(16, 9).getContext('2d');
    if (ctx) this.draw(ctx, { data: new Uint8Array(1), width: 1, height: 1 }, 0, 0);
  }

  /** `elapsedMs` counts from the start of the run. A smaller one than before starts afresh. */
  draw(ctx: OffscreenCanvasRenderingContext2D, mask: Mask, level: number, elapsedMs: number): void {
    const { gl } = this;
    const { width, height } = ctx.canvas;
    const rows = Math.round((WIDTH * height) / width);
    if (this.canvas.height !== rows) this.canvas.height = rows;
    this.prepareEnergy(Math.round((ENERGY_WIDTH * height) / width), elapsedMs < this.previousMs);
    this.upload(mask);

    const dt = Math.min(MAX_STEP_S, Math.max(0, elapsedMs - this.previousMs) / 1000);
    this.previousMs = elapsedMs;
    const shared = {
      mask: unit(0),
      energy: unit(1),
      aspect: number(width / height),
      elapsed: number(elapsedMs / 1000),
    };
    const [last, next] = this.energy;

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.buffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, next, 0);
    gl.viewport(0, 0, ENERGY_WIDTH, this.energyRows);
    this.run(this.flow, last, { ...shared, dt: number(dt), rowsDown: number(1) });

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, WIDTH, rows);
    this.run(this.flames, next, { ...shared, level: number(level), rowsDown: number(-1) });
    this.energy = [next, last];
    ctx.drawImage(this.canvas, 0, 0, width, height);
  }

  dispose(): void {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }

  private run(program: WebGLProgram, energy: WebGLTexture, uniforms: Record<string, Uniform>) {
    const { gl } = this;
    // biome-ignore lint/correctness/useHookAtTopLevel: this is WebGL, not a React hook.
    gl.useProgram(program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.mask);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, energy);
    for (const [name, set] of Object.entries(uniforms)) {
      set(gl, gl.getUniformLocation(program, name));
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private prepareEnergy(rows: number, afresh: boolean): void {
    if (rows === this.energyRows && !afresh) return;
    const { gl } = this;
    this.energyRows = rows;
    this.previousMs = 0;
    gl.activeTexture(gl.TEXTURE1);
    for (const item of this.energy) {
      gl.bindTexture(gl.TEXTURE_2D, item);
      // Without data the texture starts at zero: no flames.
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, ENERGY_WIDTH, rows, 0, gl.RED, gl.HALF_FLOAT, null);
    }
  }

  private upload(mask: Mask): void {
    if (mask === this.uploaded) return;
    this.uploaded = mask;
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.mask);
    const { width, height, data } = mask;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, width, height, 0, gl.RED, gl.UNSIGNED_BYTE, data);
    gl.generateMipmap(gl.TEXTURE_2D);
  }
}
