// Shared by the contour and instanced particles. Positions are in paper metres.
// Crossed waves avoid a single preferred direction. Oscillating phases keep
// the clusters local instead of sweeping evenly around the burn front.
float fireCluster(vec2 p, float t) {
    float a = dot(p, vec2(161.0, 73.0));
    float b = dot(p, vec2(-91.0, 194.0));
    float c = dot(p, vec2(264.0, -137.0));
    float field = 0.5 + 0.23 * sin(a + 1.3 * sin(t * 3.1 + b * 0.34))
        + 0.20 * sin(b + 1.5 * cos(t * 2.5 - a * 0.28))
        + 0.13 * sin(c - t * 4.4);
    return smoothstep(0.24, 0.78, field);
}
