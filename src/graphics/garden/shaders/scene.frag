#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uFar;
uniform sampler2D uNear;
uniform vec2 uView;
uniform float uAspect;
uniform float uTime;
uniform float uDark;
out vec4 fragColor;

vec2 coverUv(vec2 uv) {
  float imageAspect = 1600.0 / 1400.0;
  vec2 scale = vec2(min(1.0, uAspect / imageAspect), min(1.0, imageAspect / uAspect));
  return (uv - 0.5) * scale * 0.72 + 0.5;
}

void main() {
  vec2 p = coverUv(vUv);

  // Gentle organic conservatory breeze sway
  float swayFarX = sin(uTime * 0.48 + p.y * 2.5 + p.x * 1.4) * 0.0042 * (0.3 + p.y * 0.7);
  float swayFarY = cos(uTime * 0.36 + p.x * 2.1) * 0.0024;
  float swayNearX = sin(uTime * 0.65 + p.y * 3.0 + 1.1) * 0.0068 * (0.3 + p.y * 0.7);
  float swayNearY = cos(uTime * 0.50 + p.x * 2.6 + 0.5) * 0.0032;

  float windowLight = 1.0 - smoothstep(0.05, 0.92, p.x + 0.18 * (1.0 - p.y));

  // Day: Exact Glass Garden dramatic sunlit upper-left olive-gold sweeping into deep forest shadow on right
  vec3 dayColor = mix(vec3(0.018, 0.064, 0.044), vec3(0.77, 0.80, 0.65), windowLight);
  float dayHaze = exp(-length((p - vec2(0.20, 0.68)) * vec2(2.2, 1.4)) * 2.3);
  dayColor += dayHaze * vec3(0.20, 0.19, 0.12);

  // Night: Clean moonlit architectural slate-blue conservatory (matches #363940 desk with zero muddy brown)
  vec3 nightColor = mix(vec3(0.022, 0.044, 0.068), vec3(0.27, 0.39, 0.50), windowLight);
  float nightHaze = exp(-length((p - vec2(0.22, 0.68)) * vec2(2.1, 1.4)) * 2.2);
  nightColor += nightHaze * vec3(0.11, 0.17, 0.23);

  vec3 color = mix(dayColor, nightColor, uDark);

  vec2 farUv = clamp(p + uView * 0.018 + vec2(swayFarX, swayFarY), vec2(0.002), vec2(0.998));
  vec2 nearUv = clamp(p + uView * 0.035 + vec2(swayNearX, swayNearY), vec2(0.002), vec2(0.998));

  vec4 farLeaves = texture(uFar, farUv);
  vec4 nearLeaves = texture(uNear, nearUv);

  vec3 farTint = mix(vec3(0.63, 0.74, 0.58), vec3(0.28, 0.46, 0.56), uDark);
  vec3 nearTint = mix(vec3(0.80, 0.92, 0.68), vec3(0.38, 0.62, 0.68), uDark);

  color = mix(color, farLeaves.rgb * farTint, farLeaves.a * 0.72);
  color = mix(color, nearLeaves.rgb * nearTint, nearLeaves.a * 0.92);

  // Subtle lower-mid bounced leaf glow
  float bounce = exp(-length((p - vec2(0.40, 0.25)) * vec2(3.0, 2.0)) * 2.0);
  color += bounce * mix(vec3(0.065, 0.085, 0.025), vec3(0.028, 0.058, 0.082), uDark);

  // Authored optical layer distances: distant window (0.95), far vines (0.72), near leaves (0.20)
  float depth = mix(0.95, 0.72, farLeaves.a * 0.72);
  depth = mix(depth, 0.20, nearLeaves.a * 0.92);
  fragColor = vec4(color, depth);
}
