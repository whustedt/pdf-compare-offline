// Summed luminance lets us average a cell in constant time at any scale.
// Render clean pages one at a time, independently of zoom and review overlays.
function areaImage(canvas, size) {
  const { width, height } = canvas;
  const rgba = canvas.getContext('2d').getImageData(0, 0, width, height).data;
  const stride = width + 1;
  const sums = new Uint32Array(stride * (height + 1));
  for (let y = 0, i = 0; y < height; y++) {
    let row = 0;
    for (let x = 1; x <= width; x++, i += 4) {
      row += (77 * rgba[i] + 150 * rgba[i + 1] + 29 * rgba[i + 2]) >> 8;
      const pos = y * stride + x;
      sums[pos + stride] = sums[pos] + row;
    }
  }
  return { sums, width, height, stride, scale: width / size.width };
}

// Each sampled cell stores its four corner offsets and inverse area.
// Keep the layout fixed while sliding it across a page.
function areaGrid(stride, w, h, cols, rows) {
  const grid = new Float64Array(cols * rows * 5);
  for (let i = 0, k = 0; i < rows; i++) {
    const top = Math.round((i * h) / rows),
      bottom = Math.round(((i + 1) * h) / rows);
    for (let j = 0; j < cols; j++) {
      const left = Math.round((j * w) / cols),
        right = Math.round(((j + 1) * w) / cols);
      grid[k++] = top * stride + left;
      grid[k++] = top * stride + right;
      grid[k++] = bottom * stride + left;
      grid[k++] = bottom * stride + right;
      grid[k++] = 1 / ((bottom - top) * (right - left));
    }
  }
  return grid;
}
function areaCell(sums, pos, grid, i) {
  const k = i * 5;
  return (
    (sums[pos + grid[k]] -
      sums[pos + grid[k + 1]] -
      sums[pos + grid[k + 2]] +
      sums[pos + grid[k + 3]]) *
    grid[k + 4]
  );
}

function areaTemplate(image, rect, resolution) {
  const { stride, width, height, sums } = image;
  const x = Math.round(rect.x * width),
    y = Math.round(rect.y * height);
  const w = Math.round((rect.x + rect.w) * width) - x;
  const h = Math.round((rect.y + rect.h) * height) - y;
  if (Math.min(w, h) < 8) return null;
  const dimension = (a, b) =>
    Math.min(
      Math.floor(a * 0.8),
      Math.max(6, Math.round(resolution * Math.sqrt(Math.min(4, a / b)))),
    );
  const cols = dimension(w, h),
    rows = dimension(h, w);
  const grid = areaGrid(stride, w, h, cols, rows);
  const values = Float64Array.from({ length: cols * rows }, (_, i) =>
    areaCell(sums, y * stride + x, grid, i),
  );
  const mean = values.reduce((a, b) => a + b) / values.length;
  const norm = Math.sqrt(values.reduce((acc, v) => acc + (v - mean) ** 2, 0));
  if (norm < 3 * Math.sqrt(values.length)) return null;
  const weights = values.map((v) => (v - mean) / norm);
  const ordered = Array.from(values.keys()).sort(
    (a, b) => values[a] - values[b],
  );
  const dark = ordered.slice(0, 4),
    light = ordered.slice(-4);
  return { w, h, cols, rows, weights, dark, light, scale: image.scale };
}

// Zero-mean normalised correlation tolerates changes in exposure and contrast.
function areaScore(sums, pos, grid, weights) {
  let sum = 0,
    squares = 0,
    dot = 0;
  for (let i = 0; i < weights.length; i++) {
    const value = areaCell(sums, pos, grid, i);
    sum += value;
    squares += value * value;
    dot += weights[i] * value;
  }
  const variance = squares - (sum * sum) / weights.length;
  return variance > 4 * weights.length ? dot / Math.sqrt(variance) : 0;
}

