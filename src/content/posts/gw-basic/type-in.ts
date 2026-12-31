import frameMarkup from './machine.html?raw';
import pcjs from './vendor/pcx86.js?url';
import resources from './vendor/286.json?url';
import { savedPicture } from './floppy.mjs';
import { graphPaper } from './graph-paper';

interface Keyboard {
  type: 'Keyboard';
  exports: {
    type(this: Keyboard, keys: string, delay: number): boolean;
    wait(this: Keyboard, callback: null): boolean;
  };
}

interface PCjsWindow extends Window {
  PCjs?: { components: (Keyboard | { type: string })[] };
  savePC: (id: string, url: string, callback: (data: { state: string }) => boolean) => void;
}

// PCjs uses $ to introduce special keys. Escape it in BASIC code.
const literal = (text: string) => text.replaceAll('$', () => '$$');
const shortcuts: Record<string, string> = {
  Space: ' ', Enter: '\r', Esc: '$esc', Break: '$ctrl-break',
  ArrowUp: '$up', ArrowDown: '$down', ArrowLeft: '$left', ArrowRight: '$right',
};

// Each iframe owns one PCjs machine. The finished game runs in a second
// machine while the type-in is paused, including any half-typed line.
async function boot(display: HTMLElement, html: string, title: string, onEnter?: () => void) {
  const frame = document.createElement('iframe');
  frame.title = title;
  await new Promise<void>((resolve, reject) => {
    frame.onload = () => resolve();
    frame.onerror = () => reject(new Error('Could not open the 286'));
    frame.srcdoc = html;
    display.append(frame);
  });
  const guest = frame.contentWindow as PCjsWindow;
  const input = guest.document.querySelector('textarea')!;
  const cpu = guest.document.querySelector<HTMLButtonElement>('#cpu')!;
  const component = guest.PCjs?.components.find((item): item is Keyboard => item.type === 'Keyboard');
  if (!input || !component || !cpu?.onclick) {
    frame.remove();
    throw new Error('PCjs failed to initialize');
  }
  const keyboard = component;
  // PCjs focuses its keyboard on power up. Don't take focus from the reader
  // (or bring up a phone keyboard) until they choose to use the computer.
  input.disabled = false;

  // Preserve browser Tab navigation out of the PCjs keyboard overlay.
  for (const event of ['keydown', 'keyup'] as const) {
    input.addEventListener(event, e => {
      if (e.key === 'Tab') e.stopImmediatePropagation();
      if (event === 'keydown' && e.key === 'Enter') onEnter?.();
    }, true);
  }

  // PCjs types through the emulated keyboard. Queue fast taps instead of
  // replacing a line still being typed. A real keypress cancels auto-typing.
  type Entry = { keys: string; button?: HTMLButtonElement; done?: (sent: boolean) => void };
  const queue: Entry[] = [];
  let pending = 0;
  let running = true;
  function syncCPU() {
    // PCjs drops the rest of an injected string on Halt. Finish sending the
    // queued lines before pausing a hidden machine, even across a view change.
    const needed = running || queue.length > 0;
    if ((cpu.textContent === 'Halt') === needed) return;
    input.disabled = needed && document.activeElement !== frame;
    cpu.click();
    input.disabled = false;
  }
  function pump() {
    if (!keyboard.exports.wait.call(keyboard, null)) {
      pending = requestAnimationFrame(pump);
      return;
    }
    const sent = queue.shift();
    sent?.button?.removeAttribute('aria-busy');
    sent?.done?.(true);
    if (queue.length) start();
    else {
      pending = 0;
      syncCPU();
    }
  }
  function start() {
    syncCPU();
    // Shift auto-releases after 50 ms. Shorter delays can turn ), into )<.
    keyboard.exports.type.call(keyboard, queue[0].keys, 85);
    pending = requestAnimationFrame(pump);
  }
  function clear() {
    cancelAnimationFrame(pending);
    pending = 0;
    for (const entry of queue) {
      entry.button?.removeAttribute('aria-busy');
      entry.done?.(false);
    }
    queue.length = 0;
  }
  function send(keys: string, button?: HTMLButtonElement, done?: Entry['done']) {
    if (button?.hasAttribute('aria-busy')) return;
    if (keys === '\r') onEnter?.();
    button?.setAttribute('aria-busy', 'true');
    queue.push({ keys, button, done });
    if (!pending) start();
  }
  input.addEventListener('keypress', clear, true);

  // Some phone keyboards only send text input, with no printable keypress.
  input.addEventListener('beforeinput', event => {
    let keys: string;
    if (event.inputType === 'insertText' && event.data) keys = literal(event.data);
    else if (event.inputType === 'insertLineBreak') keys = '\r';
    else if (event.inputType === 'deleteContentBackward') keys = '$bs';
    else return;
    event.preventDefault();
    send(keys);
  });

  return {
    send,
    clear,
    input,
    snapshot() {
      let state;
      guest.savePC('pc', '', data => {
        state = JSON.parse(data.state);
        return true;
      });
      return state;
    },
    focus() { input.focus({ preventScroll: true }); },
    show(visible: boolean, run: boolean) {
      frame.hidden = !visible;
      running = run;
      syncCPU();
    },
    remove() {
      clear();
      frame.remove();
    },
  };
}

