async function extract(doc, k) {
  const all = [];
  const widths = new Map();
  const metrics = document.createElement('canvas').getContext('2d');
  for (let n = 1; n <= doc.numPages; n++) {
    say('Lese ' + k + ' · Seite ' + n + ' von ' + doc.numPages);
    const p = await doc.getPage(n),
      v = p.getViewport({ scale: 1 }),
      lines = [];
    let line = null;
    const content = await p.getTextContent();
    for (const it of content.items) {
      if (typeof it.str !== 'string') continue;
      const [x, y] = v.convertToViewportPoint(it.transform[4], it.transform[5]),
        h = Math.max(1, it.height);
      if (!line || Math.abs(y - line.y) > h * 0.55) {
        line = {
          y,
          x,
          pos: (y - h * 0.34) / v.height,
          ht: h / v.height,
          text: '',
          runs: [],
          page: n,
          edge:
            y < v.height * 0.105 ? 'top' : y > v.height * 0.9 ? 'bottom' : '',
        };
        lines.push(line);
      } else if (x - line.right > h * 0.17) line.text += ' ';
      const str = it.str.normalize('NFKC').replace(/[\u00ad\u200b]/g, '');
      if (
        str.trim() &&
        it.width > 0 &&
        it.dir === 'ltr' &&
        !v.rotation &&
        Math.abs(it.transform[1]) < 0.01
      ) {
        metrics.font =
          '100px ' + (content.styles[it.fontName]?.fontFamily || 'sans-serif');
        const advances = [0];
        let font = widths.get(metrics.font);
        if (!font) {
          font = new Map();
          widths.set(metrics.font, font);
        }
        for (const letter of str) {
          if (!font.has(letter))
            font.set(letter, metrics.measureText(letter).width);
          if (letter.length === 2) advances.push(advances.at(-1));
          advances.push(advances.at(-1) + font.get(letter));
        }
        if (advances.at(-1) > 0)
          line.runs.push({
            start: line.text.length,
            x: x / v.width,
            width: it.width / v.width,
            advances,
          });
      }
      line.text += str;
      line.right = x + it.width;
      line.short = line.right / v.width < 0.7;
      if (it.hasEOL) line = null;
    }
    for (const l of lines) {
      const offset = l.text.length - l.text.trimStart().length;
      l.text = l.text.trim();
      for (const run of l.runs) run.start -= offset;
    }
    const pageLines = lines.filter((l) => l.text);
    pageLines.ratio = v.width / v.height;
    all.push(pageLines);
    p.cleanup();
  }
  return all;
}
// PDF.js provides run widths, OCR supplies measured word rectangles.
function wordBox(line, match) {
  if (line.boxes)
    return line.boxes.find(
      (b) => match.index >= b.start && match.index < b.end,
    );
  const end = match.index + match[0].length;
  const pieces = [];
  for (const run of line.runs || []) {
    const { start, x, width, advances } = run;
    if (start >= end) break;
    if (start + advances.length - 1 <= match.index) continue;
    const point = (i) =>
      x +
      (width *
        advances[Math.max(0, Math.min(i - start, advances.length - 1))]) /
        advances.at(-1);
    pieces.push([point(match.index), point(end)]);
  }
  if (!pieces.length) return;
  const x = pieces[0][0],
    w = pieces.at(-1)[1] - x;
  if (w > 0 && x >= 0 && x + w <= 1.001)
    return { x, w, y: line.pos - line.ht * 0.55, h: line.ht * 1.1 };
}
function tokenize(pages, documentIndex) {
  const limits = margins[documentIndex];
  const excluded = [];
  const tokens = [];
  let ignored = 0,
    missing = [],
    last = null,
    para = 0;
  pages.forEach((lines, index) => {
    const start = tokens.length;
    for (const l of lines) {
      if (
        $('edges').checked &&
        limits &&
        Number.isFinite(l.pos) &&
        (l.pos < limits[0] / 100 || l.pos > 1 - limits[1] / 100)
      ) {
        excluded.push(l);
        ignored++;
        continue;
      }
      if (
        $('edges').checked &&
        !limits &&
        l.edge &&
        (isPageNumber(l, documentIndex, sourcePages) ||
          sharedEdges.has(edgeKey(l)))
      ) {
        excluded.push(l);
        ignored++;
        continue;
      }
      const numbered =
        /^(?:§+\s*\d|\([a-zA-Z0-9]{1,5}\)\s*|(?:\d+(?:\.\d+)*[.)]|[a-z]\)|[•▪])\s+)/u.test(
          l.text,
        );
      const gap =
        last && l.page === last.page
          ? (l.pos - last.pos) / Math.max(l.ht || 0.015, last.ht || 0.015)
          : 0;
      const sentence = last && /[.!?][“”»)]?$/u.test(last.text);
      const newPara =
        !last ||
        numbered ||
        gap > 2.15 ||
        (sentence && (gap > 1.65 || l.page !== last.page || last.short));
      if (newPara) para++;
      let first = true;
      for (const m of l.text.matchAll(/[\p{L}\p{M}]+|\p{N}+|[^\s]/gu)) {
        const s = m[0],
          prev = tokens.at(-1),
          word = tokens.at(-2);
        if (
          first &&
          !numbered &&
          $('join').checked &&
          last &&
          /[\p{L}][-‐]$/u.test(last.text) &&
          /^\p{Ll}/u.test(s) &&
          word &&
          prev
        ) {
          tokens.pop();
          word.s += s;
          word.end = l.page;
          word.lastPos = l.pos;
          word.lastHt = l.ht;
          word.lastBox = wordBox(l, m);
        } else
          tokens.push({
            s,
            offset: m.index,
            row: l,
            box: wordBox(l, m),
            para,
            pos: l.pos,
            ht: l.ht,
            p: l.page,
            end: l.page,
            space: first || /\s/.test(l.text[m.index - 1] || ''),
            first,
          });
        first = false;
      }
      last = l;
    }
    if (tokens.length === start) missing.push(index + 1);
  });
  return { tokens, ignored, missing, excluded };
}
function align(a, b, grouped) {
  const A = a.map((t) => t.s),
    B = b.map((t) => t.s),
    out = [];
  function chunk(i, x, j, y, depth) {
    while (i < x && j < y && A[i] === B[j]) {
      i++;
      j++;
    }
    while (i < x && j < y && A[x - 1] === B[y - 1]) {
      x--;
      y--;
    }
    if (i === x || j === y) {
      if (i !== x || j !== y) out.push([i, x, j, y]);
      return;
    }
    const parts = Diff.diffArrays(A.slice(i, x), B.slice(j, y), {
      maxEditLength: 1200,
      timeout: 650,
    });
    if (!parts) {
      let best = null,
        score = Infinity;
      if (depth < 15) {
        const map = new Map();
        for (let q = j; q <= y - 6; q++) {
          const key = B.slice(q, q + 6).join(' ');
          map.set(key, map.has(key) ? -1 : q);
        }
        for (let p = i; p <= x - 6; p++) {
          const q = map.get(A.slice(p, p + 6).join(' '));
          if (q >= 0) {
            const d =
              Math.abs((p - i) / (x - i) - 0.5) +
              Math.abs((q - j) / (y - j) - 0.5);
            if (d < score) {
              score = d;
              best = [p, q];
            }
          }
        }
      }
      if (!best) {
        out.push([i, x, j, y]);
        return;
      }
      const [p, q] = best;
      chunk(i, p, j, q, depth + 1);
      chunk(p + 6, x, q + 6, y, depth + 1);
      return;
    }
    let start = null;
    for (const part of parts) {
      if (part.added || part.removed) {
        start ??= [i, j];
        if (part.added) j += part.count;
        else i += part.count;
      } else {
        if (start) out.push([start[0], i, start[1], j]);
        start = null;
        i += part.count;
        j += part.count;
      }
    }
    if (start) out.push([start[0], i, start[1], j]);
  }
  // Give unique numeric values with units precedence over moved common phrases.
  function values(t) {
    const map = new Map();
    for (let n = 0; n < t.length; n++) {
      if (
        !/^\d+$/.test(t[n]) ||
        (n > 1 &&
          /^[.,]$/.test(t[n - 1]) &&
          /^\d+$/.test(t[n - 2]) &&
          !t[n].space)
      )
        continue;
      let e = n + 1;
      while (/^[.,]$/.test(t[e]) && /^\d+$/.test(t[e + 1])) e += 2;
      if (
        !/^(?:ct|Cent|Euro|EUR|€|%|kWh|MWh|kW|MW|ha|m²|kg|Jahre|Monate)$/i.test(
          t[e],
        )
      )
        continue;
      e++;
      if (t[e] === '/' && /^[a-zA-Z]+$/.test(t[e + 1])) e += 2;
      const key = t.slice(n, e).join(' ');
      map.set(key, map.has(key) ? null : [n, e]);
      n = e - 1;
    }
    return map;
  }
  const va = values(A),
    vb = values(B);
  let ax = 0,
    bx = 0;
  for (const [key, u] of va) {
    const v = vb.get(key);
    if (!u || !v || v[0] < bx || Math.abs(u[0] - ax - (v[0] - bx)) > 180)
      continue;
    chunk(ax, u[0], bx, v[0], 0);
    ax = u[1];
    bx = v[1];
  }
  chunk(ax, a.length, bx, b.length, 0);

  // Prefer the start of a line when the same prefix can belong to either paragraph.
  let floorA = 0,
    floorB = 0;
  for (const r of out) {
    const [i, x, j, y] = r;
    if (i === x || j === y) {
      for (let d = 1; d <= Math.min(i - floorA, j - floorB, 32); d++) {
        if (A[x - d] !== B[y - d]) break;
        if ((a[i - d].first && b[j - d].first) || A[i - d] === '§') {
          for (let k = 0; k < 4; k++) r[k] -= d;
          break;
        }
      }
    }
    floorA = r[1];
    floorB = r[3];
  }
  const groups = [];
  function same(t, from, to) {
    const start = Math.max(0, from - 1),
      end = Math.min(t.length - 1, to);
    return t[start].para === t[end].para;
  }
  for (const r of out) {
    const g = groups.at(-1),
      prev = g?.at(-1);
    if (prev && grouped && same(a, prev[1], r[0]) && same(b, prev[3], r[2]))
      g.push(r);
    else groups.push([r]);
  }
  return groups;
}
function describe(t, group, k) {
  const str = (s, e) =>
    t
      .slice(s, e)
      .map((z) => (z.space ? ' ' : '') + z.s)
      .join('');
  const i = group[0][k],
    j = group.at(-1)[k + 1];
  const spans = [],
    edits = group.filter((r) => r[k] !== r[k + 1]);
  let cursor = i;
  for (const r of group) {
    const x = r[k],
      y = r[k + 1];
    if (cursor < x) spans.push({ text: str(cursor, x) });
    if (x < y) spans.push({ text: str(x, y), changed: true });
    else if (group.length === 1) spans.push({ text: ' ▏', changed: true });
    cursor = y;
  }
  const start = edits[0]?.[k] ?? i;
  const before =
    !edits.length &&
    start > 0 &&
    (!t[start] || t[start - 1].end !== t[start].p);
  const a = before ? t[start - 1] : t[start],
    p = before ? a.end : a.p,
    end = edits.length ? t[edits.at(-1)[k + 1] - 1].end : p;
  const box = before ? (a.lastBox ?? a.box) : a.box;
  const anchor = {
    x: box ? box.x + box.w / 2 : 0.5,
    p,
    pos: before ? (a.lastPos ?? a.pos) : a.pos,
    ht: before ? (a.lastHt ?? a.ht) : a.ht,
  };
  let left = Math.max(0, i - 16),
    right = Math.min(t.length, j + 16);
  if ($('group').checked && edits.length) {
    left = i;
    right = j;
    while (left > 0 && i - left < 100 && t[left - 1].para === t[i]?.para)
      left--;
    while (
      right < t.length &&
      right - j < 100 &&
      t[right].para === t[j - 1]?.para
    )
      right++;
    if (
      left === i &&
      right === j &&
      !group.some((r) => r[k] === r[k + 1]) &&
      group.length === 1
    ) {
      left = Math.max(0, i - 12);
      right = Math.min(t.length, j + 12);
    }
  }
  const prior = changes[group.index - 1]?.at(-1),
    after = changes[group.index + 1]?.[0];
  if (prior) left = Math.max(left, prior[k + 1]);
  if (after) right = Math.min(right, after[k]);
  return {
    anchor,
    empty: !edits.length,
    page: 'S. ' + p + (end === p ? '' : '–' + end),
    left: (left ? '… ' : '') + str(left, i).trimStart(),
    spans,
    right: str(j, right) + (right < t.length ? ' …' : ''),
  };
}
function item(group) {
  const sides = [
    describe(streams[0], group, 0),
    describe(streams[1], group, 2),
  ];
  return {
    type: group.move
      ? 'Verschoben'
      : sides[0].empty
        ? 'Eingefügt'
        : sides[1].empty
          ? 'Entfernt'
          : 'Geändert',
    sides,
  };
}
