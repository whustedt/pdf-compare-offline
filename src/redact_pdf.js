// The same bounded raster and coordinate system are used for review and export.
// Only the visible page is rendered. In particular, omit widget appearances.
async function redactionRaster(pg, canvas, pixelLimit = 6000000) {
  const size = pg.getViewport({ scale: 1 });
  const scale = Math.min(
    3,
    5000 / Math.max(size.width, size.height),
    Math.sqrt(pixelLimit / (size.width * size.height)),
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
  // A negative fill offset is interpreted relative to the end of the strip.
  // Intersect before rounding so even fractional empty rectangles stay empty.
  const masks = [];
  for (const { x, y, w, h } of marks) {
    const left = Math.max(0, x),
      right = Math.min(1, x + w);
    const top = Math.max(0, y),
      bottom = Math.min(1, y + h);
    if (left < right && top < bottom)
      masks.push({
        left: Math.floor(left * width),
        right: Math.ceil(right * width),
        top: Math.floor(top * height),
        bottom: Math.ceil(bottom * height),
      });
  }
  let row = 0;
  const pixels = new ReadableStream({
    pull(controller) {
      const rows = Math.min(96, height - row);
      const strip = ctx.getImageData(0, row, width, rows);
      const rgba = strip.data;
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
          // Erase the same pixels to white on the OCR input. A black bar
          // can otherwise merge with the last word of the salutation.
          rgba.fill(255, 4 * (start + left), 4 * (start + right));
        }
      }
      ctx.putImageData(strip, 0, row);
      controller.enqueue(rgb);
      row += rows;
      if (row === height) controller.close();
    },
  });
  return new Response(
    pixels.pipeThrough(new CompressionStream('deflate')),
  ).blob();
}

// The export worker has never seen the input document. Run it only after
// cleanPixels has overwritten every marked sample on the canvas itself.
async function searchableLayer(worker, canvas, masks, width, height) {
  const words = await redactionOCR(worker, canvas, false);
  const metrics = document.createElement('canvas').getContext('2d');
  metrics.font = '100px Arial, sans-serif';
  let content = '\nBT 3 Tr /OCR 1 Tf\n';
  const hex = (code, n) => code.toString(16).padStart(n, '0');
  const extra = '€\u0000‚ƒ„…†‡ˆ‰Š‹Œ\u0000Ž\u0000\u0000‘’“”•–—˜™š›œ\u0000žŸ';
  for (const { text, x, y, w, h } of words) {
    if (
      w <= 0 ||
      h <= 0 ||
      masks.some(
        (m) => x < m.x + m.w && x + w > m.x && y < m.y + m.h && y + h > m.y,
      )
    )
      continue;
    const advance = metrics.measureText(text).width;
    if (!advance) continue;
    // Standard Helvetica with WinAnsi plus Unicode ActualText for readers
    // that support it. Hex strings keep arbitrary OCR output out of PDF syntax.
    let encoded = '',
      unicode = 'feff';
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      unicode += hex(code, 4);
      const alt = extra.indexOf(text[i]);
      encoded += hex(
        (code >= 32 && code <= 126) || (code >= 160 && code <= 255)
          ? code
          : alt >= 0
            ? 128 + alt
            : 63,
        2,
      );
    }
    const sx = (100 * w * width) / advance,
      sy = h * height;
    content += '/Span << /ActualText <' + unicode + '> >> BDC\n';
    content +=
      [sx, 0, 0, sy, x * width, (1 - y - h) * height]
        .map((n) => n.toFixed(4))
        .join(' ') +
      ' Tm <' +
      encoded +
      '> Tj\nEMC\n';
  }
  return content + 'ET\n';
}

async function redactedPdf(doc, marks, progress, worker) {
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
  const font = worker
    ? '/Font << /OCR ' + (doc.numPages * 3 + 3) + ' 0 R >>'
    : '';
  const canvas = document.createElement('canvas');
  for (let n = 1; n <= doc.numPages; n++) {
    progress(n);
    const pg = await doc.getPage(n);
    try {
      const size = await redactionRaster(pg, canvas);
      const w = size.width.toFixed(4),
        h = size.height.toFixed(4);
      const masks = marks.get(n) || [];
      const image = await cleanPixels(canvas, masks);
      const text = worker
        ? await searchableLayer(worker, canvas, masks, size.width, size.height)
        : '';
      object(
        `/Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << ${font} /XObject << /Im ${3 * n + 2} 0 R >> >> /Contents ${3 * n + 1} 0 R`,
      );
      object('', `q ${w} 0 0 ${h} 0 0 cm /Im Do Q${text}`);
      object(
        `/Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode`,
        image,
      );
    } finally {
      canvas.width = canvas.height = 0;
      pg.cleanup();
    }
  }
  if (worker)
    object(
      '/Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding',
    );
  const xref = length;
  write(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (const off of offsets.slice(1))
    write(String(off).padStart(10, '0') + ' 00000 n \n');
  write(
    `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`,
  );
  return new Blob(chunks, { type: 'application/pdf' });
}
