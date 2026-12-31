// The bundled 360 KiB FAT12 floppy has a 7-sector root directory starting
// at sector 5. Each .PIC occupies a single cluster of two 512-byte sectors.
export const directory = 5 * 512;
/** @param {number} cluster */
export const dataOffset = cluster => (12 + 2 * (cluster - 2)) * 512;

// PCjs 2.32 stores changes to drive A as runs of little-endian 32-bit words.
// Reconstruct the floppy in a copy. Reading it never alters the live machine.
/** @param {Uint8Array} image @param {any} snapshot @param {string} name */
export function savedPicture(image, snapshot, name) {
  const bytes = new Uint8Array(image);
  const disk = new DataView(bytes.buffer);
  const changes = snapshot['pc.fdc'][0][8][0][2].slice(1);
  for (const [cylinder, head, sector, offset, words] of changes) {
    const start = ((cylinder * 2 + head) * 9 + sector) * 512;
    for (let i = 0; i < words.length; i++) disk.setInt32(start + (offset + i) * 4, words[i], true);
  }
  for (let entry = directory; entry < 12 * 512; entry += 32) {
    const filename = String.fromCharCode(...bytes.subarray(entry, entry + 11));
    if (filename !== name.padEnd(8) + 'PIC') continue;
    const start = dataOffset(disk.getUint16(entry + 26, true));
    const size = disk.getUint32(entry + 28, true);
    if (size > 1024 || bytes[start] !== 0xfd) break;
    return bytes.slice(start, start + size);
  }
  throw new Error('Missing picture on the floppy');
}
