import jump from './jump.bas?raw';
import { bot, paperData, paperProgram } from './sprites.mjs';

// The full sheet and the editor on the 286 tab share one drawing.
// Copy only the controls, before binding them. No duplicate listing or IDs.
export function graphPaper(sheet: HTMLElement, holder: HTMLElement) {
  const full = sheet.querySelector<HTMLElement>('.graph-pad')!;
  const compact = full.cloneNode(true) as HTMLElement;
  compact.classList.add('compact');
  holder.replaceChildren(compact);
  const pads = [full, compact].map(pad => ({
    pad,
    cells: Array.from(pad.querySelectorAll<HTMLButtonElement>('.square')),
    pencils: pad.querySelectorAll<HTMLButtonElement>('.pencil'),
    code: pad.querySelectorAll<HTMLElement>('.rows code'),
    inks: pad.querySelectorAll<HTMLElement>('.rows .inks'),
  }));
  const listing = sheet.querySelectorAll<HTMLElement>('pre .inks');
  const save = sheet.querySelector<HTMLAnchorElement>('.save-paper')!;
  const run = sheet.querySelector<HTMLButtonElement>('.play-paper')!;
  const original = paperData(bot);
  let rows = [...bot];
  let ink = '2';
  let ready = false;
  let loaded: string[] | undefined;
  const empty = () => !rows.some(row => /[123]/.test(row));
  const edited = () => paperData(rows).some((line, i) => line !== loaded?.[i]);

  function point(index: number) {
    for (const { pad, code } of pads) {
      pad.style.setProperty('--column', String(index % 8));
      code.forEach((line, i) => line.classList.toggle('active', i === Math.floor(index / 8)));
    }
  }

  function refresh() {
    const digits = rows.map(row => [...row.replaceAll('.', '0')].join(','));
    for (const { cells, inks } of pads) {
      cells.forEach((cell, index) => {
        const row = Math.floor(index / 8);
        const col = index % 8;
        const digit = rows[row][col].replace('.', '0');
        cell.dataset.ink = digit;
        cell.textContent = digit === '0' ? '' : digit;
        cell.setAttribute('aria-label', `Row ${row + 1}, column ${col + 1}, ${digit}`);
      });
      inks.forEach((line, i) => line.textContent = digits[i]);
    }
    const text = paperProgram(jump, rows);
    listing.forEach((line, i) => line.textContent = digits[i]);
    save.href = 'data:text/plain;charset=us-ascii,' + encodeURIComponent(text.replaceAll('\n', '\r\n') + '\r\n');
    run.disabled = empty() || !ready;
    run.textContent = empty() ? 'Draw at least one square' : 'Run my drawing on the 286';
    holder.dispatchEvent(new Event('change'));
  }

  for (const { pad, cells, pencils } of pads) {
    for (const pencil of pencils) {
      pencil.disabled = false;
      pencil.onclick = () => {
        ink = pencil.dataset.ink!;
        for (const view of pads) {
          for (const item of view.pencils) item.setAttribute('aria-pressed', String(item.dataset.ink === ink));
        }
      };
    }
    cells.forEach((cell, index) => {
      const row = Math.floor(index / 8);
      const col = index % 8;
      cell.disabled = false;
      cell.onpointerenter = () => point(index);
      cell.onfocus = () => {
        for (const item of cells) item.tabIndex = item === cell ? 0 : -1;
        point(index);
      };
      function paint(digit: string) {
        rows[row] = rows[row].slice(0, col) + digit + rows[row].slice(col + 1);
        point(index);
        refresh();
      }
      cell.onclick = () => paint(ink);
      cell.onkeydown = event => {
        if (/^[0-3]$/.test(event.key)) return paint(event.key);
        const arrows: Record<string, number> = {
          ArrowLeft: col ? -1 : 0, ArrowRight: col < 7 ? 1 : 0,
          ArrowUp: row ? -8 : 0, ArrowDown: row < 7 ? 8 : 0,
        };
        if (event.key in arrows) {
          event.preventDefault();
          cells[index + arrows[event.key]].focus();
        }
      };
    });
    const clear = pad.querySelector<HTMLButtonElement>('.clear')!;
    const reset = pad.querySelector<HTMLButtonElement>('.reset')!;
    clear.disabled = reset.disabled = false;
    clear.onclick = () => {
      rows = Array(8).fill('00000000');
      point(0);
      refresh();
    };
    reset.onclick = () => {
      rows = [...bot];
      point(3);
      refresh();
    };
  }
  point(3);
  // PAPER.BAS already contains the original drawing. Type just the edits.
  return {
    run, empty, edited,
    interrupted() { loaded = undefined; },
    setReady(value: boolean) {
      ready = value;
      run.disabled = !ready || empty();
    },
    commands(resume: boolean) {
      if (empty()) {
        loaded = undefined;
        return ['NEW', 'CLS'];
      }
      const previous = resume ? loaded : undefined;
      loaded = paperData(rows);
      const edits = loaded.filter((line, i) => line !== (previous ?? original)[i]);
      return [...(previous ? [] : ['LOAD"PAPER"']), ...edits, 'RUN'];
    },
  };
}
