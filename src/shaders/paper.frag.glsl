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

// Smooth material state without changing the hole mask.
vec4 sampleSmoothState(vec2 uv, vec4 fallbackState) {
  vec2 p = clamp(uv, 0.0, 1.0) * gridSize - 0.5;

  vec2 base = floor(p);
  vec2 f = fract(p);

  f = f * f * (3.0 - 2.0 * f);

  vec4 result = vec4(0.0);
  float totalWeight = 0.0;

  for (int y = 0; y < 2; y++) {
    for (int x = 0; x < 2; x++) {

      vec2 offset = vec2(float(x), float(y));

      vec2 sampleCell = clamp(
        base + offset,
        vec2(0.0),
        gridSize - 1.0
      );

      vec2 sampleUv =
        (sampleCell + 0.5) / gridSize;

      vec4 neighborMask =
        texture2D(maskMap, sampleUv);

      // Ignore cells that have lost their material.
      if (
        neighborMask.r * 255.0
        >= coverageCutoffByte + 0.5
      ) {
        float wx = x == 0 ? 1.0 - f.x : f.x;
        float wy = y == 0 ? 1.0 - f.y : f.y;

        float weight = wx * wy;

        result += texture2D(
          stateMap,
          sampleUv
        ) * weight;

        totalWeight += weight;
      }
    }
  }

  if (totalWeight > 0.0001) {
    return result / totalWeight;
  }

  return fallbackState;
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

  // Smooth visual material transitions only.
vec4 visualState = sampleSmoothState(vUv, state);

float heat = visualState.r;
float charAmount = visualState.g;
float ashAmount = visualState.b;
float fuel = visualState.a;

  float front = mask.g;
  float glow = mask.b;

  // 1. Scorched paper with organic edge variation.

// Large-scale irregular scorch pattern.
float scorchNoise = paperNoise(
    vUv * gridSize * 0.20 +
    vec2(17.3, 9.1)
);

// Fine scorch variation.
float scorchDetail = paperNoise(
    vUv * gridSize * 0.55 +
    vec2(4.7, 23.1)
);

// Slightly distort the visual scorch transition.
float scorchOffset =
    (scorchNoise - 0.5) * 0.10 +
    (scorchDetail - 0.5) * 0.025;

float scorch = smoothstep(
    0.05 + scorchOffset,
    0.40 + scorchOffset,
    heat
);

// Natural burnt-paper color.
vec3 scorchColor = mix(
    vec3(0.58, 0.32, 0.12),
    vec3(0.28, 0.12, 0.035),
    scorch
);

color = mix(
    color,
    scorchColor,
    scorch * (0.65 + 0.35 * (1.0 - fuel))
);

  // 2. Charred material with natural charcoal variation.

  float charFactor = smoothstep(
      0.015,
      0.25,
      charAmount
  );

  // Combine paper grain layers.
  float charGrain =
      largeGrain * 0.35 +
      fineGrain * 0.40 +
      fiber * 0.25;

  // Subtle charcoal color variation.
  float charVariation = mix(
      0.72,
      1.18,
      charGrain
  );

  // Deep black charcoal.
  vec3 darkCharColor = vec3(
      0.012,
      0.009,
      0.007
  );

  // Warm brown charcoal.
  vec3 warmCharColor = vec3(
      0.075,
      0.038,
      0.018
  );

  vec3 charColor = mix(
      darkCharColor,
      warmCharColor,
      smoothstep(0.35, 0.75, charGrain)
  );

  charColor *= charVariation;

  color = mix(
      color,
      charColor,
      charFactor
  );

  // 3. Ash material with layered gray variation.

  float ashFactor = smoothstep(
      0.0,
      0.25,
      ashAmount
  ) * (1.0 - fuel);

  // Multi-scale ash texture.
  // Softer ash texture with broader variations.
float ashGrain =
    largeGrain * 0.55 +
    fineGrain * 0.30 +
    fiber * 0.15;

float ashVariation = mix(
    0.90,
    1.08,
    ashGrain
);

  // Cool gray ash.
  vec3 lightAshColor = vec3(
      0.36,
      0.35,
      0.33
  );

  // Dark gray ash.
  vec3 darkAshColor = vec3(
      0.14,
      0.135,
      0.125
  );

  vec3 ashColor = mix(
      darkAshColor,
      lightAshColor,
      smoothstep(0.25, 0.78, ashGrain)
  );

  ashColor *= ashVariation;

  color = mix(
      color,
      ashColor,
      ashFactor
  );


// 4. Organic charred fringe around actual burn holes.

// Local coordinates inside the current grid cell.
vec2 localCellUv = fract(
    clamp(vUv, 0.0, 1.0) * gridSize
);

// Distance from the current pixel to a missing-material neighbor.
float holeEdgeDistance = 2.0;

vec2 neighborCell;
vec2 neighborUv;
float neighborCoverage;

// Left neighbor.
if (cell.x > 0.0) {
    neighborCell = cell - vec2(1.0, 0.0);
    neighborUv = (neighborCell + 0.5) / gridSize;

    neighborCoverage = texture2D(
        maskMap,
        neighborUv
    ).r;

    if (
        neighborCoverage * 255.0
        < coverageCutoffByte + 0.5
    ) {
        holeEdgeDistance = min(
            holeEdgeDistance,
            localCellUv.x
        );
    }
}

// Right neighbor.
if (cell.x < gridSize.x - 1.0) {
    neighborCell = cell + vec2(1.0, 0.0);
    neighborUv = (neighborCell + 0.5) / gridSize;

    neighborCoverage = texture2D(
        maskMap,
        neighborUv
    ).r;

    if (
        neighborCoverage * 255.0
        < coverageCutoffByte + 0.5
    ) {
        holeEdgeDistance = min(
            holeEdgeDistance,
            1.0 - localCellUv.x
        );
    }
}

// Back neighbor.
if (cell.y > 0.0) {
    neighborCell = cell - vec2(0.0, 1.0);
    neighborUv = (neighborCell + 0.5) / gridSize;

    neighborCoverage = texture2D(
        maskMap,
        neighborUv
    ).r;

    if (
        neighborCoverage * 255.0
        < coverageCutoffByte + 0.5
    ) {
        holeEdgeDistance = min(
            holeEdgeDistance,
            localCellUv.y
        );
    }
}

// Front neighbor.
if (cell.y < gridSize.y - 1.0) {
    neighborCell = cell + vec2(0.0, 1.0);
    neighborUv = (neighborCell + 0.5) / gridSize;

    neighborCoverage = texture2D(
        maskMap,
        neighborUv
    ).r;

    if (
        neighborCoverage * 255.0
        < coverageCutoffByte + 0.5
    ) {
        holeEdgeDistance = min(
            holeEdgeDistance,
            1.0 - localCellUv.y
        );
    }
}

// --------------------------------------------------
// DIAGONAL NEIGHBORS
// --------------------------------------------------

// Back-left corner.
if (cell.x > 0.0 && cell.y > 0.0) {
    neighborCell = cell + vec2(-1.0, -1.0);
    neighborUv = (neighborCell + 0.5) / gridSize;

    neighborCoverage = texture2D(
        maskMap,
        neighborUv
    ).r;

    if (
        neighborCoverage * 255.0
        < coverageCutoffByte + 0.5
    ) {
        holeEdgeDistance = min(
            holeEdgeDistance,
            length(localCellUv)
        );
    }
}

// Back-right corner.
if (
    cell.x < gridSize.x - 1.0 &&
    cell.y > 0.0
) {
    neighborCell = cell + vec2(1.0, -1.0);
    neighborUv = (neighborCell + 0.5) / gridSize;

    neighborCoverage = texture2D(
        maskMap,
        neighborUv
    ).r;

    if (
        neighborCoverage * 255.0
        < coverageCutoffByte + 0.5
    ) {
        holeEdgeDistance = min(
            holeEdgeDistance,
            length(
                vec2(
                    1.0 - localCellUv.x,
                    localCellUv.y
                )
            )
        );
    }
}

// Front-left corner.
if (
    cell.x > 0.0 &&
    cell.y < gridSize.y - 1.0
) {
    neighborCell = cell + vec2(-1.0, 1.0);
    neighborUv = (neighborCell + 0.5) / gridSize;

    neighborCoverage = texture2D(
        maskMap,
        neighborUv
    ).r;

    if (
        neighborCoverage * 255.0
        < coverageCutoffByte + 0.5
    ) {
        holeEdgeDistance = min(
            holeEdgeDistance,
            length(
                vec2(
                    localCellUv.x,
                    1.0 - localCellUv.y
                )
            )
        );
    }
}

// Front-right corner.
if (
    cell.x < gridSize.x - 1.0 &&
    cell.y < gridSize.y - 1.0
) {
    neighborCell = cell + vec2(1.0, 1.0);
    neighborUv = (neighborCell + 0.5) / gridSize;

    neighborCoverage = texture2D(
        maskMap,
        neighborUv
    ).r;

    if (
        neighborCoverage * 255.0
        < coverageCutoffByte + 0.5
    ) {
        holeEdgeDistance = min(
            holeEdgeDistance,
            length(
                vec2(
                    1.0 - localCellUv.x,
                    1.0 - localCellUv.y
                )
            )
        );
    }
}


// Irregular variation along the charred edge.
float holeEdgeNoise = paperNoise(
    vUv * gridSize * 1.5 +
    vec2(19.7, 8.3)
);

float edgeVariation =
    (holeEdgeNoise - 0.5) * 0.10;

// Soft charred fringe.
float holeEdgeFactor = 1.0 - smoothstep(
    0.08 + edgeVariation,
    0.48 + edgeVariation,
    holeEdgeDistance
);

// Dark brown to charcoal transition.
vec3 charEdgeColor = mix(
    vec3(0.25, 0.105, 0.035),
    vec3(0.035, 0.022, 0.014),
    holeEdgeNoise
);

// Apply only to surviving material near actual holes.
color = mix(
    color,
    charEdgeColor,
    holeEdgeFactor * 0.72
);


  // 4. Hot edge and glowing material.

// Concentrate brightness around the active burn front.
float frontFactor = smoothstep(
  0.15, 0.75, front
);

float edgeGlow = glow * frontFactor;

// Residual glow from hot char and cooling material.
float residualGlow = glow * 0.12;

vec3 emberColor = vec3(
  0.55, 0.025, 0.002
);

vec3 hotEdgeColor = mix(
  vec3(0.85, 0.045, 0.003),
  vec3(1.0, 0.32, 0.015),
  frontFactor
);

color += emberColor * residualGlow;
color += hotEdgeColor * edgeGlow * 0.85;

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
