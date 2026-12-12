for triangle in lighting::project(center, &casters) {
    let [a, b, c] = triangle.map(|p| (p + Vec2::splat(LIGHT_RADIUS)) * scale);
    draw_triangle(a, b, c, WHITE);
}
