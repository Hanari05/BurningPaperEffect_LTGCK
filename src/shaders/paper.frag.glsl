uniform sampler2D stateMap;
uniform sampler2D maskMap;
uniform vec2 gridSize;
uniform int debugMode;
uniform float coverageCutoffByte;
varying vec2 vUv;

void main() {
  // Cùng quy tắc floor/clamp với cellIdAtUV, kể cả UV = 1.
  vec2 cell = min(floor(clamp(vUv, 0.0, 1.0) * gridSize), gridSize - 1.0);
  vec2 lookupUv = (cell + 0.5) / gridSize;
  vec4 state = texture2D(stateMap, lookupUv); // heat, char, ash, fuel
  vec4 mask = texture2D(maskMap, lookupUv);  // coverage, front, glow, phaseIndex / 255
  if (mask.r * 255.0 < coverageCutoffByte + 0.5) discard;

  float grain = fract(sin(dot(vUv * vec2(411.0, 307.0), vec2(12.9898, 78.233))) * 43758.5453);
  vec3 color = vec3(0.77, 0.72, 0.60) + (grain - 0.5) * 0.025;
  color = mix(color, vec3(0.055, 0.027, 0.016), clamp(state.g * 2.2, 0.0, 1.0));
  color = mix(color, vec3(0.24, 0.23, 0.21), state.b);
  color += vec3(1.0, 0.12, 0.008) * mask.b * 0.9;
  float value = 0.0;
  if (debugMode == 1) value = state.r;
  if (debugMode == 2) value = state.a;
  if (debugMode == 3) value = state.g;
  if (debugMode == 4) value = mask.r;
  if (debugMode == 5) value = mask.g;
  if (debugMode == 6) value = mask.a * 255.0 / 6.0;
  if (debugMode > 0) color = mix(vec3(0.02, 0.12, 0.20), vec3(1.0, 0.30, 0.035), value);
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
