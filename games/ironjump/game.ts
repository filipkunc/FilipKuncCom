import { Frame, Input, IronJump } from './engine.js';
import { createRenderer } from './renderer.js';

interface GameAssets {
  levels: { name: string; data: number[] }[];
  wasm: string;
  atlas: string;
  ball: string;
}

const keys: Record<string, string> = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'jump', KeyW: 'jump', Space: 'jump',
};
const tick = 1000 / 60;

async function createGame(wasm: string) {
  const response = await fetch(wasm);
  if (!response.ok) throw new Error('IronJump download failed');
  const { instance } = await WebAssembly.instantiate(await response.arrayBuffer());
  return new IronJump(instance);
}

export async function mount(root: HTMLElement, { levels, wasm, atlas, ball }: GameAssets) {
  const canvas = root.querySelector('canvas')!;
  const select = root.querySelector('select')!;
  const play = root.querySelector<HTMLButtonElement>('.play')!;
  const expand = root.querySelector<HTMLButtonElement>('.expand')!;
  const score = root.querySelector<HTMLElement>('.score')!;
  const count = root.querySelector('.count')!;
  const message = root.querySelector<HTMLElement>('.message')!;
  const pad = root.querySelectorAll<HTMLButtonElement>('[data-action]');
  const boxes = root.querySelector<HTMLInputElement>('.boxes')!;
  const slow = root.querySelector<HTMLInputElement>('.slow')!;
  const counter = root.querySelector('output')!;
  const [game, draw] = await Promise.all([createGame(wasm), createRenderer(canvas, atlas, ball)]);

  let level: typeof levels[number];
  let frame: Float32Array;
  let previous: Float32Array;
  let total = 0, ticks = 0;
  let finished = 0, fallen = 0;
  let running = false, won = false;
  let request = 0, last = 0, lag = 0;

  // Distinct pointer ids allow one finger to steer while another jumps.
  const held = new Map<string, string>();
  const taps = new Set<string>();
  function highlight() {
    const active = new Set(held.values());
    for (const button of pad) button.classList.toggle('held', active.has(button.dataset.action!));
  }
  function press(id: string, action: string) {
    if (!running) start();
    held.set(id, action);
    taps.add(action); // retain presses shorter than one simulation tick
    highlight();
  }
  function release(id: string) {
    if (held.delete(id)) highlight();
  }
  function status(text = '') {
    message.textContent = text;
    message.hidden = !text;
  }
  function render(alpha = 1) {
    draw(level.data, frame, previous, alpha, boxes.checked);
    if (counter.value !== String(ticks)) counter.value = String(ticks);
  }
  function load(index: number) {
    select.selectedIndex = index;
    level = levels[index];
    frame = game.load(level.data);
    previous = frame.slice();
    ticks = finished = fallen = total = 0;
    won = false;
    for (let i = Input.origin; i < level.data.length; i += Input.stride) {
      if (level.data[i] === 3) total++;
    }
    score.hidden = !total;
    count.textContent = '0 / ' + total;
    status();
    render();
  }
  function pause() {
    if (!running) return;
    running = false;
    cancelAnimationFrame(request);
    held.clear();
    taps.clear();
    highlight();
    play.textContent = won ? 'Replay' : 'Play';
    status(won ? 'Campaign complete!' : 'Paused');
    render();
  }
  function start() {
    if (running) return;
    if (won) load(0);
    canvas.focus({ preventScroll: true });
    status();
    running = true;
    play.textContent = 'Pause';
    previous.set(frame);
    last = performance.now();
    lag = 0;
    request = requestAnimationFrame(animate);
  }
  function advance() {
    // Rust Session checks these flags before updating the game.
    finished = frame[Frame.complete] ? finished + 1 : 0;
    fallen = frame[Frame.fallen] ? fallen + 1 : 0;
    if (finished > 30) {
      if (select.selectedIndex === levels.length - 1) {
        won = true;
        pause();
      } else {
        load(select.selectedIndex + 1);
      }
      return;
    }
    if (fallen > 30) return load(select.selectedIndex);
    for (const action of held.values()) taps.add(action);
    const axis = Number(taps.has('right')) - Number(taps.has('left'));
    previous.set(frame);
    frame = game.step(axis, taps.has('jump'));
    ticks++;
    taps.clear();
    if (frame[Frame.picked] !== previous[Frame.picked]) {
      count.textContent = frame[Frame.picked] + ' / ' + total;
    }
    if (frame[Frame.complete] && !finished) status('Level complete');
    else if (frame[Frame.fallen] && !fallen) status('Try again');
  }
  function animate(now: number) {
    lag += Math.max(0, Math.min(now - last, 100)) * (slow.checked ? 0.25 : 1);
    last = now;
    while (running && lag >= tick) {
      advance();
      lag -= tick;
    }
    if (!running) return;
    render(lag / tick);
    request = requestAnimationFrame(animate);
  }

  load(select.selectedIndex);
  root.querySelector('fieldset')!.disabled = false;
  boxes.addEventListener('change', () => render());
  select.addEventListener('change', () => {
    pause();
    play.textContent = 'Play';
    load(select.selectedIndex);
  });
  const toggle = () => running ? pause() : start();
  play.addEventListener('click', toggle);
  canvas.addEventListener('click', toggle);
  function restart() {
    load(select.selectedIndex);
    start();
    canvas.focus({ preventScroll: true });
  }
  root.querySelector('.restart')!.addEventListener('click', restart);

  // Leave document scrolling and native button/select behavior alone.
  root.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.target === select) return;
    const { code } = event;
    if (code === 'Escape') return pause();
    if (code === 'KeyR' && !event.repeat) return restart();
    if (code === 'Space' && event.target !== canvas) return;
    if (!keys[code]) return;
    event.preventDefault();
    if (!event.repeat) press(code, keys[code]);
  });
  window.addEventListener('keyup', (event) => release(event.code));
  for (const button of pad) {
    const action = button.dataset.action!;
    button.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      press('touch' + event.pointerId, action);
    });
    button.addEventListener('lostpointercapture', (event) => release('touch' + event.pointerId));
    button.addEventListener('contextmenu', (event) => event.preventDefault());
    button.addEventListener('click', (event) => {
      if (event.detail === 0) {
        start();
        taps.add(action);
      }
    });
  }

  if (document.fullscreenEnabled) {
    expand.hidden = false;
    expand.addEventListener('click', async () => {
      try {
        if (document.fullscreenElement) await document.exitFullscreen();
        else await root.requestFullscreen();
        canvas.focus({ preventScroll: true });
      } catch {
        expand.hidden = true;
      }
    });
    document.addEventListener('fullscreenchange', () => {
      expand.title = document.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen';
      expand.setAttribute('aria-label', expand.title);
    });
  }
  window.addEventListener('blur', pause);
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('pagehide', (event) => {
    pause();
    if (!event.persisted) game.close();
  });
  const observer = new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) pause(); });
  observer.observe(canvas);
}