function similarAreas(image, coarse, fine, tolerance) {
  const { width, height, stride, sums } = image;
  const { cols, rows, weights, dark, light } = coarse;
  const threshold = { strict: 0.93, normal: 0.8, loose: 0.67 }[tolerance];
  const range = { strict: 1, normal: 2, loose: 3 }[tolerance];
  const candidates = new Map();
  const ratio = image.scale / coarse.scale;
  for (let level = -range; level <= range; level++) {
    const scale = ratio * (1 + level * 0.05);
    const w = Math.round(coarse.w * scale),
      h = Math.round(coarse.h * scale);
    if (w > width || h > height || w < fine.cols || h < fine.rows) continue;
    const dx = Math.max(1, Math.floor(w / cols / 2)),
      dy = Math.max(1, Math.floor(h / rows / 2));
    const grid = areaGrid(stride, w, h, cols, rows);
    // Include flush right and bottom matches even at fractional strides.
    for (let y = 0; y < height - h + dy; y += dy) {
      const top = Math.min(y, height - h);
      for (let x = 0; x < width - w + dx; x += dx) {
        const left = Math.min(x, width - w);
        const pos = top * stride + left;
        // Reject blank backgrounds before computing an entire correlation.
        let contrast = 0;
        for (let i = 0; i < dark.length; i++)
          contrast +=
            areaCell(sums, pos, grid, light[i]) -
            areaCell(sums, pos, grid, dark[i]);
        if (contrast < 12) continue;
        const score = areaScore(sums, pos, grid, weights);
        if (score < threshold - 0.21) continue;
        // Keep only the best coarse alignment in each small neighbourhood.
        const tile =
          Math.floor((top * 3) / (coarse.h * ratio)) * (3 * width + 1) +
          Math.floor((left * 3) / (coarse.w * ratio));
        if (score > (candidates.get(tile)?.score ?? 0))
          candidates.set(tile, { x: left, y: top, w, h, dx, dy, score });
      }
    }
  }
  const matches = [];
  for (const candidate of candidates.values()) {
    const { x, y, w, h, dx, dy } = candidate;
    const grid = areaGrid(stride, w, h, fine.cols, fine.rows);
    let best;
    for (let j = -2; j <= 2; j++) {
      const top = Math.max(
        0,
        Math.min(height - h, y + Math.round((j * dy) / 2)),
      );
      for (let i = -2; i <= 2; i++) {
        const left = Math.max(
          0,
          Math.min(width - w, x + Math.round((i * dx) / 2)),
        );
        const score = areaScore(sums, top * stride + left, grid, fine.weights);
        if (score >= threshold && (!best || score > best.score))
          best = { x: left, y: top, w, h, score };
      }
    }
    if (best) matches.push(best);
  }
  return matches.sort((a, b) => b.score - a.score);
}

async function findRedactionAreas(doc, selection, tolerance, progress) {
  const canvas = document.createElement('canvas');
  const results = [];
  let coarse, fine;
  for (let i = 0; i < doc.numPages; i++) {
    const page = ((selection.page - 1 + i) % doc.numPages) + 1;
    progress(page);
    const pg = await doc.getPage(page);
    let image;
    try {
      const size = await redactionRaster(pg, canvas, 640000);
      image = areaImage(canvas, size);
    } finally {
      canvas.width = canvas.height = 0;
      pg.cleanup();
    }
    if (i === 0) {
      coarse = areaTemplate(image, selection, 12);
      fine = areaTemplate(image, selection, 24);
      if (!coarse || !fine) return null;
    }
    const { width, height } = image;
    const kept = i === 0 ? [selection] : [];
    for (const { x, y, w, h } of similarAreas(image, coarse, fine, tolerance)) {
      const cx = (x + w / 2) / width,
        cy = (y + h / 2) / height;
      if (
        kept.some(
          (m) =>
            Math.abs(cx - m.x - m.w / 2) < m.w / 2 &&
            Math.abs(cy - m.y - m.h / 2) < m.h / 2,
        )
      )
        continue;
      // Allow for subpixel alignment and slight scale error in scanned copies.
      const padX = Math.ceil(w * 0.025) + 1,
        padY = Math.ceil(h * 0.025) + 1;
      const match = {
        page,
        x: (x - padX) / width,
        y: (y - padY) / height,
        w: (w + 2 * padX) / width,
        h: (h + 2 * padY) / height,
      };
      kept.push(match);
      results.push(match);
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return results;
}
