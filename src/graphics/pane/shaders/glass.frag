#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uBackground;
uniform sampler2D uBlur1;
uniform sampler2D uBlur2;
uniform sampler2D uBlur3;
uniform sampler2D uBlur4;
uniform sampler2D uNormal;
uniform sampler2D uRain;
uniform sampler2D uText;
uniform vec2 uResolution;
uniform vec4 uCups[CUP_COUNT];
uniform float uRadius;
uniform float uDark;
uniform vec2 uSize;
uniform float uTextAlpha;
uniform vec4 uTextEntry; // xyz = line breaks, w = first-load progress
out vec4 fragColor;

const float PI = 3.14159265359;

vec3 sampleGlass(vec2 uv, float level) {
  uv = clamp(uv, vec2(0.002), vec2(0.998));
  if (level < 1.0) return mix(texture(uBackground, uv).rgb, texture(uBlur1, uv).rgb, level);
  if (level < 2.0) return mix(texture(uBlur1, uv).rgb, texture(uBlur2, uv).rgb, level - 1.0);
  if (level < 3.0) return mix(texture(uBlur2, uv).rgb, texture(uBlur3, uv).rgb, level - 2.0);
  return mix(texture(uBlur3, uv).rgb, texture(uBlur4, uv).rgb, level - 3.0);
}

float distributionGGX(float ndh, float roughness) {
  float a = roughness * roughness;
  float a2 = a * a;
  float denom = ndh * ndh * (a2 - 1.0) + 1.0;
  return a2 / max(PI * denom * denom, 1e-9);
}

float highlight(float ndh, float ndv, float ndl, float roughness) {
  float k = 0.125 * (1.0 + roughness) * (1.0 + roughness);
  float visible = ndv / mix(ndv, 1.0, k);
  float lit = ndl / mix(ndl, 1.0, k);
  return distributionGGX(ndh, roughness) * visible * lit * ndl / (4.0 * ndv * ndl + 0.08);
}

vec4 sampleFrostedText(vec2 uv, float frostPx) {
  vec2 texel = frostPx / vec2(textureSize(uText, 0));
  vec4 c = texture(uText, clamp(uv, vec2(0.001), vec2(0.999)));
  vec4 s1 = texture(uText, clamp(uv + vec2(texel.x, texel.y * 0.5), vec2(0.001), vec2(0.999)));
  vec4 s2 = texture(uText, clamp(uv + vec2(-texel.x, -texel.y * 0.5), vec2(0.001), vec2(0.999)));
  vec4 s3 = texture(uText, clamp(uv + vec2(-texel.x * 0.5, texel.y), vec2(0.001), vec2(0.999)));
  vec4 s4 = texture(uText, clamp(uv + vec2(texel.x * 0.5, -texel.y), vec2(0.001), vec2(0.999)));
  return c * 0.44 + (s1 + s2 + s3 + s4) * 0.14;
}

