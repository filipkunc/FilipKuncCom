// Included in a temporary copy of Rust/src/game.rs by compare.sh, so the
// test can read the original private game state without changing the engine.
#[test]
fn record_ironjump() {
    use crate::drawing::SpriteId;
    use crate::drawing::test_support::{Command, RecordingRenderer};
    use crate::levels::{CAMPAIGN_COUNT, bundled};
    use std::io::{BufWriter, Write};

    let file = std::fs::File::create(std::env::var("TRACE").unwrap()).unwrap();
    let mut trace = BufWriter::new(file);
    let mut renderer = RecordingRenderer::default();
    for (index, level) in bundled().iter().take(CAMPAIGN_COUNT).enumerate() {
        let mut game = Game::new();
        for run in 0..3 {
            for tick in 0..600 {
                let reset = tick == 0 || game.has_fallen() || game.is_complete();
                if reset {
                    game.load(&level.xml).unwrap();
                }
                let input = match run {
                    0 => GameInput::new(1.0, false),
                    1 => GameInput::new(1.0, tick >= 30),
                    _ => {
                        let axis = [0.0, 0.75, -0.5, 1.0, 0.0, -1.0][(tick / 50) % 6];
                        GameInput::new(axis, tick % 80 < 16)
                    }
                };
                game.update(input);
                let player = &game.player;
                let bg = game.world.background_offset;
                renderer.commands.clear();
                player.draw(&mut renderer);
                let Some(Command::Sprite(SpriteId::Ball, _, style)) = renderer.commands.first()
                else {
                    panic!("Expected the ball");
                };
                let boost = if player.speed_up_counter == 0 {
                    0
                } else {
                    Player::MAX_SPEED_UP_COUNT + 1 - player.speed_up_counter
                };
                let mut write = |v: f32| trace.write_all(&v.to_le_bytes()).unwrap();
                for v in [
                    index as f32,
                    run as f32,
                    tick as f32,
                    reset as u8 as f32,
                    input.move_axis,
                    input.jump as u8 as f32,
                    bg.x,
                    bg.y,
                    boost as f32,
                    player.movement.x,
                    player.movement.y,
                    style.rotation,
                    game.diamonds().0 as f32,
                    game.is_complete() as u8 as f32,
                    game.has_fallen() as u8 as f32,
                    game.world.game_objects.len() as f32,
                ] {
                    write(v);
                }
                for object in &game.world.game_objects {
                    write(object.rect().x);
                    write(object.rect().y);
                    if !object.is_visible() {
                        write(-1.0);
                        continue;
                    }
                    renderer.commands.clear();
                    object.draw(&mut renderer);
                    let frame = match renderer.commands.first() {
                        Some(Command::Sprite(
                            SpriteId::Elevator(i) | SpriteId::Trampoline(i),
                            ..,
                        )) => *i,
                        Some(Command::Sprite(..)) => 0,
                        _ => panic!("Expected a visible sprite"),
                    };
                    write(frame as f32);
                }
            }
        }
    }
    trace.flush().unwrap();
}
