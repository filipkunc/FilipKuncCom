#include <cassert>
#include <cstddef>
#include <vector>

struct Body {
    bool is_crate;
    float y, vy;
};

// Compile only. On an append even the cached past-the-end iterator is invalid.
// #region append
void spawn(std::vector<Body>& bodies) {
    for (auto& b : bodies) {
        if (b.is_crate) bodies.push_back(b);
    }
}
// #endregion

// Same single column as borrow.rs. The vector never changes size here.
// #region alias
void fall(std::vector<Body>& bodies, std::size_t i) {
    const auto count = bodies.size();
    auto& me = bodies[i];
    me.vy -= 0.22f;
    me.y -= me.vy;

    for (std::size_t j = 0; j < count; ++j) {
        if (i == j) {
            continue;
        }
        const auto& other = bodies[j];
        const auto bottom = me.y + 32.0f;
        if (me.y < other.y && bottom > other.y) {
            me.y = other.y - 32.0f;
            me.vy = 0.0f;
        }
    }
}
// #endregion

int main() {
    const Body lower{true, 64.0f, -1.0f};
    const Body upper{true, 32.0f, -1.0f};
    std::vector<Body> bodies{lower, upper};
    fall(bodies, 0);
    fall(bodies, 1);
    assert(bodies[0].y == 65.22f && bodies[1].y == 33.22f);
    assert(bodies[1].vy == -1.22f);

    bodies = {upper, lower};
    fall(bodies, 0);
    fall(bodies, 1);
    assert(bodies[0].y == 32.0f && bodies[1].y == 65.22f);
    assert(bodies[0].vy == 0.0f);
}
