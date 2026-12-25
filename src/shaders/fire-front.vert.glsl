attribute float aIntensity;
attribute vec2 aWindDrift;

varying vec2 vUv;
varying float vIntensity;
varying vec3 vWorldPosition;

void main() {
    vUv = uv;
    vIntensity = aIntensity;

    vec3 bentPosition = position + vec3(
        aWindDrift.x, 0.0, aWindDrift.y
    ) * uv.y;

    vec4 worldPosition =
        modelMatrix * vec4(bentPosition, 1.0);

    vWorldPosition = worldPosition.xyz;

    gl_Position =
        projectionMatrix *
        viewMatrix *
        worldPosition;
}