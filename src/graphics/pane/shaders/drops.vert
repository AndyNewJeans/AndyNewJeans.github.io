#version 300 es
precision highp float;
uniform vec4 uDrops[BATCH_SIZE];
uniform vec2 uSize;
out vec2 vLocal;
flat out vec2 vLens;

void main() {
  vec4 bead = uDrops[gl_InstanceID];
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
  vLocal = corner * 1.55;
  vLens = bead.zw;
  vec2 vUv = (bead.xy + vLocal * abs(bead.z)) / uSize;
  vUv.y = 1.0 - vUv.y;
  gl_Position = vec4(vUv * 2.0 - 1.0, 0.0, 1.0);
}
