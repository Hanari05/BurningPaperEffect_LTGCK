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

    // Cull fully transparent cap/side geometry before rasterization.
    if ((aTopCap > 0.5 && vTopView == 0.0) || (aTopCap < 0.5 && vTopView == 1.0)) {
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        return;
    }

    // Spatially coherent flame groups.
    vec2 anchorXZ = aCenter.xz;

    vPatch = fireCluster(anchorXZ, uTime);
    float widthVariation = fract(aSeed * 17.31);
    float heightVariation = fract(aSeed * 13.17);
    float pulse = sin(dot(anchorXZ, vec2(154.0, -87.0)) + uTime * 6.8);
    float flare = smoothstep(0.65, 1.0, pulse) * vPatch;
    // Keep small flames near the surface between larger, breathing plumes.
    float flameWidth = aSize * mix(0.96, 1.42, widthVariation) * mix(0.69, 1.0, vPatch);
    float flameHeight = aSize * mix(1.34, 2.02, heightVariation)
        * (0.45 + 0.98 * vPatch * vPatch + 0.26 * flare);
    float height = clamp(position.y, 0.0, 1.0);

    vec3 localPosition = vec3(
        position.x * flameWidth,
        position.y * flameHeight,
        position.z * flameWidth
    );

    float bendWeight =
        height * height * (3.0 - 2.0 * height);

    // A common lateral sway breaks up parallel columns but keeps the foot fixed.
    float wave = uTime * 5.2 - height * 5.4;
    vec2 flow = vec2(sin(dot(anchorXZ, vec2(90., 38.)) + wave),
                     cos(dot(anchorXZ, vec2(-46., 92.)) - wave * 0.84));
    vec3 bendOffset = aDrift * bendWeight;
    bendOffset.xz += flow * flameHeight * bendWeight * 0.145;

    vec3 worldLocalPosition =
        aCenter +
        localPosition +
        bendOffset;

    gl_Position =
        projectionMatrix *
        modelViewMatrix *
        vec4(worldLocalPosition, 1.0);
}
