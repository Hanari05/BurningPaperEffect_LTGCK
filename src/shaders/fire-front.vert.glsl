attribute float aIntensity;

varying vec2 vUv;
varying float vIntensity;
varying vec3 vWorldPosition;

void main() {
    vUv = uv;
    vIntensity = aIntensity;

    vec4 worldPosition =
        modelMatrix * vec4(position, 1.0);

    vWorldPosition = worldPosition.xyz;

    gl_Position =
        projectionMatrix *
        viewMatrix *
        worldPosition;
}
