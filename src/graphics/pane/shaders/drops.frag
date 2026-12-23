#version 300 es
precision highp float;
in vec2 vLocal;
flat in vec2 vLens;
uniform vec2 uSize;
out vec4 fragColor;

float heightAt(vec2 p) {
  float weight = smoothstep(2.6, 5.6, vLens.x);
  p.y *= 1.08 - weight * 0.25;
  p.x += weight * 0.095 * sin(p.y * 3.6 + vLens.x * 7.0);
  p.x *= 1.0 + weight * (0.08 - 0.25 * p.y);
  float h = 1.0 - smoothstep(0.0, 1.5, length(p));
  return smoothstep(0.30, 1.0, h) * vLens.y;
}

void main() {
  if (vLens.x < 0.0) {
    float film = 1.0 - smoothstep(0.56, 1.12, length(vLocal * vec2(1.0, 0.78)));
    fragColor = vec4(0.0, 0.0, 0.0, film * vLens.y);
    return;
  }
  float stepPx = 0.0009 * uSize.y / (2.05 * vLens.x);
  fragColor = vec4(heightAt(vLocal), heightAt(vLocal + vec2(stepPx, 0.0)),
                   heightAt(vLocal - vec2(0.0, stepPx)), 0.0);
}
