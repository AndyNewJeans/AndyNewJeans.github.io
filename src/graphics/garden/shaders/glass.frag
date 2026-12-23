#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uBackground;
uniform sampler2D uBlur1;
uniform sampler2D uBlur2;
uniform sampler2D uBlur3;
uniform sampler2D uNormal;
uniform sampler2D uClarity;
uniform sampler2D uText;
uniform vec2 uResolution;
uniform vec2 uView;
uniform float uDark;
uniform float uDocked;
uniform float uTextAlpha;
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

// Samples the embedded conservatory glass lettering with subtle frost scatter that
// clears to razor-sharp optics whenever the cursor or Loupe wipes condensation away.
vec4 sampleFrostedText(vec2 uv, float frostPx) {
  vec2 texel = frostPx / max(uResolution, vec2(1.0));
  vec4 c = texture(uText, clamp(uv, vec2(0.001), vec2(0.999)));
  if (frostPx <= 0.15) return c;
  vec4 s1 = texture(uText, clamp(uv + vec2(texel.x, texel.y * 0.5), vec2(0.001), vec2(0.999)));
  vec4 s2 = texture(uText, clamp(uv + vec2(-texel.x, -texel.y * 0.5), vec2(0.001), vec2(0.999)));
  vec4 s3 = texture(uText, clamp(uv + vec2(-texel.x * 0.5, texel.y), vec2(0.001), vec2(0.999)));
  vec4 s4 = texture(uText, clamp(uv + vec2(texel.x * 0.5, -texel.y), vec2(0.001), vec2(0.999)));
  return c * 0.44 + (s1 + s2 + s3 + s4) * 0.14;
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

  // Physically embedded glass lettering (shallow optical plane right behind the hammered surface):
  // gently refracted by the micro-pebble normals, casts a soft sunlit shadow behind the pane,
  // and snaps from soft acid-etched frost into crystal sharpness when wiped clear.
  float textMask = 0.0;
  if (uTextAlpha > 0.002) {
    vec2 textRefract = N.xy * (0.0046 * effRefract) / metric;
    vec2 textParallax = uView * vec2(0.0032, 0.0024);
    vec2 textUv = uv + textRefract + textParallax;

    // Soft transmitted shadow cast slightly down-right by the upper-left conservatory light
    vec2 shadowUv = textUv + vec2(-0.0026 / aspect, 0.0038);
    float shadowMask = sampleFrostedText(shadowUv, mix(3.4, 1.4, claritySmooth)).a * uTextAlpha;
    vec3 shadowTint = mix(vec3(0.03, 0.09, 0.05), vec3(0.02, 0.04, 0.08), uDark);
    transmitted = mix(transmitted, shadowTint, shadowMask * mix(0.32, 0.40, uDark));

    // Main frosted / etched lettering sample (soft frost at rest -> crisp crystal under clarity lens)
    vec4 textSample = sampleFrostedText(textUv, mix(1.45, 0.0, claritySmooth));
    textMask = textSample.a * uTextAlpha;

    // Title (R ~ 1.0) shines slightly brighter than subtitle (R ~ 0.83)
    float isTitle = smoothstep(0.86, 0.96, textSample.r);
    float paneLight = clamp(1.08 - (uv.x * 0.16 + (1.0 - uv.y) * 0.08), 0.86, 1.08);
    vec3 etchedDay = vec3(0.99, 0.99, 0.96) * paneLight;
    vec3 etchedNight = vec3(0.93, 0.97, 1.00) * paneLight;
    vec3 etchedColor = mix(etchedDay, etchedNight, uDark);

    // Subtle frosted translucency (lets a hint of conservatory color breathe through the etch)
    float etchOpacity = mix(0.76, 0.90, isTitle) + claritySmooth * 0.07;
    transmitted = mix(transmitted, etchedColor, clamp(textMask * etchOpacity, 0.0, 0.96));
  }

  // Fine architectural embedded wire mesh (*106 scale) crosses organically across both foliage & lettering
  vec2 wirePosition = (p + N.xy * 0.006 * effRefract + uView * 0.0015) * 106.0;
  vec2 cell = abs(fract(wirePosition - 0.5) - 0.5);
  vec2 aa = max(fwidth(wirePosition), vec2(0.001));
  vec2 wire = 1.0 - smoothstep(vec2(0.025) - aa * 0.5, vec2(0.025) + aa * 0.5, cell);
  float mesh = max(wire.x, wire.y);
  vec3 wireColor = mix(vec3(0.12, 0.17, 0.11), vec3(0.54, 0.68, 0.80), uDark);
  float wireAlpha = mix(0.27, 0.16, uDark) * mix(1.0, 0.52, textMask);
  transmitted = mix(transmitted, wireColor, mesh * wireAlpha);

  // Authentic Glass Garden GGX microfacet specular + Schlick Fresnel lighting over the whole pane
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
