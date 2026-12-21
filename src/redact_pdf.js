// The same bounded raster and coordinate system are used for review and export.
// Only the visible page is rendered. In particular, omit widget appearances.
async function redactionRaster(pg, canvas) {
  const size = pg.getViewport({ scale: 1 });
  const scale = Math.min(
    3,
    5000 / Math.max(size.width, size.height),
    Math.sqrt(6000000 / (size.width * size.height)),
  );
  const viewport = pg.getViewport({ scale });
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  if (!canvas.width || !canvas.height) throw new Error('Ungültige Seitengröße');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  await pg.render({
    canvasContext: ctx,
    viewport,
    // Align the fractional viewport with the integer canvas dimensions.
    transform: [
      canvas.width / viewport.width,
      0,
      0,
      canvas.height / viewport.height,
      0,
      0,
    ],
    background: '#fff',
    annotationMode: pdf.AnnotationMode.DISABLE,
  }).promise;
  return size;
}

// Overwrite the RGB samples before lossless compression. Never copy a source
// stream, alpha channel, canvas encoding, file name or dictionary into the PDF.
async function cleanPixels(canvas, marks) {
  const { width, height } = canvas;
  const ctx = canvas.getContext('2d');
  const masks = marks.map(({ x, y, w, h }) => ({
    left: Math.max(0, Math.floor(x * width)),
    top: Math.max(0, Math.floor(y * height)),
    right: Math.min(width, Math.ceil((x + w) * width)),
    bottom: Math.min(height, Math.ceil((y + h) * height)),
  }));
  let row = 0;
  const pixels = new ReadableStream({
    pull(controller) {
      const rows = Math.min(96, height - row);
      const rgba = ctx.getImageData(0, row, width, rows).data;
      const rgb = new Uint8Array(rows * width * 3);
      for (let i = 0, j = 0; i < rgba.length; i += 4) {
        rgb[j++] = rgba[i];
        rgb[j++] = rgba[i + 1];
        rgb[j++] = rgba[i + 2];
      }
      for (const { left, top, right, bottom } of masks) {
        for (
          let y = Math.max(top, row);
          y < Math.min(bottom, row + rows);
          y++
        ) {
          const start = (y - row) * width;
          rgb.fill(0, 3 * (start + left), 3 * (start + right));
        }
      }
      controller.enqueue(rgb);
      row += rows;
      if (row === height) controller.close();
    },
  });
  return new Response(
    pixels.pipeThrough(new CompressionStream('deflate')),
  ).blob();
}

async function redactedPdf(doc, marks, progress) {
  // ASCII syntax only, so string lengths are byte offsets. Three objects per
  // page: page dictionary, drawing instructions and sanitized RGB bitmap.
  const chunks = [],
    offsets = [0],
    kids = [];
  let length = 0;
  function write(part) {
    chunks.push(part);
    length += typeof part === 'string' ? part.length : part.size;
  }
  function object(body, stream) {
    offsets.push(length);
    write(offsets.length - 1 + ' 0 obj\n<< ' + body);
    if (stream) {
      write(' /Length ' + (stream.size ?? stream.length) + ' >>\nstream\n');
      write(stream);
      write('\nendstream');
    } else write(' >>');
    write('\nendobj\n');
  }
  write('%PDF-1.7\n');
  object('/Type /Catalog /Pages 2 0 R');
  for (let n = 1; n <= doc.numPages; n++) kids.push(3 * n + ' 0 R');
  object(
    '/Type /Pages /Count ' + kids.length + ' /Kids [' + kids.join(' ') + ']',
  );
  const canvas = document.createElement('canvas');
  for (let n = 1; n <= doc.numPages; n++) {
    progress(n);
    const pg = await doc.getPage(n);
    try {
      const size = await redactionRaster(pg, canvas);
      const w = size.width.toFixed(4),
        h = size.height.toFixed(4);
      const image = await cleanPixels(canvas, marks.get(n) || []);
      object(
        `/Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im ${3 * n + 2} 0 R >> >> /Contents ${3 * n + 1} 0 R`,
      );
      object('', `q ${w} 0 0 ${h} 0 0 cm /Im Do Q`);
      object(
        `/Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode`,
        image,
      );
    } finally {
      canvas.width = canvas.height = 0;
      pg.cleanup();
    }
  }
  const xref = length;
  write(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (const off of offsets.slice(1))
    write(String(off).padStart(10, '0') + ' 00000 n \n');
  write(
    `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`,
  );
  return new Blob(chunks, { type: 'application/pdf' });
}
