
uniform sampler2D stateMap;
uniform sampler2D maskMap;
uniform vec2 gridSize;
uniform int debugMode;
uniform float coverageCutoffByte;

varying vec2 vUv;

// Generate pseudo-random values from 2D coordinates.
float paperHash(vec2 p) {
  return fract(
    sin(dot(p, vec2(127.1, 311.7)))
    * 43758.5453
  );
}

// Generate smooth 2D value noise.
float paperNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);

  vec2 u = f * f * (3.0 - 2.0 * f);

  float a = paperHash(i);
  float b = paperHash(i + vec2(1.0, 0.0));
  float c = paperHash(i + vec2(0.0, 1.0));
  float d = paperHash(i + vec2(1.0, 1.0));

  return mix(
    mix(a, b, u.x),
    mix(c, d, u.x),
    u.y
  );
}

void main() {
  // Preserve the shared CPU/GPU cell lookup rule.
  vec2 cell = min(
    floor(clamp(vUv, 0.0, 1.0) * gridSize),
    gridSize - 1.0
  );

  vec2 lookupUv = (cell + 0.5) / gridSize;

  vec4 state = texture2D(stateMap, lookupUv);
  // R: heat, G: char, B: ash, A: fuel

  vec4 mask = texture2D(maskMap, lookupUv);
  // R: coverage, G: front, B: glow, A: phase

  // Preserve the shared material presence rule.
  if (mask.r * 255.0 < coverageCutoffByte + 0.5) {
    discard;
  }

  // Large-scale paper color variation.
  float largeGrain = paperNoise(vUv * 28.0);

  // Fine surface grain.
  float fineGrain = paperNoise(
    vUv * vec2(320.0, 240.0)
  );

  // Directional paper fibers.
  float fiber = paperNoise(
    vUv * vec2(180.0, 700.0)
  );

  // Base paper color.
  vec3 color = vec3(0.90, 0.86, 0.76);

  // Combine procedural paper texture layers.
  color += (largeGrain - 0.5) * 0.080;
  color += (fineGrain - 0.5) * 0.065;
  color += (fiber - 0.5) * 0.045;

  // Existing char appearance.
  color = mix(
    color,
    vec3(0.055, 0.027, 0.016),
    clamp(state.g * 2.2, 0.0, 1.0)
  );

  // Existing ash appearance.
  color = mix(
    color,
    vec3(0.24, 0.23, 0.21),
    state.b
  );

  // Existing ember glow.
  color += vec3(1.0, 0.12, 0.008)
    * mask.b * 0.9;

  // Preserve all existing debug modes.
  float value = 0.0;

  if (debugMode == 1) value = state.r;
  if (debugMode == 2) value = state.a;
  if (debugMode == 3) value = state.g;
  if (debugMode == 4) value = mask.r;
  if (debugMode == 5) value = mask.g;
  if (debugMode == 6) {
    value = mask.a * 255.0 / 6.0;
  }

  if (debugMode > 0) {
    color = mix(
      vec3(0.02, 0.12, 0.20),
      vec3(1.0, 0.30, 0.035),
      value
    );
  }

  gl_FragColor = vec4(color, 1.0);

  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
