/** Runs over the whole picture. `uv` starts at the top left, as do the rows of every texture. */
const COMMON = `#version 300 es
precision highp float;
precision highp sampler2D;
in vec2 uv;
out vec4 color;
uniform sampler2D mask;
uniform sampler2D energy;
uniform float aspect;
uniform float elapsed;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(hash(i), hash(i + vec2(1, 0)), f.x),
    mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

float fbm(vec2 p) {
  return noise(p) * 0.55 + noise(p * 2.1 + 17.0) * 0.3 + noise(p * 4.3 + 41.0) * 0.15;
}

// B-spline filter: hides the coarse grid of the mask, and with a mipmap it is a wide blur.
float person(vec2 at, int lod) {
  vec2 size = vec2(textureSize(mask, lod));
  vec2 p = at * size - 0.5, f = fract(p);
  p -= f;
  vec2 g = 1.0 - f;
  vec2 w0 = g * g * g / 6.0;
  vec2 w1 = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0;
  vec2 w3 = f * f * f / 6.0;
  vec2 low = w0 + w1, high = 1.0 - low;
  vec2 a = (p - 0.5 + w1 / low) / size, b = (p + 1.5 + w3 / high) / size;
  float l = float(lod);
  return low.y * (low.x * textureLod(mask, a, l).r + high.x * textureLod(mask, vec2(b.x, a.y), l).r)
    + high.y * (low.x * textureLod(mask, vec2(a.x, b.y), l).r + high.x * textureLod(mask, b, l).r);
}
`;

export const ENERGY = `${COMMON}
uniform float dt;

void main() {
  vec2 p = uv * vec2(aspect, 1.0);
  vec2 rising = p + vec2(0.0, elapsed * 0.35);

  vec2 e = 1.5 / vec2(textureSize(mask, 3));
  vec2 outward = vec2(
    person(uv - vec2(e.x, 0), 3) - person(uv + vec2(e.x, 0), 3),
    person(uv - vec2(0, e.y), 3) - person(uv + vec2(0, e.y), 3));
  vec2 swirl = vec2(noise(rising * 7.0 + 3.0), noise(rising * 7.0 + 57.0)) - 0.5;
  vec2 velocity = vec2(0.0, -0.4) + outward * 0.18 + swirl * vec2(0.6, 0.25);

  float decay = mix(1.3, 6.0, fbm(rising * vec2(9.0, 4.0) + 9.0));
  float carried = texture(energy, uv - velocity * dt / vec2(aspect, 1.0)).r * exp(-decay * dt);

  // The whole person burns, not only the outline: a thin outline would leave one ring per frame.
  float m = person(uv, 0);
  float fuel = smoothstep(0.25, 0.75, fbm(rising * vec2(11.0, 7.0) + swirl));
  color = vec4(max(carried, smoothstep(0.1, 0.6, m) * (0.42 + 0.58 * fuel)));
}`;

export const AURA = `${COMMON}
uniform float level;

// Embers: at most one in each cell of a grid that rises with the flames.
float sparks(vec2 p) {
  vec2 grid = (p + vec2(0.012 * sin(p.y * 40.0 + elapsed * 3.0), elapsed * 0.32)) * 20.0;
  vec2 cell = floor(grid);
  float seed = hash(cell + 7.0);
  vec2 centre = 0.25 + 0.5 * vec2(hash(cell + 13.0), hash(cell + 29.0));
  float size = mix(0.03, 0.09, hash(cell + 3.0));
  float glow = size / (length(fract(grid) - centre) + 0.01);
  float twinkle = 0.6 + 0.4 * sin(elapsed * 9.0 + seed * 90.0);
  return step(0.72, seed) * twinkle * min(glow * glow, 1.5) * smoothstep(0.5, 0.2, length(fract(grid) - 0.5));
}

const vec3 DEEP = vec3(0.08, 0.36, 1.0);
const vec3 CYAN = vec3(0.4, 0.82, 1.0);
const vec3 WHITE = vec3(0.93, 0.98, 1.0);

void main() {
  vec2 p = uv * vec2(aspect, 1.0);
  float m = mix(person(uv, 0), person(uv, 1), 0.5);
  float near = person(uv, 2);
  float wide = person(uv, 4);
  float outside = 1.0 - smoothstep(0.25, 0.8, m);

  // Fine strands, stretched along the flow.
  float strands = fbm(vec2(p.x * 38.0 + 2.0 * noise(p * 6.0), p.y * 9.0 + elapsed * 5.0));
  float e = texture(energy, uv).r;
  float flame = e * mix(0.55, 1.35, strands);

  float core = smoothstep(0.42, 0.95, flame);
  vec3 light = DEEP * smoothstep(0.03, 0.7, flame) * 0.85
    + CYAN * smoothstep(0.15, 0.75, flame) * 0.65
    + WHITE * core * 0.8;
  float halo = smoothstep(0.0, 0.7, wide);
  float reach = smoothstep(0.0, 0.6, person(uv + vec2(0.0, 0.05), 5));
  light += mix(DEEP, CYAN, 0.35) * (halo * 0.4 + reach * 0.16);
  light += mix(CYAN, WHITE, 0.6) * sparks(p) * smoothstep(0.03, 0.4, reach);

  // Light that wraps around the person, gone a few pixels in, so the face stays clean.
  float rim = smoothstep(0.35, 0.6, m) * pow(1.0 - smoothstep(0.45, 0.95, near), 2.0);
  vec3 wrap = mix(CYAN, WHITE, 0.4) * rim * (0.25 + 0.45 * e);

  // Bright rooms leave no headroom for light, so the background dims under the glow.
  float dim = outside * (0.22 + 0.4 * halo);
  vec3 sum = light * outside + wrap;
  float cover = max(dim, max(sum.r, max(sum.g, sum.b)) * 0.85);
  color = vec4(min(sum, 1.0), clamp(cover, 0.0, 1.0)) * level;
}`;
