// Exercise the decoded export bytes and the canvas passed to the OCR worker.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { inflateSync } from 'node:zlib';

const cleanPixels = runInNewContext(
  readFileSync('src/redact_pdf.js', 'utf8') + '\ncleanPixels',
  { ReadableStream, Response, CompressionStream },
);
async function check(marks, black, height = 4) {
  const width = 10;
  const samples = new Uint8ClampedArray(width * height * 4).fill(255);
  // Grey source pixels make both black PDF masks and white OCR masks observable.
  for (let i = 0; i < samples.length; i += 4) samples.fill(128, i, i + 3);
  const context = {
    getImageData(x, y, w, h) {
      return { data: samples.slice(y * width * 4, (y + h) * width * 4) };
    },
    putImageData(strip, x, y) {
      samples.set(strip.data, y * width * 4);
    },
  };
  const blob = await cleanPixels(
    { width, height, getContext: () => context },
    marks,
  );
  const rgb = inflateSync(await blob.arrayBuffer());
  assert.equal(rgb.length, width * height * 3);
  for (let i = 0; i < width * height; i++) {
    const covered = black(i % width, Math.floor(i / width));
    for (let c = 0; c < 3; c++) {
      assert.equal(rgb[3 * i + c], covered ? 0 : 128, 'PDF pixel ' + i);
      assert.equal(samples[4 * i + c], covered ? 255 : 128, 'OCR pixel ' + i);
    }
    assert.equal(samples[4 * i + 3], 255);
  }
}
await check([{ x: -0.2, y: 0, w: 0.1, h: 1 }], () => false);
await check(
  [
    { x: 1.1, y: 0, w: 0.2, h: 1 },
    { x: 0, y: -1, w: 1, h: 0.3 },
    { x: 0, y: 1, w: 1, h: 0.5 },
    { x: 0.15, y: 0, w: 0, h: 1 },
  ],
  () => false,
);
await check(
  [
    { x: -0.1, y: -0.25, w: 0.25, h: 0.75 },
    { x: 0.85, y: 0.75, w: 0.5, h: 0.5 },
  ],
  (x, y) => (x < 2 && y < 2) || (x >= 8 && y === 3),
);
await check(
  [{ x: -0.8, y: 0.5, w: 1.05, h: 0.5 }],
  (x, y) => x < 3 && y >= 64,
  128,
);
console.log('Clipped PDF and OCR pixels verified.');
