attribute float aIntensity;
attribute vec2 aWindDrift;

varying vec2 vUv;
varying float vIntensity;
uniform float uTime;
varying float vCluster;

void main() {
    vUv = uv;
    vIntensity = aIntensity;

    vec3 bentPosition = position + vec3(
        aWindDrift.x, 0.0, aWindDrift.y
    ) * uv.y;

    vec4 worldPosition =
        modelMatrix * vec4(bentPosition, 1.0);

    vCluster = fireCluster(position.xz, uTime);

    gl_Position =
        projectionMatrix *
        viewMatrix *
        worldPosition;
}
