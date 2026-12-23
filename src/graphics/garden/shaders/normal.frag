#version 300 es
precision highp float;
in vec2 vUv;
uniform float uAspect;
out vec4 fragColor;

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash22(i).x, hash22(i + vec2(1.0, 0.0)).x, u.x),
    mix(hash22(i + vec2(0.0, 1.0)).x, hash22(i + vec2(1.0, 1.0)).x, u.x),
    u.y
  );
}

float pebble(vec2 p) {
  vec2 cell = floor(p);
  vec2 local = fract(p);
  float dist = 2.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 neighbor = vec2(float(x), float(y));
      vec2 delta = neighbor + 0.15 + 0.70 * hash22(cell + neighbor) - local;
      float cand = dot(delta, delta);
      // Polynomial smooth minimum rounds the Voronoi borders into real hammered glass pebbles
      float h = max(0.18 - abs(dist - cand), 0.0) / 0.18;
      dist = min(dist, cand) - h * h * 0.045;
    }
  }
  return dist;
}

float heightAt(vec2 p) {
  vec2 warp = vec2(noise(p * 23.0), noise(p * 23.0 + 9.7)) - 0.5;
  vec2 q = p + warp * 0.009;
  vec2 rot = mat2(0.8, -0.6, 0.6, 0.8) * q;
  return pebble(rot * 210.0) * 0.25 + noise(q * 320.0) * 0.48 + noise(rot * 540.0) * 0.27;
}

void main() {
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
  float e = 0.0007;
  vec2 slope = vec2(
    heightAt(p + vec2(e, 0.0)) - heightAt(p - vec2(e, 0.0)),
    heightAt(p + vec2(0.0, e)) - heightAt(p - vec2(0.0, e))
  );
  vec3 N = normalize(vec3(-slope * 0.58, 1.0));
  fragColor = vec4(N * 0.5 + 0.5, 1.0);
}