void main() {
  vec2 uv = vUv;
  // A clear rubber cup magnifies the wire through its center. Its compressed
  // lip bends the light back in the opposite direction and seals out rain.
  float seal = 0.0;
  for (int i = 0; i < uCups.length(); i++) {
    vec4 cup = uCups[i];
    vec2 d = vUv - cup.xy;
    vec2 local = d * cup.zw;
    float rr = dot(local, local);
    if (cup.z == 0.0 || rr >= 0.94) continue;
    seal = 1.0 - smoothstep(0.77, 0.94, rr);
    float dome = 0.37 * (1.0 - smoothstep(0.05, 0.68, rr));
    float flange = 0.125 * smoothstep(0.50, 0.72, rr);
    uv -= d * (dome - flange) * seal;
    break;
  }
  float aspect = uSize.x / uSize.y;
  vec2 metric = vec2(aspect, 1.0);
  vec2 plane = (uv - 0.5) * metric;

  // Distance from the same rounded cut as the DOM clip, in CSS pixels.
  // The polished bevel refracts both the embedded wire and the foliage.
  vec2 pos = (uv - 0.5) * uSize;
  vec2 arc = max(abs(pos) - 0.5 * uSize + uRadius, 0.0);
  float span = length(arc);
  float edgePx = max(0.0, uRadius - span);
  vec2 inward = -sign(pos) * arc / max(span, 0.001);
  float bevel = 1.0 - smoothstep(0.0, 9.0, edgePx);
  vec2 edgeBend = inward * (3.5 * bevel * bevel);

  vec4 rain = texture(uRain, vUv) * (1.0 - seal);
  // Resolve the greeting out of the frost one line at a time using the
  // existing ink texture. Resizing and switching fonts keep the same clock.
  float reveal = 1.0;
  if (uTextEntry.w < 1.0) {
    float line = dot(step(vec3(uv.y), uTextEntry.xyz), vec3(1.0));
    float start = 0.14 + 0.15 * line;
    reveal = smoothstep(start, start + 0.41, uTextEntry.w);
  }
  float inkAlpha = uTextAlpha * reveal;
  // Skip the eleven lettering and shadow samples outside the measured mask.
  vec2 maskScale = uResolution / vec2(textureSize(uText, 0));
  vec2 maskPos = (uv - 0.5) * maskScale;
  bool nearText = inkAlpha > 0.0 && all(lessThanEqual(abs(maskPos), vec2(0.5)));
  float ink = nearText ? texture(uText, maskPos + 0.5).a * inkAlpha : 0.0;
  rain *= 1.0 - 0.72 * ink;
  float drop = rain.r;
  float wet = max(0.95 * drop, 0.84 * rain.a);
  vec2 slope = rain.gb - drop;
  vec2 deflection = clamp(slope * 8.5, -1.2, 1.2);

  vec4 reliefMap = texture(uNormal, uv);
  vec2 grain = reliefMap.rg * 2.0 - 1.0;
  vec2 surface = mix(grain, deflection, drop * 0.88);
  vec2 refractingSlope = mix(grain, deflection * 1.45, drop * 0.92);
  vec3 N = normalize(vec3(surface * 1.28, 1.0));
  vec3 lens = normalize(vec3(clamp(deflection, -0.85, 0.85), 1.0));
  float dryness = 1.0 - 0.90 * wet;
  float effRefract = 0.85 * (1.0 - wet * 0.94);
  // The droplet bends both the embedded mesh and the light arriving from behind it.
  vec2 rayBend = refractingSlope * 0.08 / metric;
  vec2 waterBend = slope * 0.22 / metric;
  vec2 probe = clamp(uv + 0.55 * rayBend + 0.5 * waterBend, vec2(0.002), vec2(0.998));
  float depth = texture(uBackground, probe).a;
  float neighborhood = texture(uBlur1, probe).a;
  float near = 1.0 - smoothstep(0.06,0.25,depth);
  float optical = mix(max(depth,neighborhood*0.77),depth*0.48,near);
  float frost = clamp(pow(optical,0.72)*1.13,0.0,1.0) * dryness;
  vec2 offset = rayBend * (0.72 + 0.62 * frost) + waterBend + edgeBend / uSize;
  vec2 refracted = clamp(uv + offset, vec2(0.002), vec2(0.998));

  float level = 4.0 * frost;
  float clearing = 1.0 - smoothstep(0.04,0.56,uv.x + 0.25*(0.7-uv.y));
  float haze = clamp(0.075 + 0.23*optical + clearing*(0.63 + 0.16*uv.y),0.0,0.94);
  haze *= mix(0.47,1.0,smoothstep(0.03,0.22,optical));
  // Subtle physical chromatic separation along the hammered glass normal
  const float disp = 0.046;
  vec3 transmitted = vec3(
    sampleGlass(uv + offset * (1.0 + disp), level).r,
    sampleGlass(refracted, level).g,
    sampleGlass(uv + offset * (1.0 - disp), level).b
  );

  // Rounded crests focus transmitted light, while the hollows are shaded.
  vec3 mist = mix(vec3(0.555,0.675,0.505),vec3(0.14,0.235,0.35),uDark);
  haze *= 1.0 - wet * 0.45;
  transmitted = mix(transmitted,mist + clearing * mix(0.17,0.12,uDark),haze);
  float focus = dot(reliefMap.ba - 0.5, vec2(0.045,0.125)) + dot(grain,vec2(-0.10,0.12));
  transmitted *= 1.0 + focus * dryness;
  transmitted = mix(transmitted,texture(uBlur4,uv).rgb,0.06*frost*(1.0-clearing));

  // Keep the light behind the etched headline in the shade of the canopy.
  vec2 shadePos = (uv - vec2(0.5,0.50)) * vec2(min(aspect,1.45),1.38);
  float shade = 1.0 - smoothstep(0.12,0.43,length(shadePos));
  transmitted *= 1.0 - shade*uTextAlpha*0.31;

  // Etched lettering sits just behind the hammered surface.
  float textMask = 0.0;
  if (nearText && uTextAlpha > 0.002) {
    vec2 textRefract = grain * (0.0031 * effRefract) / metric + deflection * drop * 1.15 / uSize;
    vec2 textUv = maskPos + 0.5 + textRefract * maskScale;

    // Soft transmitted shadow cast slightly down-right by the upper-left conservatory light
    vec2 shadowUv = textUv + vec2(-0.0026 / aspect, 0.0038) * maskScale;
    float shadowMask = sampleFrostedText(shadowUv, 3.4).a * inkAlpha;
    vec3 shadowTint = mix(vec3(0.03, 0.09, 0.05), vec3(0.02, 0.04, 0.08), uDark);
    transmitted = mix(transmitted, shadowTint, shadowMask * mix(0.32, 0.40, uDark));

    float frostPx = 0.58 * (1.0 - wet * 0.85) + 3.5 * (1.0 - reveal);
    vec4 textSample = sampleFrostedText(textUv, frostPx);
    textMask = textSample.a * inkAlpha;

    // Title (R ~ 1.0) shines slightly brighter than subtitle (R ~ 0.83)
    float isTitle = smoothstep(0.86, 0.96, textSample.r);
    float paneLight = clamp(1.08 - (uv.x * 0.16 + (1.0 - uv.y) * 0.08), 0.86, 1.08);
    vec3 etchedDay = vec3(0.99, 0.99, 0.96) * paneLight;
    vec3 etchedNight = vec3(0.93, 0.97, 1.00) * paneLight;
    vec3 etchedColor = mix(etchedDay, etchedNight, uDark);

    // Subtle frosted translucency (lets a hint of conservatory color breathe through the etch)
    float etchOpacity = mix(0.89, 0.94, isTitle);
    transmitted = mix(transmitted, etchedColor, clamp(textMask * etchOpacity, 0.0, 0.96));
  }

  vec3 world = vec3(plane, 0.0);
  vec3 V = normalize(vec3(0.0, 0.0, 1.238) - world);
  vec3 L = normalize(vec3(-0.48, 0.50, 1.64) - world);
  vec3 H = normalize(L + V);
  float ndh = clamp(dot(N, H), 0.0, 1.0);
  float ndl = clamp(dot(N, L), 0.0, 1.0);
  float fresnel = 0.045 + 0.955 * pow(1.0 - clamp(dot(V, H), 0.0, 1.0), 5.0);

  // Embed the mesh just under the front surface, with a wider soft shadow
  // and a narrow metal reflection under each refracting bead.
  vec2 strand = 54.0 * (plane + edgeBend / uSize.y + refractingSlope * 0.00384);
  vec2 cell = abs(fract(strand + 0.5) - 0.5);
  vec2 aa = max(fwidth(strand), vec2(0.001));
  vec2 wire = 1.0 - smoothstep(0.025 - 0.75 * aa, 0.025 + 1.05 * aa, cell);
  vec2 penumbra = 1.0 - smoothstep(0.072 - 1.3 * aa, 0.072 + 1.8 * aa, cell);
  float mesh = max(wire.x, wire.y);
  float portrait = 1.0 - smoothstep(0.56, 1.15, aspect);
  float strength = (1.0 - textMask * 0.82) * mix(0.90,0.68,uDark) * (1.0 - 0.38*shade*uTextAlpha);
  strength *= 1.0 - 0.18*portrait;
  float alignment = smoothstep(0.84, 0.992, H.z);
  float glimmer = pow(ndh, 18.0) * (0.25 + 0.55 * alignment);
  vec3 steel = vec3(0.062,0.092,0.072) + 0.20 * texture(uBlur4, refracted).rgb;
  steel += mix(vec3(0.56,0.64,0.58), vec3(0.40,0.52,0.61), uDark) * glimmer;
  steel *= 0.92 + 0.28 * wire.x * wire.y;
  transmitted *= 1.0 - strength * (0.36 * mesh + 0.065 * max(penumbra.x, penumbra.y));
  transmitted = mix(transmitted, 0.72 * transmitted + steel, 0.90 * mesh * strength);

  // Two reflection widths from the same normal, tightening on wet glass.
  float ndv = max(0.001, dot(N, V));
  float broad = highlight(ndh, ndv, ndl, mix(0.265, 0.174, wet));
  float sharp = highlight(ndh, ndv, ndl, mix(0.139, 0.076, wet));
  float specular = broad * (0.14 + alignment * 0.96) * (0.55 + 3.2 * fresnel)
                 + sharp * (0.04 + alignment * 0.34) * (0.85 + 4.2 * fresnel);
  specular *= mix(0.18, 0.105, uDark);
  specular = 0.87 * specular / (0.87 + specular);

  vec3 specTint = mix(vec3(0.92, 0.95, 0.87), vec3(0.76, 0.88, 0.99), uDark);
  // A wet streak narrows the reflection and picks up less scattered light.
  specular *= (1.0 - 0.32 * wet) * (1.0 - shade*uTextAlpha*0.60);
  specular *= 1.0 - 0.36*portrait;
  vec3 color = transmitted * (1.0 - fresnel) + specTint * specular;
  // The water catches the same moving window light as the hammered surface.
  float rim = smoothstep(0.008, 0.055, length(slope));
  float glint = pow(max(dot(lens, H), 0.0), 76.0) * (0.6 + 0.4 * rim);
  vec3 sky = mix(vec3(1.0, 1.0, 0.97), vec3(0.61, 0.81, 1.0), uDark);
  color *= 1.0 + 0.085 * drop + rain.a * 0.06;
  color = mix(color, sky, rain.a * (1.0 - drop) * mix(0.022, 0.038, uDark));
  color += sky * drop * (0.55 * glint + rim * (0.05 + 0.11 * clamp(-slope.y * 14.0, 0.0, 1.0)));

  // Recessed glass frame vignette falloff
  float edge = 1.0 - smoothstep(0.32, 0.90, length((uv - 0.5) * vec2(1.0, 0.85)));
  color *= 0.86 + 0.14 * edge;

  // Light collects on the lower lip. The upper lip sits in the recess.
  vec3 tint = mix(vec3(0.12, 0.46, 0.33), vec3(0.08, 0.42, 0.49), uDark);
  float lip = 1.0 - smoothstep(0.0, 5.5, edgePx);
  float glancing = clamp(0.48 + 0.46 * inward.y - 0.16 * inward.x, 0.0, 1.0);
  color = mix(color, tint, 0.32 * lip);
  float highlightLine = 1.0 - smoothstep(0.0, 1.45, abs(edgePx - 1.45));
  color += mix(tint, sky, 0.62) * glancing * (0.13 * bevel + 0.33 * highlightLine);

  fragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
