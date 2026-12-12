let scale = 1. + LIGHT_RADIUS * 2. / distance;
let polygon = clip_rect(&[a, b, b * scale, a * scale], -bounds, bounds);
for i in 1..polygon.len().saturating_sub(1) {
    triangles.push([polygon[0], polygon[i], polygon[i + 1]]);
}
