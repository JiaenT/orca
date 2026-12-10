export const OPC_GLASS_QUAD = new Float32Array([
  -1, 1, 0, 1, -1, -1, 0, 0, 1, 1, 1, 1, -1, -1, 0, 0, 1, -1, 1, 0, 1, 1, 1, 1
])

export const OPC_GLASS_UNIFORM_NAMES = [
  'uSize',
  'uUnit',
  'uCenter',
  'uStretch',
  'uHalf',
  'uRadius',
  'uBevel',
  'uRefract',
  'uShift',
  'uMag',
  'uDisp',
  'uBlurC',
  'uBlurE',
  'uBlurShift',
  'uSurface',
  'uTopRefl',
  'uFrostCenter',
  'uFrostEdge',
  'uFrost',
  'uInner',
  'uLightDir',
  'uLightMix',
  'uDevicePx',
  'uRim',
  'uCaustic',
  'uLight',
  'uLensOn',
  'uShSoft',
  'uShOff',
  'uShOp',
  'uBack'
] as const

export const OPC_GLASS_VERTEX_SHADER = `#version 300 es
in vec2 aPos;
in vec2 aUv;
out vec2 vUv;
void main() {
  vUv = aUv;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`

/* WebGL2 rounded-box SDF bevel refraction + chromatic dispersion + Fresnel rim shader
 * adapted from bilalgursen/liquid-glass (MIT). */
