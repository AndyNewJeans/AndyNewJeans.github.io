#version 300 es
precision highp float;
layout(location=0) in vec4 root;
layout(location=1) in vec4 pose;
uniform float uTime;
uniform float uAspect;
out vec2 vBlade;
out vec3 vNormal;
out vec3 vPosition;
flat out float vSeed;

mat2 spin(float a) {
  return mat2(cos(a), sin(a), -sin(a), cos(a));
}

void main() {
  float u = float(gl_VertexID % 7) / 3.0 - 1.0;
  float t = float(gl_VertexID / 7) / 12.0;
  float phase = pose.w * 31.0;
  float gust = sin(1.35*uTime + root.x*5.0 + phase) + 0.3*sin(2.4*uTime+phase);
  float blade = max(0.0,(t-0.084)/0.916);
  float width = pow(max(0.0,sin(3.14159*blade)),0.73) * (1.22-0.52*blade);
  width *= 0.19 + 0.115 * fract(phase);
  float arc = 0.48 + pose.z * 0.47;
  float curl = 0.28 * sin(phase) + gust * 0.038;
  vec3 pos = vec3(u * (width + 0.007) + curl*t*t, t, arc*t*(1.0-t) - u*u*width*0.48);
  vec3 norm = vec3(u*0.96, arc*(2.0*t-1.0)-u*1.92*curl*t, 1.0);
  mat2 pitch = spin(pose.z + gust*0.045);
  mat2 roll = spin(pose.y + 0.32*(t-0.5));
  mat2 heading = spin(pose.x);
  pos.yz = pitch * pos.yz;
  norm.yz = pitch * norm.yz;
  pos.xz = roll * pos.xz;
  norm.xz = roll * norm.xz;
  pos.xy = heading * pos.xy;
  norm.xy = heading * norm.xy;

  float scale = root.w * clamp(sqrt(uAspect * 0.65), 0.61, 1.16);
  float depth = clamp(root.z - pos.z * scale * 0.26, 0.005, 0.99);
  vec2 metric = vec2(uAspect,1.0);
  vec2 xy = root.xy + pos.xy * scale / metric;
  vNormal = normalize(norm);
  vPosition = vec3(xy,depth);
  vBlade = vec2(u,blade);
  vSeed = pose.w;
  gl_Position = vec4(xy*2.0-1.0, depth*2.0-1.0, 1.0);
}