export async function mount(root: HTMLElement) {
  const get = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const machine = get('.machine');
  const display = get('.display');
  const status = get('.status');
  const guide = get('.steps');
  const steps = Array.from(guide.querySelectorAll('section'));
  const batches = guide.querySelectorAll<HTMLButtonElement>('.type-run');
  const paging = get('.paging');
  const next = get<HTMLButtonElement>('.next');
  const back = get<HTMLButtonElement>('.back');
  const demo = get<HTMLButtonElement>('.demo');
  const typeView = get<HTMLButtonElement>('[data-view=type]');
  const paperView = get<HTMLButtonElement>('[data-view=paper]');
  const restart = get<HTMLButtonElement>('.restart');
  const keys = root.querySelectorAll<HTMLButtonElement>('[data-key]');
  const modes = root.querySelectorAll<HTMLButtonElement>('[data-mode]');
  const lines = root.querySelectorAll<HTMLButtonElement>('[data-line]');
  const games = Array.from(root.querySelectorAll<HTMLButtonElement>('button[data-play]'));
  const instructions = root.querySelectorAll<HTMLElement>('[data-about]');
  const list = get('[data-key=LIST]');
  const escape = get('[data-key=Esc]');
  const steer = root.querySelectorAll<HTMLButtonElement>('.steer');
  const drawing = root.querySelectorAll<HTMLButtonElement>('.drawing');
  const download = get<HTMLButtonElement>('.download-bot');
  const holder = get('.pad-holder');
  const paper = graphPaper(document.querySelector<HTMLElement>('#graph-paper')!, holder);
  const apply = get<HTMLButtonElement>('.apply');
  const spaceAction = get('.key-action');
  const directory = get('.directory');
  const paused = get('.paused');
  let step = 0;
  let visible = true;
  let html: string;
  let disk: string;
  type Machine = Awaited<ReturnType<typeof boot>>;
  let main: Machine | undefined;
  let sample: Machine | undefined;
  let game: string | undefined;
  let playing = false;
  let typingLesson = false;
  let typingDrawing = false;
  const active = () => playing ? sample : main;

  // The original keyboard waits half a second before it repeats. A held
  // arrow should steer the jet straight away. Send ordinary PCjs key taps,
  // leaving the actual movement and collision detection in LASER.BAS.
  let held: HTMLButtonElement | undefined;
  let repeat: number | undefined;
  function release(button = held) {
    if (!button || button !== held) return;
    clearTimeout(repeat);
    delete button.dataset.held;
    held = undefined;
  }
  function hold(button: HTMLButtonElement) {
    release();
    held = button;
    button.dataset.held = '';
    const key = shortcuts[button.dataset.key!];
    function tap(first = false) {
      sample?.send(key, button);
      if (game === 'CLIMB') return; // A single turn keeps him walking.
      const delay = game === 'LASER' ? (first ? 85 : 60) : (first ? 330 : 115);
      repeat = window.setTimeout(tap, delay);
    }
    tap(true);
  }
  function bindSteering(input: HTMLTextAreaElement) {
    function arrow(event: KeyboardEvent) {
      if (!playing || game !== 'LASER') return;
      const button = Array.from(steer).find(key => key.dataset.key === event.key);
      if (!button) return;
      if (event.type === 'keyup') release(button);
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.type === 'keydown' && !event.repeat) hold(button);
    }
    input.addEventListener('keydown', arrow, true);
    input.addEventListener('keyup', arrow, true);
    input.addEventListener('blur', () => release());
  }
  window.addEventListener('blur', () => release());

  function updateDrawing() {
    apply.disabled = demo.disabled || paper.empty() || typingDrawing;
    apply.textContent = typingDrawing ? 'Typing…' : paper.empty() ? 'Draw a pixel'
      : paper.edited() ? 'Run drawing' : 'Run again';
  }
  holder.onchange = updateDrawing;

  function updateLessonButtons() {
    back.hidden = step === 0;
    next.hidden = step === steps.length - 1;
    next.textContent = steps[step].dataset.next!;
    back.disabled = next.disabled = typingLesson;
    const entering = !playing && typingLesson;
    for (const button of lines) button.disabled = demo.disabled || entering;
    for (const key of keys) {
      const interrupt = key.dataset.key === 'Esc' || key.dataset.key === 'Break';
      key.disabled = demo.disabled || (entering && !interrupt);
    }
  }

  function update() {
    const running = visible && !document.hidden;
    if (!running || !playing) release();
    main?.show(!playing, running && !playing);
    sample?.show(playing, running && playing);
    guide.hidden = paging.hidden = restart.hidden = playing;
    get('.playing').hidden = !playing;
    const graph = playing && game === 'PAPER';
    directory.hidden = graph;
    paused.hidden = !playing;
    typeView.setAttribute('aria-pressed', String(!playing));
    paperView.setAttribute('aria-pressed', String(graph));
    demo.setAttribute('aria-pressed', String(playing && !graph));
    spaceAction.textContent = !playing ? '' : game === 'LASER' ? 'Fire' : game === 'DRAW' ? 'Ink' : 'Jump';
    if (graph) updateDrawing();
    const steering = playing && (game === 'LASER' || game === 'CLIMB' || game === 'DRAW');
    list.hidden = steering || graph;
    escape.hidden = playing;
    for (const key of steer) key.hidden = !steering;
    for (const key of drawing) key.hidden = !playing || game !== 'DRAW';
    download.hidden = !playing || (game !== 'DRAW' && game !== 'CLIMB');
    for (const panel of instructions) panel.hidden = panel.dataset.about !== game;
    for (const button of games) button.setAttribute('aria-pressed', String(button.dataset.play === game));
    steps.forEach((section, index) => section.hidden = index !== step);
    updateLessonButtons();
  }
  function focusPC() {
    if (!matchMedia('(pointer: coarse)').matches) active()?.focus();
  }
  function showScreen() {
    // Keep the view switch and the keys together when an action below
    // the screen sends the reader back to the computer.
    const box = get('.workspace').getBoundingClientRect();
    if (box.top < 0 || (box.bottom > innerHeight && box.top > 16)) {
      root.scrollIntoView({ block: 'start' });
    }
  }
  function busy(value: boolean) {
    status.hidden = !value;
    demo.disabled = typeView.disabled = paperView.disabled = restart.disabled = value;
    for (const button of [...batches, ...games, download]) button.disabled = value;
    updateLessonButtons();
    paper.setReady(!value);
    updateDrawing();
  }
  async function start() {
    busy(true);
    try {
      if (!html) {
        const response = await fetch(resources);
        if (!response.ok) throw new Error('Could not load the 286');
        const bundle = await response.json();
        disk = bundle.disk;
        const data = JSON.stringify(bundle);
        html = frameMarkup
          .replace('pcx86.js', () => pcjs)
          .replace('/* MACHINE */ null', () => data.replaceAll('<', '\\u003c'));
      }
      main = await boot(display, html, 'Type into GW-BASIC on the 286');
      busy(false);
    } catch (error) {
      console.error(error);
      status.textContent = 'Couldn’t load the 286. The listing is below.';
      restart.textContent = 'Retry';
      restart.disabled = false;
    }
  }

  machine.hidden = get('.views').hidden = false;
  update();
  await start();

  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  });
  observer.observe(get('.workspace'));
  document.addEventListener('visibilitychange', update);
  for (const button of modes) {
    button.onclick = (event) => {
      machine.dataset.display = button.dataset.mode;
      for (const mode of modes) mode.setAttribute('aria-pressed', String(mode === button));
      if (event.detail) focusPC();
    };
  }
  // Escape clears a half-typed line, including BASIC's syntax error editor.
  const enterLine = (row: HTMLButtonElement) => '$esc' + literal(row.dataset.line!) + '\r';
  for (const button of lines) {
    button.onclick = (event) => {
      active()?.send(enterLine(button), button);
      if (button.dataset.line === 'RUN' || playing) showScreen();
      if (event.detail) focusPC();
    };
  }
  // Use the same keystrokes as tapping the rows individually. Send one
  // at a time so the highlighted row always matches the emulated keyboard.
  for (const button of batches) {
    button.hidden = false;
    button.onclick = () => {
      if (!main) return;
      const pc = main;
      const stopping = typingLesson;
      pc.clear();
      if (stopping) {
        pc.send('$esc');
        focusPC();
        return;
      }
      const rows = steps[step].querySelectorAll<HTMLButtonElement>('.type-lines [data-line]');
      let index = 0;
      function advance(sent: boolean) {
        typingLesson = sent && index < rows.length;
        button.classList.toggle('typing', typingLesson);
        updateLessonButtons();
        if (!typingLesson) {
          button.textContent = 'Type & run';
          return;
        }
        // The previous run may still be walking when the next step starts.
        const stopRun = index === 0 && step >= 3 ? '$ctrl-break' : '';
        const row = rows[index++];
        button.textContent = `Stop · ${index}/${rows.length}`;
        pc.send(stopRun + enterLine(row), row, advance);
      }
      advance(true);
      showScreen();
      focusPC();
    };
  }
  for (const button of keys) {
    const arrow = button.dataset.key!.startsWith('Arrow');
    if (arrow) {
      button.onpointerdown = event => {
        if (event.button !== 0 || !playing) return;
        event.preventDefault();
        button.setPointerCapture(event.pointerId);
        hold(button);
      };
      button.onlostpointercapture = () => release(button);
    }
    button.onclick = (event) => {
      // Pointer presses already started on pointerdown. Keyboard activation
      // of the button still sends one ordinary arrow.
      if (arrow && event.detail) return focusPC();
      const key = button.dataset.key!;
      if (key === 'Break' || key === 'RUN') release();
      if (typingLesson && !playing) main?.clear();
      if (key === 'RUN' && playing && game === 'PAPER') {
        if (!apply.disabled) play('PAPER');
        return;
      }
      active()?.send(shortcuts[key] ?? '$esc' + key + '\r', button);
      if (key === 'RUN' || key === 'LIST') showScreen();
      if (event.detail) focusPC();
    };
  }
  function turnPage(direction: number, event: MouseEvent) {
    step += direction;
    update();
    showScreen();
    if (event.detail) focusPC();
    else steps[step].querySelector('button')?.focus();
  }
  back.onclick = (event) => turnPage(-1, event);
  next.onclick = (event) => turnPage(1, event);
  restart.onclick = async () => {
    if (main && !confirm('Clear your program and restart GW-BASIC?')) return;
    main?.remove();
    main = undefined;
    step = 0;
    restart.textContent = 'Start over';
    status.textContent = 'Starting the 286…';
    await start();
    update();
    if (main) focusPC();
  };
  function select(name?: string) {
    if (name && (name !== game || (name === 'PAPER' && paper.edited()))) return play(name);
    playing = Boolean(name);
    update();
    showScreen();
    focusPC();
  }
  typeView.onclick = () => select();
  paperView.onclick = () => select('PAPER');
  demo.onclick = () => select(game && game !== 'PAPER' ? game : 'JUMP');
  apply.onclick = () => play('PAPER');
  download.onclick = () => {
    if (!sample) return;
    try {
      const picture = savedPicture(Uint8Array.from(atob(disk), c => c.charCodeAt(0)), sample.snapshot(), 'BOT');
      const link = document.createElement('a');
      link.href = 'data:application/octet-stream;base64,' + btoa(String.fromCharCode(...picture));
      link.download = 'BOT.PIC';
      link.click();
    } catch (error) {
      console.error(error);
      download.textContent = 'Couldn’t read BOT.PIC. Try again';
    }
  };
  // DRAW saves and runs CLIMB on Enter. Switch the instructions and keys
  // along with it, for both physical keyboards and touch controls.
  function onEnter() {
    if (playing && game === 'DRAW') {
      release();
      game = 'CLIMB';
      update();
    }
  }
  async function play(name: string) {
    if (!main || demo.disabled || !Array.from(instructions).some(panel => panel.dataset.about === name)) return;
    release();
    // A new program supersedes any automatic typing on the sample machine.
    // An interrupted DATA line must be resent from a known copy of PAPER.
    sample?.clear();
    const commands = name === 'PAPER' ? paper.commands(game === 'PAPER') : ['RUN"' + name + '"'];
    const keys = commands.join('\r') + '\r';
    const errorMessage = get('.play-error');
    errorMessage.hidden = true;
    typingDrawing = name === 'PAPER';
    const done = typingDrawing ? (sent: boolean) => {
      if (!sent) paper.interrupted();
      typingDrawing = false;
      updateDrawing();
    } : undefined;
    game = name;
    playing = true;
    update();
    showScreen();
    // Keep using the same sample disk. DRAW saves the reader's pixels on
    // it and the next program can load them. Break stops a running game.
    if (sample) {
      sample.send('$ctrl-break$esc' + keys, undefined, done);
      focusPC();
      return;
    }
    busy(true);
    try {
      sample = await boot(display, html, 'Games and sprite editor on the 286', onEnter);
      bindSteering(sample.input);
      sample.send(keys, undefined, done);
    } catch (error) {
      done?.(false);
      playing = false;
      game = undefined;
      console.error(error);
    } finally {
      busy(false);
      update();
      errorMessage.hidden = Boolean(sample);
      focusPC();
    }
  }
  paper.run.onclick = () => play('PAPER');
  for (const button of games) button.onclick = () => play(button.dataset.play!);
  for (const link of document.querySelectorAll<HTMLAnchorElement>('a[data-play]')) {
    link.onclick = event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !main) return;
      event.preventDefault();
      play(link.dataset.play!);
    };
  }
  const requested = new URLSearchParams(location.search).get('play');
  if (requested) await play(requested.toUpperCase());
}
