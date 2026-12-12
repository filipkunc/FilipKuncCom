for (a, b) in edges() {
    let a = *a - center;
    let b = *b - center;
    let edge = b - a;
    let distance = edge.perp_dot(-a) * winding / edge.length().max(0.001);
    if distance <= 0.001 || distance > LIGHT_RADIUS * 2_f32.sqrt() {
        continue;
    }
    // A common scale preserves a straight far edge. Put its supporting
    // line beyond the mask, even for a wide caster very close to a lamp.
    let scale = 1. + LIGHT_RADIUS * 2. / distance;
    let polygon = clip_rect(&[a, b, b * scale, a * scale], -bounds, bounds);
    for i in 1..polygon.len().saturating_sub(1) {
        triangles.push([polygon[0], polygon[i], polygon[i + 1]]);
    }
}
