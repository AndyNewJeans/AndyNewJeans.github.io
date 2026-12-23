#version 300 es
precision highp float;
in vec2 vUv;
uniform float uTime;
uniform float uDark;
out vec4 fragColor;

float mottling(vec2 p) {
  vec2 q = floor(p);
  vec2 t = smoothstep(0.0, 1.0, fract(p));
  vec4 h = fract(sin(dot(q,vec2(13.1,71.7))+vec4(0,13.1,71.7,84.8))*4137.7);
  return mix(mix(h.x,h.y,t.x),mix(h.z,h.w,t.x),t.y);
}

void main() {
  vec2 p = vUv;
  float shade = 0.62*mottling(p*5.0+uTime*0.005)+0.38*mottling(p*13.0);
  float light = 1.0-smoothstep(-0.08,0.89,p.x+(1.0-p.y)*0.25+0.32*(shade-0.5));
  vec3 day = mix(vec3(0.026,0.115,0.052),vec3(0.73,0.81,0.62),light);
  vec3 night = mix(vec3(0.02,0.055,0.083),vec3(0.30,0.44,0.59),light);
  fragColor = vec4(mix(day,night,uDark)*(0.69+0.52*shade),1.0);
}
