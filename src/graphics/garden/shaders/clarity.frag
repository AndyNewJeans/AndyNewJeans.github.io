#version 300 es
precision highp float;

in vec2 vUv;

uniform sampler2D uPrev;
uniform vec2 uSize;
uniform float uDecay;
uniform float uMinSub;
uniform int uPointerMode;
uniform vec2 uPointerPrev;
uniform vec2 uPointerCur;
uniform float uPointerAlpha;
uniform int uToyCount;
uniform vec4 uToyRects[8];
uniform float uToyAlphas[8];

out vec4 fragColor;

// Matches Canvas2D createRadialGradient(cx, cy, r * 0.14, cx, cy, r)
// stops: 0.0 -> 1.0, 0.62 -> 0.52, 1.0 -> 0.0
float radialBrush(vec2 pPx, vec2 centerPx, vec2 radiusPx, float alpha) {
  vec2 d = (pPx - centerPx) / max(radiusPx, vec2(1.0));
  float dist = length(d);
  if (dist >= 1.0) return 0.0;
  float t = clamp((dist - 0.14) / 0.86, 0.0, 1.0);
  float falloff = t < 0.62
    ? mix(1.0, 0.52, t / 0.62)
    : mix(0.52, 0.0, (t - 0.62) / 0.38);
  return falloff * alpha;
}

void main() {
  float prev = texture(uPrev, vUv).r;
  float c = max(0.0, prev * uDecay - uMinSub);
  if (c < 0.0005) c = 0.0;

  vec2 pPx = vUv * uSize;

  // 1. Cursor condensation wipe trail (mode 2: moving 5-step segment r=25, mode 1: hover r=22)
  if (uPointerMode == 2) {
    vec2 radius = vec2(25.0);
    for (int s = 1; s <= 5; s++) {
      float f = float(s) * 0.2;
      vec2 pos = mix(uPointerPrev, uPointerCur, f);
      c = min(1.0, c + radialBrush(pPx, pos, radius, uPointerAlpha));
    }
  } else if (uPointerMode == 1) {
    c = min(1.0, c + radialBrush(pPx, uPointerCur, vec2(22.0), uPointerAlpha));
  }

  // 2. Interactive toy emitters (dragged vessels + declarative clarityAura)
  for (int i = 0; i < 8; i++) {
    if (i >= uToyCount) break;
    vec4 rect = uToyRects[i];
    c = min(1.0, c + radialBrush(pPx, rect.xy, rect.zw, uToyAlphas[i]));
  }

  fragColor = vec4(c, c, c, 1.0);
}
