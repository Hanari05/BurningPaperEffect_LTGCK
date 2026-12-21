uniform float uTime;

varying float vAlpha;
varying float vLife;
varying float vSeed;
varying vec2 vUv;

float flameHash(vec2 p) {
    return fract(
        sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123
    );
}

float flameNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);

    float a = flameHash(i);
    float b = flameHash(i + vec2(1.0, 0.0));
    float c = flameHash(i + vec2(0.0, 1.0));
    float d = flameHash(i + vec2(1.0, 1.0));

    return mix(
        mix(a, b, u.x),
        mix(c, d, u.x),
        u.y
    );
}

float flameFbm(vec2 p) {
    float value = 0.0;
    float amplitude = 0.5;

    for (int i = 0; i < 3; i++) {
        value += flameNoise(p) * amplitude;
        p *= 2.0;
        amplitude *= 0.5;
    }

    return value;
}

void main() {
    vec2 uv = vec2(vUv.x * 2.0 - 1.0, vUv.y);
    float height = clamp(uv.y, 0.0, 1.0);

    float phase = vSeed * 6.2831853;
    float seedVariation = fract(vSeed * 29.73);

    // Shared simulation time keeps neighboring flames visually coherent.
    float broadNoise = flameFbm(vec2(
        height * 3.8 + vSeed * 5.0,
        uTime * 0.48 + phase
    ));

    float edgeNoise = flameNoise(vec2(
        height * 7.0 + phase,
        uTime * 0.68 + vSeed * 4.0
    ));

    float leftNoise = flameNoise(vec2(
        height * 5.5 + phase * 0.8,
        uTime * 0.55 + vSeed * 6.0
    ));

    float rightNoise = flameNoise(vec2(
        height * 6.0 + phase * 1.1,
        uTime * 0.58 + vSeed * 7.0
    ));

    // A small, smooth bend replaces the previous high-frequency wobble.
    float tipHeight = mix(0.91, 0.975, seedVariation);
    tipHeight += (broadNoise - 0.5) * 0.025;
    tipHeight = clamp(tipHeight, 0.89, 0.985);

    float shapeHeight = clamp(height / tipHeight, 0.0, 1.0);

    float bend =
        sin(shapeHeight * 3.2 + uTime * 0.78 + phase) * 0.075 * shapeHeight;

    bend +=
        sin(shapeHeight * 5.4 - uTime * 0.92 + phase * 1.35)
        * 0.022 * shapeHeight;

    bend += (broadNoise - 0.5) * 0.045 * shapeHeight;

    // Fuller body and rounded shoulder: the flame no longer collapses into a needle.
    float baseWidth = mix(0.70, 0.78, fract(vSeed * 17.31));
    float taper = pow(max(0.0, 1.0 - shapeHeight), 0.30);

    float belly = exp(-pow((shapeHeight - 0.31) / 0.27, 2.0)) * 0.145;
    float shoulder = exp(-pow((shapeHeight - 0.64) / 0.22, 2.0)) * 0.065;
    float roundedCrown = exp(-pow((shapeHeight - 0.84) / 0.15, 2.0)) * 0.045;

    float width = baseWidth * taper + belly + shoulder + roundedCrown;
    width *= mix(0.97, 1.045, edgeNoise);

    float localX = uv.x - bend;
    float sideDistance = abs(localX);
    float asymmetry = (leftNoise - rightNoise) * 0.035;
    float sideWidth = width * (localX < 0.0 ? 1.0 + asymmetry : 1.0 - asymmetry);

    // Wider antialiasing band softens the silhouette without making it blurry.
    float edgeSoftness = 0.064 + edgeNoise * 0.018;
    float flameMask = 1.0 - smoothstep(
        max(0.0, sideWidth - edgeSoftness),
        sideWidth + edgeSoftness,
        sideDistance
    );

    float bottomFade = smoothstep(0.0, 0.028, height);
    float topFade = 1.0 - smoothstep(
        tipHeight - 0.105,
        tipHeight + 0.028,
        height
    );

    flameMask *= bottomFade * topFade;

    // Layered warm colors: dark orange rim, orange body, yellow inner core.
    float edgeLayer = smoothstep(
        sideWidth * 0.62,
        sideWidth + edgeSoftness,
        sideDistance
    );

    float innerLayer = 1.0 - smoothstep(
        sideWidth * 0.14,
        sideWidth * 0.74,
        sideDistance
    );

    float core = 1.0 - smoothstep(
        0.0,
        sideWidth * 0.34,
        sideDistance
    );
    core *= 1.0 - smoothstep(0.34, 0.82, shapeHeight);

    float baseGlow =
        (1.0 - smoothstep(0.0, 0.34, shapeHeight)) *
        (1.0 - smoothstep(sideWidth * 0.20, sideWidth, sideDistance));

    vec3 edgeColor = vec3(0.58, 0.045, 0.005);
    vec3 bodyColor = vec3(1.00, 0.25, 0.018);
    vec3 innerColor = vec3(1.00, 0.49, 0.075);
    vec3 coreColor = vec3(1.00, 0.82, 0.34);

    vec3 color = mix(bodyColor, innerColor, innerLayer * 0.82);
    color = mix(color, edgeColor, edgeLayer * 0.72);
    color = mix(color, coreColor, core * 0.78);
    color = mix(color, coreColor, baseGlow * 0.20);

    float upperDarkening = smoothstep(0.48, 1.0, shapeHeight);
    color *= mix(1.04, 0.76, upperDarkening);

    // Gentle flicker is synchronized to simulation time and varied by seed.
    float flicker = 0.94 + 0.06 * sin(
        uTime * 4.8 + phase + shapeHeight * 5.0
    );
    flicker *= mix(0.96, 1.04, broadNoise);
    color *= flicker;

    float fadeIn = smoothstep(0.0, 0.09, vLife);
    float fadeOut = 1.0 - smoothstep(0.72, 1.0, vLife);

    float alpha =
        flameMask *
        vAlpha *
        fadeIn *
        fadeOut *
        0.073 *
        flicker;

    if (alpha < 0.001) discard;

    gl_FragColor = vec4(color, alpha);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}
