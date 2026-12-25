uniform float uTime;

varying vec2 vUv;
varying float vIntensity;
varying vec3 vWorldPosition;

float fireHash(vec2 p) {
    return fract(
        sin(dot(p, vec2(127.1, 311.7)))
        * 43758.5453
    );
}

float fireNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);

    vec2 u = f * f * (3.0 - 2.0 * f);

    float a = fireHash(i);
    float b = fireHash(i + vec2(1.0, 0.0));
    float c = fireHash(i + vec2(0.0, 1.0));
    float d = fireHash(i + vec2(1.0, 1.0));

    return mix(
        mix(a, b, u.x),
        mix(c, d, u.x),
        u.y
    );
}

void main() {
    float height = vUv.y;

float intensity = clamp(
    vIntensity,
    0.0,
    1.0
);

vec2 worldPosition = vWorldPosition.xz;

// Continuous world-space coordinate.
// Prevents flame patterns from restarting at every cell edge.
float along = dot(
    worldPosition,
    vec2(0.70710678, 0.70710678)
);

    // Multi-scale animated noise.
    float broadNoise = fireNoise(
        worldPosition * 36.0 +
        vec2(uTime * 0.18, -uTime * 0.14)
    );

    float detailNoise = fireNoise(
        worldPosition * 72.0 +
        vec2(-uTime * 0.32, uTime * 0.26)
    );

    // Large irregular flame tongues.
float wave1 = 0.5 + 0.5 * sin(
    along * 104.0 +
    (broadNoise - 0.5) * 1.35 -
    uTime * 0.85
);

// Smaller secondary flame tongues.
float wave2 = 0.5 + 0.5 * sin(
    along * 166.0 +
    detailNoise * 1.15 -
    uTime * 1.15
);

// Broad slow variation.
float wave3 = 0.5 + 0.5 * sin(
    along * 60.0 +
    broadNoise * 2.0 -
    uTime * 0.55
);

    float lobe = clamp(
        wave1 * 0.50 +
        wave2 * 0.25 +
        wave3 * 0.25,
        0.0,
        1.0
    );

    // Wide continuous flame base.
    float baseBand = 1.0 - smoothstep(
        0.02,
        0.38,
        height
    );

    // Softer, less separated flame tongues.
    float tongueMask = smoothstep(
        0.36,
        0.74,
        lobe
    );

    // Shorter flame tips.
    float tipHeight = mix(
        0.34,
        0.70,
        smoothstep(0.25, 0.85, lobe)
    );

    tipHeight *= mix(
        0.78,
        1.0,
        intensity
    );

    tipHeight +=
        (detailNoise - 0.5) * 0.045;

    tipHeight = clamp(
        tipHeight,
        0.30,
        0.74
    );

    // Soft vertical fade toward flame tips.
    float tongueVertical = 1.0 - smoothstep(
        tipHeight - 0.17,
        tipHeight + 0.04,
        height
    );

    float tongues =
        tongueMask * tongueVertical;

    // Preserve continuous base and blend tongues into it.
    float flameMask = clamp(
        baseBand * 0.92 +
        tongues * 0.30,
        0.0,
        1.0
    );

    // Softer flame edges.
    float edgeFade = smoothstep(
        0.0,
        0.055,
        height
    );

    flameMask *= edgeFade;

    // Warm yellow-orange base.
    vec3 baseColor = vec3(
        1.00, 0.62, 0.14
    );

    // Hot yellow core.
    vec3 hotColor = vec3(
        1.00, 0.76, 0.30
    );

    // Orange flame body.
    vec3 orangeColor = vec3(
        1.00, 0.27, 0.025
    );

    // Dark reddish-orange tips.
    vec3 tipColor = vec3(
        0.78, 0.10, 0.008
    );

    vec3 color = mix(
        baseColor,
        orangeColor,
        smoothstep(0.12, 0.62, height)
    );

    color = mix(
        color,
        tipColor,
        smoothstep(0.60, 0.90, height) * 0.45
    );

    // Warm glow near the base.
    float baseGlow = 1.0 -
        smoothstep(0.0, 0.28, height);

    color = mix(
        color,
        hotColor,
        baseGlow * 0.25
    );

    // Gentle organic flickering.
    float flicker = 0.91 +
        0.09 * sin(
            uTime * 4.5 +
            worldPosition.x * 17.0 +
            worldPosition.y * 13.0
        );

    flicker *= mix(
        0.92,
        1.06,
        broadNoise
    );

    color *= flicker;

    // Lower alpha prevents excessive overlapping brightness.
    float alpha =
        flameMask *
        intensity *
        mix(0.048, 0.103, lobe) *
        flicker;

    if (alpha < 0.005) {
        discard;
    }

    gl_FragColor = vec4(
        color,
        alpha
    );

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}
