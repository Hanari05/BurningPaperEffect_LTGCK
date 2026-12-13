varying float vAlpha;
varying float vLife;
varying float vSeed;

float flameHash(vec2 p) {
    return fract(
        sin(dot(p, vec2(127.1, 311.7)))
        * 43758.5453
    );
}

float flameNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);

    vec2 u = f * f * (3.0 - 2.0 * f);

    return mix(
        mix(
            flameHash(i),
            flameHash(i + vec2(1.0, 0.0)),
            u.x
        ),
        mix(
            flameHash(i + vec2(0.0, 1.0)),
            flameHash(i + vec2(1.0, 1.0)),
            u.x
        ),
        u.y
    );
}

void main() {
    vec2 uv = vec2(
        gl_PointCoord.x * 2.0 - 1.0,
        1.0 - gl_PointCoord.y
    );

    float height = uv.y;
    float phase = vSeed * 6.2831853;

    // Curved flame center.
    float bend = sin(
        height * 5.0 +
        vLife * 7.0 +
        phase
    ) * 0.22 * height;

    // Additional procedural shape variation.
    float noiseValue = flameNoise(
        vec2(
            height * 7.0 + vSeed * 19.0,
            vLife * 4.0
        )
    );

    bend +=
        (noiseValue - 0.5) *
        0.22 *
        height;

    // Rounded base and tapered upper flame.
    float lowerBody =
        smoothstep(0.0, 0.22, height);

    float upperBody = pow(
        max(0.0, 1.0 - height),
        0.85
    );

    float width =
        0.85 * lowerBody * upperBody;

    width *= mix(
        0.8,
        1.15,
        vSeed
    );

    width = max(width, 0.015);

    float distanceToCenter =
        abs(uv.x - bend);

    // Soft flame silhouette.
    float outerMask = 1.0 - smoothstep(
        width * 0.15,
        width,
        distanceToCenter
    );

    float bottomFade =
        smoothstep(0.0, 0.10, height);

    float topFade =
        1.0 - smoothstep(0.65, 0.98, height);

    float flameMask =
        outerMask *
        bottomFade *
        topFade;

    // Brighter inner core.
    float core = 1.0 - smoothstep(
        0.0,
        width * 0.65,
        distanceToCenter
    );

    core *= 1.0 - smoothstep(
        0.25, 0.72, height
    );

    vec3 outerColor =
        vec3(0.75, 0.065, 0.003);

    vec3 innerColor =
        vec3(1.0, 0.42, 0.025);

    vec3 coreColor =
        vec3(1.0, 0.78, 0.18);

    vec3 color = mix(
        outerColor,
        innerColor,
        outerMask
    );

    color = mix(
        color,
        coreColor,
        core * 0.75
    );

    // Older particles become darker.
    color *= mix(
        1.0,
        0.50,
        vLife
    );

    // Smooth particle appearance and disappearance.
    float fadeIn =
        smoothstep(0.0, 0.12, vLife);

    float fadeOut =
        1.0 - smoothstep(0.55, 1.0, vLife);

    float alpha =
        flameMask *
        vAlpha *
        fadeIn *
        fadeOut *
        0.40;

    if (alpha < 0.001) {
        discard;
    }

    gl_FragColor = vec4(color, alpha);

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}