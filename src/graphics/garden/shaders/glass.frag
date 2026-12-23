#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uBackground;
uniform sampler2D uBlur1;
uniform sampler2D uBlur2;
uniform sampler2D uBlur3;
uniform sampler2D uNormal;
uniform sampler2D uClarity;
uniform vec2 uResolution;
uniform vec2 uView;
uniform float uDark;
uniform float uDocked;
out vec4 fragColor;

const float PI = 3.14159265359;

vec3 sampleGlass(vec2 uv, float level) {
  uv = clamp(uv, vec2(0.002), vec2(0.998));
  if (level < 1.0) return mix(texture(uBackground, uv).rgb, texture(uBlur1, uv).rgb, level);
  if (level < 2.0) return mix(texture(uBlur1, uv).rgb, texture(uBlur2, uv).rgb, level - 1.0);
  return mix(texture(uBlur2, uv).rgb, texture(uBlur3, uv).rgb, level - 2.0);
}

float distributionGGX(float ndh, float roughness) {
  float a = roughness * roughness;
  float a2 = a * a;
  float denom = ndh * ndh * (a2 - 1.0) + 1.0;
  return a2 / max(PI * denom * denom, 0.00001);
}

void main() {
  vec2 uv = vUv;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 metric = vec2(aspect, 1.0);
  vec2 p = (uv - 0.5) * metric;

  // Interactive condensation-wipe & dragged-toy clarity lens (0 = authentic Glass Garden frost, 1 = crystal-clear wiped glass)
  float clarity = texture(uClarity, uv).r * (1.0 - uDocked * 0.90);
  float claritySmooth = smoothstep(0.04, 0.88, clarity);

  vec3 N = normalize(texture(uNormal, uv).rgb * 2.0 - 1.0);

  // Glass Garden baseline (roughness 0.52, refraction 0.85) dropping to crystal-clear 0.03 where wiped
  float effRough = mix(0.52, 0.03, claritySmooth * 0.94);
  float effRefract = mix(0.85, 0.16, claritySmooth * 0.88);

  vec2 offset = N.xy * 0.027 * effRefract / metric;
  vec2 refracted = clamp(uv + offset, vec2(0.002), vec2(0.998));

  float dist = texture(uBackground, refracted).a;
  float level = clamp(effRough * (0.40 + 2.90 * pow(dist, 0.72)), 0.0, 3.0);

  // Subtle physical chromatic separation along the hammered glass normal
  float disp = mix(0.025, 0.008, claritySmooth);
  vec3 transmitted = vec3(
    sampleGlass(uv + offset * (1.0 + disp), level).r,
    sampleGlass(refracted, level).g,
    sampleGlass(uv + offset * (1.0 - disp), level).b
  );

  // Fine architectural embedded wire mesh (*106 scale, sealed behind the front pebble bumps)
  vec2 wirePosition = (p + N.xy * 0.006 * effRefract + uView * 0.0015) * 106.0;
  vec2 cell = abs(fract(wirePosition - 0.5) - 0.5);
  vec2 aa = max(fwidth(wirePosition), vec2(0.001));
  vec2 wire = 1.0 - smoothstep(vec2(0.025) - aa * 0.5, vec2(0.025) + aa * 0.5, cell);
  float mesh = max(wire.x, wire.y);
  vec3 wireColor = mix(vec3(0.12, 0.17, 0.11), vec3(0.54, 0.68, 0.80), uDark);
  float wireAlpha = mix(0.27, 0.16, uDark);
  transmitted = mix(transmitted, wireColor, mesh * wireAlpha);

  // Authentic Glass Garden GGX microfacet specular + Schlick Fresnel lighting
  vec3 V = normalize(vec3(uView * 0.45, 1.5));
  vec3 L = normalize(vec3(vec2(-0.46, 0.39) + uView * vec2(0.30, 0.16) - p, 0.85));
  vec3 H = normalize(L + V);
  float ndh = clamp(dot(N, H), 0.0, 1.0);
  float ndl = clamp(dot(N, L), 0.0, 1.0);
  float fresnel = 0.045 + 0.955 * pow(1.0 - clamp(dot(V, H), 0.0, 1.0), 5.0);

  float broad = distributionGGX(ndh, 0.43 + effRough * 0.12);
  float sharp = distributionGGX(ndh, 0.34 + effRough * 0.10);
  float specular = min((broad * 0.96 + sharp * 0.04) * fresnel * ndl * mix(1.15, 1.05, uDark), 1.0);

  vec3 specTint = mix(vec3(0.92, 0.95, 0.87), vec3(0.76, 0.88, 0.99), uDark);
  vec3 color = transmitted * (1.0 - fresnel) + specTint * specular;

  // Delicate wet-meniscus glint right along the boundary of a wiped clarity trail
  float wetRim = claritySmooth * (1.0 - claritySmooth) * 4.0;
  color += specTint * wetRim * mix(0.085, 0.10, uDark);

  // Natural Glass Garden recessed frame falloff
  float edge = 1.0 - smoothstep(0.32, 0.90, length((uv - 0.5) * vec2(1.0, 0.85)));
  color *= 0.86 + 0.14 * edge;

  fragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
