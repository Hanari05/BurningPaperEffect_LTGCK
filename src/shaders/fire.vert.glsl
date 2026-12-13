attribute float aSize;
attribute float aAlpha;
attribute float aLife;
attribute float aSeed;

uniform float uViewportHeight;

varying float vAlpha;
varying float vLife;
varying float vSeed;

void main() {
    vAlpha = aAlpha;
    vLife = aLife;
    vSeed = aSeed;

    vec4 mvPosition =
        modelViewMatrix * vec4(position, 1.0);

    gl_Position = projectionMatrix * mvPosition;

    float perspectiveScale = 1.0;

    if (projectionMatrix[3][3] == 0.0) {
        perspectiveScale =
            1.0 / max(-mvPosition.z, 0.001);
    }

    gl_PointSize = max(
        1.0,
        aSize
        * uViewportHeight
        * projectionMatrix[1][1]
        * 0.5
        * perspectiveScale
    );
}