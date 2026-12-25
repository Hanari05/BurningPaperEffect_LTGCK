uniform float uTime;

varying float vAlpha;
varying float vLife;
varying float vSeed;
varying vec2 vUv;
varying float vPatch;
varying float vTopCap;
varying float vTopView;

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
        // The horizontal cap is only visible from above.
    if (vTopCap > 0.5) {
        vec2 capUv = vUv * 2.0 - 1.0;

        float capNoise = flameNoise(
            capUv * 3.0 +
            vec2(vSeed * 13.0, uTime * 0.85)
        );

        float capRadius = length(capUv);

        float capMask = 1.0 - smoothstep(
            0.18,
            0.82 + capNoise * 0.12,
            capRadius
        );

        float capFadeIn =
            smoothstep(0.0, 0.09, vLife);

        float capFadeOut =
            1.0 - smoothstep(0.72, 1.0, vLife);

        float capAlpha =
            capMask *
            vAlpha *
            capFadeIn *
            capFadeOut *
            vTopView *
            mix(0.075, 0.125, capNoise) *
            mix(0.08, 1.55, vPatch);

        if (capAlpha < 0.001) discard;

        vec3 capColor = mix(
            vec3(1.00, 0.27, 0.025),
            vec3(1.00, 0.67, 0.14),
            1.0 - smoothstep(0.0, 0.65, capRadius)
        );

        gl_FragColor = vec4(capColor, capAlpha);

        #include <tonemapping_fragment>
        #include <colorspace_fragment>

        return;
    }
    vec2 uv = vec2(vUv.x * 2.0 - 1.0, vUv.y);
    float height = clamp(uv.y, 0.0, 1.0);

    float phase = vSeed * 6.2831853;
    float seedVariation = fract(vSeed * 29.73);

    // A travelling wave lifts and bends the tips, leaving the roots attached.
    float tipHeight = mix(0.55, 0.96, 0.62 * vPatch + 0.38 * seedVariation);
    tipHeight += 0.06 * sin(uTime * 5.4 + phase);
    tipHeight -= 0.13 * smoothstep(0.48, 1.0, vLife);
    tipHeight = clamp(tipHeight, 0.32, 0.98);
    if (height >= tipHeight + 0.025) discard;

    // Shared simulation time keeps neighboring flames visually coherent.
    float broadNoise = flameFbm(vec2(
        height * 3.8 - uTime * 2.7 + vSeed * 5.0,
        uTime * 0.48 + phase
    ));

    float edgeNoise = flameNoise(vec2(
        height * 7.0 - uTime * 4.1 + phase,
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

    float shapeHeight = clamp(height / tipHeight, 0.0, 1.0);
    float upperWeight = shapeHeight * shapeHeight;
    float bend = (0.34 * sin(shapeHeight * 6.4 - uTime * 5.7 + phase)
        + 0.28 * (broadNoise - 0.5)) * upperWeight;

    float baseWidth = mix(
        0.60,
        0.80,
        fract(vSeed * 17.31)
    );

    float taper = pow(
        max(0.0, 1.0 - shapeHeight),
        0.65
    );

    float bellyX = (shapeHeight - 0.28) / 0.24;
    float belly = exp(-bellyX * bellyX) * 0.16;

    float width = baseWidth * taper + belly;
    width *= mix(0.85, 1.14, edgeNoise);

    float localX = uv.x - bend;
    float sideDistance = abs(localX);
    float asymmetry = (leftNoise - rightNoise) * 0.19;

    float sideWidth = max(
        0.002,
        width * (
            localX < 0.0
                ? 1.0 + asymmetry
                : 1.0 - asymmetry
        )
    );

    float edgeSoftness = 0.055 + edgeNoise * 0.045;

    float flameMask = 1.0 - smoothstep(
        max(0.0, sideWidth - edgeSoftness),
        sideWidth + edgeSoftness,
        sideDistance
    );

    // A shorter secondary tongue peels away from some rising tips.
    float split = smoothstep(0.25, 0.72, shapeHeight);
    float branchX = localX + (seedVariation < 0.5 ? -1.0 : 1.0) * split * 0.46;
    float branch = 1.0 - smoothstep(0.0, 0.24 * (1.0 - split) + 0.055, abs(branchX));
    branch *= smoothstep(0.30, 0.55, shapeHeight) * (1.0 - smoothstep(0.58, 0.86, shapeHeight));
    flameMask = max(flameMask, branch * smoothstep(0.38, 0.73, broadNoise));

    float bottomFade = smoothstep(0.0, 0.028, height);

    float topFade = 1.0 - smoothstep(
        tipHeight - 0.10,
        tipHeight + 0.025,
        height
    );

    // Break up the upper flame without affecting its base.
    float breakup = flameNoise(vec2(
        localX * 5.2 + vSeed * 4.0,
        shapeHeight * 5.0 - uTime * 2.5 + phase
    ));

    float tipWeight = smoothstep(
        0.42, 0.92, shapeHeight
    );

    float tipDensity = mix(
        0.18,
        1.0,
        smoothstep(0.24, 0.62, breakup)
    );

    flameMask *=
        bottomFade *
        topFade *
        mix(1.0, tipDensity, tipWeight);

    if (flameMask <= 0.0) discard;

    // Layered warm colors with a short, soft hot core.
    float edgeLayer = smoothstep(
        sideWidth * 0.62,
        sideWidth + edgeSoftness,
        sideDistance
    );

    float innerLayer = 1.0 - smoothstep(
        sideWidth * 0.18,
        sideWidth * 0.78,
        sideDistance
    );

    innerLayer *= mix(
        1.0,
        0.25,
        smoothstep(0.25, 0.90, shapeHeight)
    );

    float coreCenter =
        (leftNoise - rightNoise) * sideWidth * 0.32;

    float coreDistance = abs(localX - coreCenter);

    float core = 1.0 - smoothstep(
        sideWidth * 0.08,
        sideWidth * 0.52,
        coreDistance
    );

    core *= smoothstep(0.015, 0.10, shapeHeight);
    core *= 1.0 - smoothstep(0.28, 0.60, shapeHeight);

    float baseGlow =
        (1.0 - smoothstep(0.0, 0.34, shapeHeight)) *
        (1.0 - smoothstep(
            sideWidth * 0.20,
            sideWidth,
            sideDistance
        ));

    vec3 edgeColor = vec3(0.86, 0.045, 0.003);
    vec3 bodyColor = vec3(1.00, 0.16, 0.006);
    vec3 innerColor = vec3(1.00, 0.60, 0.035);
    vec3 coreColor = vec3(1.00, 0.97, 0.65);

    vec3 color = mix(
        bodyColor, innerColor, innerLayer * 0.92
    );

    color = mix(color, edgeColor, edgeLayer * 0.72);
    color = mix(color, coreColor, core * 0.90);
    color = mix(color, coreColor, baseGlow * 0.20);

    float upperDarkening = smoothstep(
        0.48, 1.0, shapeHeight
    );

    color = mix(
        color,
        bodyColor * 0.76,
        upperDarkening * 0.70
    );

    float flicker = 0.94 + 0.06 * sin(
        uTime * 4.8 + phase + shapeHeight * 5.0
    );

    flicker *= mix(0.96, 1.04, broadNoise);
    color *= flicker;

    float fadeIn = smoothstep(0.0, 0.09, vLife);
    float fadeOut = 1.0 - smoothstep(0.72, 1.0, vLife);

    float layerOpacity = mix(0.09, 0.24, innerLayer);
    layerOpacity = mix(layerOpacity, 0.32, core);

    layerOpacity *= mix(
        1.0, 0.83, upperDarkening
    );

    float alpha =
        flameMask *
        vAlpha *
        fadeIn *
        fadeOut *
        layerOpacity *
        flicker;

    alpha *= mix(0.08, 1.13, smoothstep(0.0, 0.86, vPatch));
    alpha *= 1.0 - vTopView;
    if (alpha < 0.001) discard;

    gl_FragColor = vec4(color, alpha);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}
