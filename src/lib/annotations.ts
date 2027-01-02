import type { ShikiTransformer } from 'shiki';

// Several expressions on one line may point to the same explanation.
export type CodeMark = readonly [expression: string, type: 'read' | 'write' | 'error', note?: string];

export function annotateCode(source: string, marks: readonly CodeMark[], id: string) {
  const fail = (message: string): never => { throw new Error(`AnnotatedCode (${id}): ${message}`); };
  // MDX authors don't get TypeScript checks on component props.
  if (typeof source !== 'string') fail('Provide a fenced block, source file or code string.');
  if (!marks?.length) fail('Expected at least one mark.');

  // Astro's Code drops the final newline before calling Shiki.
  const code = source.replace(/\r\n?/g, '\n');
  const lines = code.replace(/\n$/, '').split('\n');

  // Follow the source through edits. Never silently attach a note to the
  // first of several matches, or let two decorations overlap.
  const highlights = marks.map(([expression, type, text]) => {
    if (typeof expression !== 'string' || !expression.trim() || /[\r\n]/.test(expression)) {
      fail('Mark a non-empty, single-line expression.');
    }
    if (type !== 'read' && type !== 'write' && type !== 'error') {
      fail(`Use read, write or error for "${expression}".`);
    }
    const start = code.indexOf(expression);
    if (start < 0 || start !== code.lastIndexOf(expression)) {
      fail(`Expected exactly one occurrence of "${expression}".`);
    }
    const line = code.slice(0, start).split('\n').length;
    const row = lines[line - 1];
    // At the site's 80ch article width, about 60 columns fit beside a
    // legible note. Tabs and wide characters also defeat a ch-based ruler.
    const below = row.length > 60 || /[^ -~]/.test(row);
    return {
      start, end: start + expression.length, line, type, text: text?.trim() ?? '',
      noteId: `${id}-${line}`, width: row.length, below,
    };
  }).sort((a, b) => a.start - b.start);
  const notes = highlights.filter(h => h.text);
  for (const [i, mark] of highlights.entries()) {
    if (i && mark.start < highlights[i - 1].end) fail(`Overlapping marks on line ${mark.line}.`);
    if (notes.filter(n => n.line === mark.line).length !== 1) {
      fail(`Expected one note for the marks on line ${mark.line}.`);
    }
  }

  const highlight: ShikiTransformer = {
    preprocess() {
      this.options.decorations = highlights.map(({ start, end, type, noteId }) => ({
        // A whole-line expression still ends at its last character. Without
        // a wrapper Shiki marks the grid row, including the space for the note.
        start, end, alwaysWrap: true,
        properties: { class: 'mark ' + type, role: 'mark', 'aria-describedby': noteId },
      }));
    },
    line(node, n) {
      const note = notes.find(entry => entry.line === n);
      if (note) this.addClassToHast(node, 'point ' + note.type + (note.below ? ' below' : ''));
      // Copy reads innerText, which drops empty grid rows. Keep the break
      // at the start of the next line, where WebKit preserves it too.
      if (lines[n - 2] === '') {
        node.children.unshift({
          type: 'element', tagName: 'span', properties: { style: 'display:inline-block' },
          children: [{ type: 'element', tagName: 'br', properties: {}, children: [] }],
        });
      }
      const line = lines[n - 1];
      const indent = line.length - line.trimStart().length;
      node.properties.style = '--line:' + n + ';--width:' + line.length + 'ch;--indent:' + (indent + 2) + 'ch';
    },
  };
  return { code, notes, highlight, count: lines.length };
}
