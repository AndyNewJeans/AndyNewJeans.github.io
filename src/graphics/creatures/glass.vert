#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in vec4 material;
layout(location=3) in vec3 pattern;
uniform vec3 body;
uniform vec3 pivot;
uniform vec3 angles;
uniform bool bendNeck;
uniform vec3 offset;
out vec3 vNormal;
out vec4 vMaterial;
out vec3 vPattern;
out float vFace;

mat3 rotation(vec3 a) {
  vec3 c = cos(a), s = sin(a);
  return mat3(c.z,s.z,0, -s.z,c.z,0, 0,0,1)
       * mat3(c.y,0,-s.y, 0,1,0, s.y,0,c.y)
       * mat3(1,0,0, 0,c.x,s.x, 0,-s.x,c.x);
}

void main() {
  mat3 whole = rotation(body);
  // Blend the gecko's neck into its torso when it looks around.
  float weight = bendNeck ? smoothstep(2., 22., position.x) : 1.;
  mat3 joint = rotation(angles * weight);
  vec3 p = whole * (joint * (position - pivot) + pivot + offset);
  vNormal = whole * joint * normal;
  vMaterial = material;
  vPattern = pattern;
  // The gecko has a continuous torso and head. Preserve the shine below its neck.
  vFace = pattern.z > 5.5 ? weight : 0.;
  gl_Position = vec4(p / vec3(50., -50., -80.), 1.);
}
