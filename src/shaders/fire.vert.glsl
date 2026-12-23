uniform float uTime;

attribute vec3 aCenter;
attribute vec3 aDrift;
attribute float aTopCap;

attribute float aSize;
attribute float aAlpha;
attribute float aLife;
attribute float aSeed;

varying float vAlpha;
varying float vLife;
varying float vSeed;
varying vec2 vUv;
varying float vPatch;
varying float vTopCap;
varying float vTopView;

void main() {
    vAlpha = aAlpha;
    vLife = aLife;
    vSeed = aSeed;
    vUv = uv;
        vTopCap = aTopCap;

    vec3 anchorWorld =
        (modelMatrix * vec4(aCenter, 1.0)).xyz;

    vec3 viewDir = normalize(
        cameraPosition - anchorWorld
    );

    vTopView = smoothstep(0.72, 0.96, viewDir.y);

    // Spatially coherent flame groups.
    vec2 anchorXZ = aCenter.xz;

    vPatch = 0.5
        + 0.25 * sin(
            dot(anchorXZ, vec2(95.0, 61.0))
            + uTime * 2.2
        )
        + 0.25 * sin(
            dot(anchorXZ, vec2(-74.0, 110.0))
            - uTime * 1.7
        );

    float widthVariation = fract(aSeed * 17.31);
    float heightVariation = fract(aSeed * 13.17);

    float flameWidth = aSize * mix(
        1.32,
        1.54,
        widthVariation
    );

    float flameHeight = aSize * mix(
        1.28,
        1.52,
        heightVariation
    );

    float height = clamp(position.y, 0.0, 1.0);

    vec3 localPosition = vec3(
        position.x * flameWidth,
        position.y * flameHeight,
        position.z * flameWidth
    );

    float bendWeight =
        height * height * (3.0 - 2.0 * height);

    vec3 bendOffset = aDrift * bendWeight;

    vec3 worldLocalPosition =
        aCenter +
        localPosition +
        bendOffset;

    gl_Position =
        projectionMatrix *
        modelViewMatrix *
        vec4(worldLocalPosition, 1.0);
}