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
  return 1.0 - smoothstep(0.0, 0.72, dist);
}

float heightAt(vec2 p) {
  vec2 warp = vec2(noise(p * 23.0), noise(p * 23.0 + 9.7)) - 0.5;
  vec2 q = p + warp * 0.009;
  vec2 rot = mat2(0.8, -0.6, 0.6, 0.8) * q;
  return 0.49 * pebble(q * 148.0) + 0.23 * pebble(rot * 279.0 + 3.18)
       + 0.18 * noise(q * 34.0) + 0.10 * noise(rot * 432.0);
}

void main() {
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
  vec2 e = vec2(0.00092, 0.0);
  float center = heightAt(p);
  float left = heightAt(p-e);
  float right = heightAt(p+e);
  float bottom = heightAt(p-e.yx);
  float top = heightAt(p+e.yx);
  vec2 slope = vec2(left-right,bottom-top) * 0.39;
  float curvature = 4.0*center - left - right - top - bottom;
  fragColor = vec4(0.5 + 0.5*slope,center,clamp(0.5 + curvature*0.9, 0.0, 1.0));
}
