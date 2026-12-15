attribute vec3 aCenter;
attribute vec3 aDrift;

attribute float aSize;
attribute float aAlpha;
attribute float aLife;
attribute float aSeed;

varying float vAlpha;
varying float vLife;
varying float vSeed;
varying vec2 vUv;

void main() {
    vAlpha = aAlpha;
    vLife = aLife;
    vSeed = aSeed;
    vUv = uv;

    // Keep particle proportions consistent; avoid very tall, thin spikes.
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

    // The base stays attached to the paper; bending increases toward the tip.
    float bendWeight = height * height * (3.0 - 2.0 * height);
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
