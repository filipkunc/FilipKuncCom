// SCREEN 1 palette: background (.), cyan (1), magenta (2), light gray (3).
// Each row is one scan line. The same pixels drive the previews and the floppy.
export const bot = [
  '...2....',
  '...3....',
  '.333333.',
  '.3.1.1.3',
  '.333333.',
  '13222231',
  '.133331.',
  '.33..33.',
];

export const jet = [
  '.......33.......',
  '......1331......',
  '......1331......',
  '......3223......',
  '.....132231.....',
  '.....133331.....',
  '..3..133331..3..',
  '..3.13311331.3..',
  '.13333122133331.',
  '.13331122113331.',
  '1331133333311331',
  '331..131131..133',
  '1...133..331...1',
  '.....22..22.....',
  '.....11..11.....',
  '......2..2......',
];

export const bug = [
  '...3........3...',
  '....2......2....',
  '.....222222.....',
  '...2222222222...',
  '..223322223322..',
  '.22333322333322.',
  '.232..3223..232.',
  '2223333223333222',
  '2122222222222212',
  '2111222222221112',
  '2.211111111112.2',
  '3..12..33..21..3',
  '....2.2..2.2....',
  '...32......23...',
  '..33........33..',
  '................',
];

/** @param {number} last */
function readSquares(last) {
  return [
    `30 FOR ROW=0 TO ${last}`,
    `31 FOR COL=0 TO ${last}`,
    '32 READ INK',
    '33 PSET (COL,ROW),INK',
    '34 NEXT COL',
    '35 NEXT ROW',
  ];
}

// Put eight squares on a line to keep the listings within 40 columns.
/** @param {string[]} rows */
export function paperData(rows) {
  return rows.flatMap(row => row.match(/.{8}/g) ?? []).map((group, i) =>
    `${210 + 10 * i} DATA ${[...group.replaceAll('.', '0')].join(',')}`
  );
}

// Replace only the printed smiley. The original GET, PUT and jump stay intact.
/** @param {string} source @param {string[]} rows */
export function paperProgram(source, rows) {
  const game = source.trimEnd().split(/\r?\n/);
  return [...game.flatMap(line => line.startsWith('30 ') ? readSquares(7) : line), ...paperData(rows)].join('\n');
}

// The same little routine draws the pictures for the optional disk examples.
/** @param {string} name @param {string[]} rows */
export function makePicture(name, rows) {
  const size = rows.length;
  const last = size - 1;
  if (rows.some(row => row.length !== size || /[^.123]/.test(row))) throw new Error('Bad CGA row');
  return [
    '10 SCREEN 1',
    '20 CLS',
    ...readSquares(last),
    '40 DIM HERO(16)',
    `50 GET (0,0)-(${last},${last}),HERO`,
    `60 BSAVE"${name}.PIC",VARPTR(HERO(0)),${4 + size * size / 4}`,
    '70 CLS',
    `80 PUT (${160 - size / 2},${100 - size / 2}),HERO`,
    `90 PRINT "${name}.PIC SAVED"`,
    ...paperData(rows),
  ].join('\n');
}
