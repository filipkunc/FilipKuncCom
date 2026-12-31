// Vertical motion of 32 px crates in a single column. As in IronJump, positive
// velocity is up, and y increases downwards. See collision.blood for the full game.
#[derive(Clone, Copy)]
pub struct Body {
    pub is_crate: bool,
    pub y: f32,
    pub vy: f32,
}

// Compile with --cfg rejected to see both errors.
#[cfg(rejected)]
// #region append
pub fn spawn(bodies: &mut Vec<Body>) {
    for b in bodies.iter_mut() {
        if b.is_crate {
            bodies.push(*b);
        }
    }
}
// #endregion

#[cfg(rejected)]
// #region alias
pub fn fall(bodies: &mut [Body], i: usize) {
    let count = bodies.len();
    let me = &mut bodies[i];
    me.vy -= 0.22;
    me.y -= me.vy;

    for j in 0..count {
        if i == j {
            continue;
        }
        let other = &bodies[j];
        let bottom = me.y + 32.0;
        if me.y < other.y && bottom > other.y {
            me.y = other.y - 32.0;
            me.vy = 0.0;
        }
    }
}
// #endregion

// #region split
pub fn fall_split(bodies: &mut [Body], i: usize) {
    let (before, rest) = bodies.split_at_mut(i);
    let (me, after) = rest.split_first_mut().unwrap();
    me.vy -= 0.22;
    me.y -= me.vy;

    for other in before.iter().chain(after.iter()) {
        let bottom = me.y + 32.0;
        if me.y < other.y && bottom > other.y {
            me.y = other.y - 32.0;
            me.vy = 0.0;
        }
    }
}
// #endregion

// #region copy
pub fn fall_copy(bodies: &mut [Body], i: usize) {
    let count = bodies.len();
    let mut me = bodies[i];
    me.vy -= 0.22;
    me.y -= me.vy;

    for j in 0..count {
        if i == j {
            continue;
        }
        let other = &bodies[j];
        let bottom = me.y + 32.0;
        if me.y < other.y && bottom > other.y {
            me.y = other.y - 32.0;
            me.vy = 0.0;
        }
    }
    bodies[i] = me;
}
// #endregion

#[test]
fn the_two_fixes_preserve_the_update_order() {
    let lower = Body {
        is_crate: true,
        y: 64.0,
        vy: -1.0,
    };
    let upper = Body { y: 32.0, ..lower };
    for fall in [fall_split, fall_copy] {
        let mut bodies = [lower, upper];
        fall(&mut bodies, 0);
        fall(&mut bodies, 1);
        assert_eq!([bodies[0].y, bodies[1].y], [65.22, 33.22]);
        assert_eq!(bodies[1].vy, -1.22);

        let mut reversed = [upper, lower];
        fall(&mut reversed, 0);
        fall(&mut reversed, 1);
        assert_eq!([reversed[0].y, reversed[1].y], [32.0, 65.22]);
        assert_eq!(reversed[0].vy, 0.0);
    }
}
