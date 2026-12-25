#version 300 es
precision highp float;
in vec2 vUv;
uniform vec2 uSize;
uniform float uTime;
uniform vec4 uDraggedCup;
out vec4 fragColor;

//! Layering and proportions informed by the Heartfelt rain study in Hankz's glass lesson:
//! https://shader02.hkz404.com/lessons/wired-frosted-glass/
vec3 seed(vec2 cell) {
  vec3 v = fract(cell.xyx * vec3(0.1197, 0.1213, 0.1099));
  v += dot(v, v.zxy + 31.47);
  return fract(v.yxz * (v.zzy + v.xyx));
}

float cycle(float phase, float peak) {
  return smoothstep(0.0, peak, phase) * (1.0 - smoothstep(peak, 1.0, phase));
}

float condensation(vec2 p, float time) {
  vec2 grid = p * 52.0;
  vec3 rand = seed(floor(grid));
  vec2 delta = fract(grid) - mix(vec2(0.14), vec2(0.86), rand.xy);
  float pulse = cycle(fract(time + rand.z), 0.025);
  return pulse * fract(10.0 * rand.z) * (1.0 - smoothstep(0.0, 0.28, length(delta)));
}

// Stagger tall channels so the heads pause on the glass, then slip rapidly.
// The channel bends in pane coordinates, keeping residual drops fixed as the head moves.
vec2 rivulet(vec2 p, float time) {
  float column = floor(12.0 * p.x);
  float stagger = seed(vec2(column, 13.5)).x;
  vec2 cell = vec2(p.x * 12.0, (p.y + stagger + time * 0.75) * 2.0);
  vec3 key = seed(floor(cell));
  vec2 local = fract(cell);
  float wave = 20.0 * p.y;
  float bend = sin(wave + sin(wave)) * (key.z - 0.5);
  float center = 0.15 + 0.7 * (key.x + bend * min(key.x, 1.0 - key.x));
  float head = 0.05 + 0.9 * cycle(fract(time + key.z), 0.85);
  vec2 q = vec2(local.x - center, local.y - head);
  float body = 1.0 - smoothstep(0.0, 0.36, length(q * vec2(1.0, 6.0)));

  float taper = 1.0 - smoothstep(0.0, 1.0 - head, q.y);
  float behind = smoothstep(-0.02, 0.02, q.y);
  float width = sqrt(taper);
  float film = behind * taper * (1.0 - smoothstep(0.13 * taper, 0.21 * width + 0.0001, abs(q.x)));
  float distanceToBead = length(vec2(q.x, fract(p.y * 10.0) - 0.5));
  float beads = (1.0 - smoothstep(0.0, 0.28, distanceToBead)) * width * behind;
  return vec2(body + beads, film);
}

vec2 field(vec2 p) {
  float time = 0.20 * uTime;
  vec2 large = rivulet(p, time);
  vec2 fine = rivulet(p * 1.85, time);
  float sum = 1.9 * condensation(p, time) + large.x + fine.x;
  return vec2(smoothstep(0.30, 1.0, sum), max(1.9 * large.y, fine.y));
}

void main() {
  vec2 px = vUv * uSize;
  if (uDraggedCup.z > 0.0) {
    vec2 d = px - uDraggedCup.xy;
    px -= d * 0.68 * (1.0 - smoothstep(0.3, 1.4, length(d / uDraggedCup.zw)));
  }
  vec2 point = (px - uSize * 0.5) * (2.05 / uSize.y);
  vec2 rain = field(point);
  // Sample the height at subpixel distances. Screen derivatives lose the fine beads.
  vec2 neighbor = vec2(0.0);
  if (rain.x > 0.0) {
    neighbor.x = field(point + vec2(0.0009, 0.0)).x;
    neighbor.y = field(point + vec2(0.0, 0.0009)).x;
  }
  fragColor = vec4(rain.x, neighbor, rain.y);
}