export const OPC_GLASS_FRAGMENT_SHADER = `#version 300 es
precision highp float;
precision highp sampler2D;

uniform vec2 uSize;
uniform float uUnit;
uniform vec2 uCenter;
uniform vec2 uStretch;
uniform vec2 uHalf;
uniform float uRadius;
uniform float uBevel;
uniform float uRefract;
uniform vec2 uShift;
uniform float uMag;
uniform float uDisp;
uniform float uBlurC;
uniform float uBlurE;
uniform float uBlurShift;
uniform vec3 uSurface;
uniform float uTopRefl;
uniform vec3 uFrostCenter;
uniform vec3 uFrostEdge;
uniform float uFrost;
uniform float uInner;
uniform vec2 uLightDir;
uniform float uLightMix;
uniform float uDevicePx;
uniform float uRim;
uniform float uCaustic;
uniform vec4 uLight;
uniform float uLensOn;
uniform float uShSoft;
uniform float uShOff;
uniform float uShOp;

uniform sampler2D uBack;

in vec2 vUv;
out vec4 outColor;

float roundedBoxSdf(vec2 pt, vec2 halfSize, float radius) {
  vec2 q = abs(pt) - halfSize + vec2(radius);
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - radius;
}

float bevelHeight(float d, float bevel) {
  float t = clamp((-d) / max(bevel, 0.001), 0.0, 1.0);
  return sqrt(max(0.0, 1.0 - pow(1.0 - pow(t, 0.7142857), 2.0)));
}

void main() {
  vec2 px = vec2(vUv.x, 1.0 - vUv.y) * uSize;
  vec2 p = px / vec2(uUnit);
  vec2 local = (p - uCenter) / max(uStretch, vec2(0.001));
  float dist = roundedBoxSdf(local, uHalf, uRadius);

  float h = bevelHeight(dist, uBevel);
  float hx = bevelHeight(roundedBoxSdf(local + vec2(1.25, 0.0), uHalf, uRadius), uBevel);
  float hy = bevelHeight(roundedBoxSdf(local + vec2(0.0, 1.25), uHalf, uRadius), uBevel);
  vec3 normal = normalize(vec3((-(vec2(hx - h, hy - h) / 1.25) * 42.0), 1.0));
  float depth = clamp(1.0 - h, 0.0, 1.0);
  float edge = smoothstep(uBevel * 0.35, 0.0, -dist);

  float dx = roundedBoxSdf(local + vec2(1.25, 0.0), uHalf, uRadius) - dist;
  float dy = roundedBoxSdf(local + vec2(0.0, 1.25), uHalf, uRadius) - dist;
  vec2 dirLen = vec2(dx, dy);
  vec2 sdfDir = length(dirLen) > 1e-5 ? normalize(dirLen) : vec2(0.0, -1.0);

  vec2 refr = -(sdfDir * uRefract) * pow(edge, 1.6);
  vec2 origin = uCenter + uShift;
  vec2 magnified = local / (uMag * h + 1.0);

  float disp = uDisp * 0.35;
  vec2 uvG = clamp(vec2((origin + magnified + refr).x * uUnit / uSize.x, 1.0 - ((origin + magnified + refr).y * uUnit / uSize.y)), vec2(0.001), vec2(0.999));
  vec2 uvR = clamp(vec2((origin + magnified + refr * (1.0 + disp)).x * uUnit / uSize.x, 1.0 - ((origin + magnified + refr * (1.0 + disp)).y * uUnit / uSize.y)), vec2(0.001), vec2(0.999));
  vec2 uvB = clamp(vec2((origin + magnified + refr * (1.0 - disp)).x * uUnit / uSize.x, 1.0 - ((origin + magnified + refr * (1.0 - disp)).y * uUnit / uSize.y)), vec2(0.001), vec2(0.999));

  float lod = max(mix(uBlurC, uBlurE, pow(edge, 1.3)) + uBlurShift, 0.0);
  vec4 texR = textureLod(uBack, uvR, lod);
  vec4 texG = textureLod(uBack, uvG, lod);
  vec4 texB = textureLod(uBack, uvB, lod);
  vec3 glass = vec3(
    texR.r + (1.0 - texR.a) * uSurface.r,
    texG.g + (1.0 - texG.a) * uSurface.g,
    texB.b + (1.0 - texB.a) * uSurface.b
  );

  float nx = local.x / max(uHalf.x, 0.001);
  vec3 reflFactor = vec3(1.0) - vec3(1.0, 1.0, 0.72) * (smoothstep(0.75, -0.05, local.y / max(uHalf.y, 0.001)) * (nx * -0.12 + 1.0) * uTopRefl * 0.55 + 0.02);
  glass *= pow(clamp(reflFactor, 0.0, 1.0), vec3(0.454545));

  glass = mix(glass, mix(uFrostCenter, uFrostEdge, pow(depth, 1.6)), uFrost);

  float up = clamp(-sdfDir.y, 0.0, 1.0);
  float left = clamp(-sdfDir.x, 0.0, 1.0);
  float right = clamp(sdfDir.x, 0.0, 1.0);
  float down = clamp(sdfDir.y, 0.0, 1.0);
  float innerShade = smoothstep(uBevel * -0.22, uBevel * -0.025, dist) * (up + left * 0.6 + right * 0.3 + down * 0.15) * uInner * 1.9;
  glass *= vec3(pow(clamp(1.0 - innerShade, 0.0, 1.0), 0.454545));

  float lightCos = dot(sdfDir, uLightDir);
  float facing = clamp(lightCos, 0.0, 1.0);
  float away = clamp(-lightCos, 0.0, 1.0);
  float lean = uLightMix * 0.45;
  vec3 rimCol = mix(vec3(1.0), mix(vec3(0.84, 0.92, 1.06), vec3(1.12, 0.96, 0.84), smoothstep(0.1, -0.5, nx)), down * 0.5);
  rimCol = mix(rimCol, vec3(0.28, 0.72, 1.18), mix(left, away, lean) * 0.65);
  float rimW = max(uDevicePx * 1.2, 1.0);
  float rimBand = smoothstep(rimW * 1.6, 0.0, abs(dist + rimW * 1.6)) * mix(pow(right, 2.0) * 0.75 + pow(down, 2.0) * 0.25 + pow(left, 2.0) * 0.55, pow(facing, 2.0) * 0.9 + pow(away, 2.0) * 0.55, lean) * uRim;
  float fresnel = pow(clamp(1.0 - normal.z, 0.0, 1.0), 5.0) * mix(right, facing, lean) * 0.08;
  glass += rimCol * (rimBand + fresnel);

  glass += vec3(1.0, 0.94, 0.88) * (smoothstep(0.7, 0.98, depth) * down * uCaustic);
  glass = mix(glass, vec3(1.0), uLight.w * max(1.0 - length(p - uCenter - uLight.xy) / max(uLight.z, 0.001), 0.0));

  float aa = max(fwidth(dist), 0.0005);
  float mask = smoothstep(aa, -aa, dist) * uLensOn;

  float shadowDist = roundedBoxSdf(local - vec2(0.0, uShOff), uHalf, uRadius);
  float shadowAlpha = (1.0 - smoothstep(-4.0, uShSoft, shadowDist)) * uShOp * clamp(-dist + uShSoft, 0.0, 1.0) * (1.0 - mask) * uLensOn;

  vec3 finalRgb = clamp(glass, 0.0, 1.0);
  float finalAlpha = max(mask * 0.92, shadowAlpha * 0.35);
  outColor = vec4(finalRgb * finalAlpha, finalAlpha);
}
`
