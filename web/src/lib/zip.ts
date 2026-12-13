import type { RoomItem } from './types';
import { toZipRelativePath } from './folders';

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = CRC_TABLE[(crc ^ data[i]!) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function deduplicateZipPath(path: string, used: Set<string>): string {
  const key = path.toLowerCase();
  if (!used.has(key)) {
    used.add(key);
    return path;
  }
  const slashIdx = path.lastIndexOf('/');
  const dir = slashIdx >= 0 ? path.slice(0, slashIdx + 1) : '';
  const file = slashIdx >= 0 ? path.slice(slashIdx + 1) : path;
  const dotIdx = file.lastIndexOf('.');
  const hasExt = dotIdx > 0 && file.length - dotIdx <= 10;
  const stem = hasExt ? file.slice(0, dotIdx) : file;
  const ext = hasExt ? file.slice(dotIdx) : '';

  let counter = 2;
  while (true) {
    const candidate = `${dir}${stem} (${counter})${ext}`;
    const cKey = candidate.toLowerCase();
    if (!used.has(cKey)) {
      used.add(cKey);
      return candidate;
    }
    counter += 1;
  }
}

export async function downloadItemsAsZip(items: RoomItem[], archiveName: string): Promise<void> {
  const encoder = new TextEncoder();
  const usedNames = new Set<string>();
  const parts: BlobPart[] = [];
  const centralEntries: Array<{
    nameBytes: Uint8Array<ArrayBuffer>;
    crc: number;
    size: number;
    offset: number;
  }> = [];

  let offset = 0;

  for (const item of items) {
    const res = await fetch(`/api/files/${encodeURIComponent(item.id)}`, {
      credentials: 'same-origin',
    });
    if (!res.ok) continue;
    const rawBuf = await res.arrayBuffer();
    const data = new Uint8Array(rawBuf);
    const relPath = deduplicateZipPath(toZipRelativePath(item.name), usedNames);
    const encodedName = encoder.encode(relPath);
    const nameBytes = new Uint8Array(new ArrayBuffer(encodedName.byteLength));
    nameBytes.set(encodedName);
    const crc = crc32(data);
    const size = data.length;

    const localHeader = new ArrayBuffer(30);
    const lv = new DataView(localHeader);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true); // STORE
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);

    centralEntries.push({ nameBytes, crc, size, offset });

    parts.push(localHeader, nameBytes, data);
    offset += 30 + nameBytes.length + size;
  }

  if (centralEntries.length === 0) {
    throw new Error('No files could be downloaded');
  }

  const cdStart = offset;
  let cdSize = 0;

  for (const entry of centralEntries) {
    const cdHeader = new ArrayBuffer(46);
    const cv = new DataView(cdHeader);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, (3 << 8) | 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, entry.crc, true);
    cv.setUint32(20, entry.size, true);
    cv.setUint32(24, entry.size, true);
    cv.setUint16(28, entry.nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, entry.offset, true);

    parts.push(cdHeader, entry.nameBytes);
    cdSize += 46 + entry.nameBytes.length;
  }

  const eocd = new ArrayBuffer(22);
  const ev = new DataView(eocd);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, centralEntries.length, true);
  ev.setUint16(10, centralEntries.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, cdStart, true);
  ev.setUint16(20, 0, true);
  parts.push(eocd);

  const blob = new Blob(parts, { type: 'application/zip' });
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = archiveName.endsWith('.zip') ? archiveName : `${archiveName}.zip`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 15_000);
}
