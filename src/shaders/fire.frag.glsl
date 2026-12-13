varying float vAlpha;
varying float vLife;

void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);

    // Tao hinh dang hat lua mem va thon.
    uv.x *= 1.5;

    float distanceToCenter = length(uv);

    float softness = 1.0 - smoothstep(
        0.05,
        0.5,
        distanceToCenter
    );

    vec3 hotColor = vec3(1.0, 0.95, 0.45);
    vec3 warmColor = vec3(1.0, 0.48, 0.06);
    vec3 coolColor = vec3(0.85, 0.12, 0.015);

    vec3 color = mix(
        hotColor,
        warmColor,
        smoothstep(0.0, 0.55, vLife)
    );

    color = mix(
        color,
        coolColor,
        smoothstep(0.45, 1.0, vLife)
    );

    float alpha = softness * vAlpha;

    if (alpha < 0.001) {
        discard;
    }

    gl_FragColor = vec4(color, alpha);

#include <tonemapping_fragment>
#include <colorspace_fragment>
}