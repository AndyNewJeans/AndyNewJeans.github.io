#version 300 es
precision highp float;
in vec3 vNormal;
in vec4 vMaterial;
in vec3 vPattern;
in float vFace;
uniform float night;
uniform float engaged;
uniform float opening;
out vec4 fragColor;

float spot(vec2 uv, vec2 center, float r) {
  return 1.0-smoothstep(r-.014, r+.014, distance(uv, center));
}

vec4 pigment() {
  vec2 uv = vPattern.xy;
  int mark = int(vPattern.z+.5);
  vec4 dye = vMaterial;
  float dark = 0.;
  if (mark == 1) {
    float band = abs(uv.y+.12-.22*uv.x*uv.x);
    dark = 1.0-smoothstep(.115,.135,abs(band-.34));
  } else if (mark == 2 || mark == 3) {
    float side = mark == 2 ? -1. : 1.;
    uv.x *= side;
    if (uv.x < .016) discard;
    uv.y += engaged * (.09 + .048*sin(9.*uv.y));
    dark = spot(uv,vec2(.36,-.47),.172) + spot(uv,vec2(.72,.02),.165)
         + spot(uv,vec2(.29,.39),.18) + spot(uv,vec2(.46,.76),.105);
  } else if (mark == 4) {
    vec2 paper = sign(uv)*pow(abs(uv),vec2(.2));
    float fold = abs(paper.y + abs(paper.x)*1.17 - .18);
    dye.rgb *= .64 + .36*smoothstep(.025,.14,fold);
  }
  return mix(dye, vec4(.089,.045,.026,.04),clamp(dark,0.,1.));
}

// Softbox reflected in the polished face, with narrow conservatory mullions.
float windowLight(vec3 r) {
  vec2 q = mat2(.86,.51,-.51,.86)*(r.xy+vec2(.48,.64));
  vec2 edge = 1.-smoothstep(vec2(.30,.066),vec2(.35,.114),abs(q));
  float frame = smoothstep(.008,.023,abs(abs(q.x)-.127));
  return edge.x*edge.y*frame*smoothstep(.1,.44,r.z);
}

// The broad window reflection on the body is too large for a bead eye.
// Use a single soft catchlight and a warm crescent under the dark pupil.
vec4 eyeGlass(vec2 uv, vec3 n) {
  float open = smoothstep(.0, 1., opening);
  float lid = .17 - .40 * uv.x * uv.x;
  float y = uv.y - lid * (1. - open);
  float height = mix(.17, 1., open) * sqrt(max(0., 1. - uv.x * uv.x));
  float edge = abs(y) - height;
  float aa = max(.01, fwidth(edge) * .6);
  float coverage = 1. - smoothstep(-aa, aa, edge);
  if (coverage < .01) discard;
  float iris = smoothstep(.44, .71, length(uv)) * (1. - smoothstep(.74, .97, length(uv)));
  vec3 tint = mix(vec3(.26,.17,.08), vec3(.11,.22,.27),night);
  vec3 color = vec3(.043,.032,.029) + tint * iris * smoothstep(-.47,.87,uv.y) * open;
  vec2 glint = uv - vec2(-.27,-.33) + .16 * n.xy;
  float key = 1. - smoothstep(.145,.295,length(glint));
  float sky = .20 * smoothstep(.04,.95,-uv.y);
  color += vec3(1.,.99,.96) * open * (key + sky);
  color += .26 * open * (1. - smoothstep(.02, .16, length(glint - vec2(.39,-.09))));
  return vec4(color * coverage, coverage);
}

void main() {
  vec4 dye = pigment();
  vec3 n = normalize(vNormal);
  if (n.z < 0.) discard;
  if (abs(vPattern.z - 5.) < .5) {
    fragColor = eyeGlass(vPattern.xy,n);
    return;
  }
  vec3 r = reflect(vec3(0,0,-1), n);
  vec3 light = normalize(vec3(-.53,-.76,.5));
  float key = dot(n,light);
  float rim = 1.-n.z;
  float fresnel = .04 + .96*pow(rim,5.);
  float clear = dye.a;
  vec3 skylight = mix(vec3(1.,.99,.91),vec3(.66,.85,1.),night);
  vec3 color = dye.rgb * (.76+.24*key-.39*rim);
  color += (.14+.12*key)*dye.rgb*dye.rgb * (1.-clear);
  // Internal reflection at the far edge and a focused arc of transmitted light.
  float far = smoothstep(.0,.75,-key);
  vec3 inside = refract(vec3(0.,0.,-1.),n,1./1.51);
  vec3 back = reflect(inside,normalize(vec3(n.xy*.82,-n.z)));
  float arc = exp(-110.*pow(abs(n.z-.42),2.));
  float glint = pow(max(0.,dot(back,normalize(vec3(-.53,-.5,.7)))),9.);
  float band = smoothstep(-.6,-.1,back.y)*(1.-smoothstep(.1,.8,back.y));
  color *= 1. - clear * (.32*band + .16*rim);
  color += dye.rgb * clear * (.42*glint + .35*windowLight(back));
  color += skylight * clear * (.14*glint + .16*arc);
  color += dye.rgb * (arc*(.26+far*1.1)+far*.45)*(.22+clear);
  color += pow(dye.rgb,vec3(2.))*smoothstep(.6,1.,key)*.18;
  color *= mix(vec3(1.),vec3(.72,.85,1.),night);
  color = mix(color,skylight,fresnel*.76);
  float reflection = .75*windowLight(r) + .54*pow(max(0.,dot(r,light)),110.);
  reflection += .57 * pow(max(0.,dot(r,normalize(vec3(.8,-.38,.4)))),140.);
  reflection += .26 * pow(max(0.,dot(r,normalize(vec3(-.4,.81,-.45)))),65.);
  reflection += .39 * pow(max(0.,dot(r,normalize(vec3(.56,.78,-.23)))),85.);
  reflection += .22 * smoothstep(.76,.98,-r.y);
  reflection += .13 * smoothstep(.3,.9,-r.y);
  // Diffuse the reflected window on faces so it never runs into the eyes.
  if (vFace > 0.) {
    float face = smoothstep(.5, .9, max(max(dye.r,dye.g),dye.b));
    float soft = reflection * mix(.09, .26, face) + .16 * smoothstep(.3,1.,key);
    reflection = mix(reflection, soft, vFace);
  }
  color += skylight*reflection;
  float alpha = 1. - clear*clear*.68*(1.-smoothstep(.06,.72,rim))*(1.-min(1.,reflection));
  fragColor = vec4(min(vec3(1.),color)*alpha,alpha);
}
