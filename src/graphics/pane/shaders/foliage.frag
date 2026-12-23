#version 300 es
precision highp float;
in vec2 vBlade;
in vec3 vNormal;
in vec3 vPosition;
flat in float vSeed;
uniform float uDark;
out vec4 fragColor;

void main() {
  vec3 n = normalize(vNormal);
  vec3 l = normalize(vec3(-0.72,0.95,0.46));
  vec3 v = vec3(0.0,0.0,1.0);
  float x = abs(vBlade.x);
  float t = vBlade.y;
  float depth = vPosition.z;
  float rib = exp(-x*21.0)*(1.0-t);
  float fork = t*7.0 - x*(1.5 - 0.6*t) - 0.35*x*x;
  float veins = pow(max(0.0,cos(6.28318*fork)),12.0) * (1.0-x)*sin(t*3.14159);

  float light = max(0.0,dot(n,l)*0.63+0.37);
  float thin = 0.2 + 0.36*t + 0.23*x;
  float through = thin * (0.45 + 0.55*max(0.0,dot(-l,n)));
  float sun = smoothstep(0.29,0.96,vSeed) * (1.0 - 0.61*depth);
  // Breaks in the canopy illuminate the thin tips on the right.
  vec2 window = (vPosition.xy - vec2(0.79,0.47)) * vec2(1.45,1.0);
  float shaft = exp(-dot(window,window) * 52.0);
  float shine = pow(max(dot(n,normalize(v+l)),0.0),24.0);
  float exposure = 1.0 - 0.64 * smoothstep(1.16,1.74,vPosition.x + vPosition.y*0.96);
  vec3 pigment = mix(vec3(0.134,0.34,0.19),vec3(0.41,0.725,0.24),sun);
  vec3 day = pigment * (0.38 + 0.66*light) + vec3(0.46,0.38,0.14)*through*sun;
  day += vec3(0.84,0.72,0.18) * shaft * (thin + 0.23) * (0.32 + 0.72*sun);
  vec3 night = vec3(0.064,0.19,0.22) * (0.54+light) + vec3(0.08,0.28,0.24)*through*sun;
  night += vec3(0.12,0.23,0.20) * shaft * thin;
  vec3 color = mix(day,night,uDark) * exposure * (1.0 - 0.50*depth);
  color += mix(vec3(0.41,0.46,0.18),vec3(0.20,0.42,0.46),uDark)
         * (0.40*rib + 0.14*veins + 0.26*shine);
  fragColor = vec4(color,depth);
}
