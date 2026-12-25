uniform float uTime;
varying vec2 vUv;
varying float vIntensity;
varying float vCluster;

void main() {
    // The contour supplies a thin root. The particle layer supplies tall tips.
    float heat = clamp(vIntensity, 0.0, 1.0);
    float h = vUv.y;
    float reach = mix(0.055, 0.44, vCluster) * mix(0.45, 1.0, heat);
    float level = h / reach;
    float root = smoothstep(0.0, 0.026, h) * (1.0 - smoothstep(0.12, 1.0, level));
    float flicker = 0.91 + 0.09 * sin(6.5 * uTime + vCluster * 5.0 - level * 3.0);
    float alpha = root * heat * mix(0.018, 0.105, vCluster) * flicker;
    if (alpha < 0.003) discard;
    vec3 color = mix(vec3(1.0, 0.63, 0.09), vec3(0.94, 0.085, 0.003),
                     smoothstep(0.06, 0.86, level));
    gl_FragColor = vec4(color, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}
