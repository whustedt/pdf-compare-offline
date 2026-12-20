let sourcePages = [],
  sharedEdges = new Set(),
  pagePairs = [];
const pageOCR = [new Set(), new Set()],
  forced = [new Set(), new Set()];
const edgeKey = (l) => l.edge + '|' + l.text;
function isPageNumber(l, k, pages) {
  const match =
    /^(?:[-–—]\s*)?(?:Seite\s+|S\.\s*)?(\d+)(?:\s*(?:von|\/)\s*(\d+))?\s*[-–—]?$/i.exec(
      l.text,
    );
  if (
    !match ||
    +match[1] !== l.page ||
    (match[2] && +match[2] !== pages[k].length)
  )
    return false;
  return [-1, 1].some((d) =>
    pages[k][l.page - 1 + d]?.some(
      (other) =>
        other.edge === l.edge &&
        other.text === l.text.replace(match[1], String(l.page + d)),
    ),
  );
}
function commonEdges(source) {
  const frequencies = source.map((pages) => {
    const freq = new Map();
    for (const lines of pages)
      for (const key of new Set(
        lines.filter((l) => l.edge && l.text.length < 140).map(edgeKey),
      ))
        freq.set(key, (freq.get(key) || 0) + 1);
    return freq;
  });
  return new Set(
    [...frequencies[0]]
      .filter(
        ([key, count]) =>
          count >= Math.max(3, source[0].length * 0.55) &&
          frequencies[1].get(key) === count,
      )
      .map(([key]) => key),
  );
}
async function readPages() {
  const method = $('method').value;
  docs.forEach((doc, k) => {
    pageOCR[k].clear();
    for (let n = 1; n <= doc.numPages; n++) {
      if (
        method === 'ocr' ||
        forced[k].has(n) ||
        (method === 'auto' && suspicious([raw[k][n - 1]]))
      )
        pageOCR[k].add(n);
    }
  });
  await scanBoth();
  return docs.map((doc, k) =>
    Array.from({ length: doc.numPages }, (_, i) =>
      pageOCR[k].has(i + 1) ? scanCache[k][i] : raw[k][i],
    ),
  );
}
$('resume').onclick = () => analyze();
function showAudit(data) {
  const audit = $('audit');
  const missing = data.some((d) => d.missing.length);
  summary.classList.toggle('warn', missing);
  const excluded = data.map((d) => d.excluded.map((l) => l.text));
  if (excluded.some((a) => a.length)) {
    const box = add(audit, 'details');
    const title = add(box, 'summary', 'Ausgeblendete Randzeilen');
    if (JSON.stringify(excluded[0]) !== JSON.stringify(excluded[1])) {
      title.className = 'warn';
      title.textContent += ' unterscheiden sich – prüfen';
    }
    data.forEach((d, k) =>
      add(
        box,
        'pre',
        d.excluded
          .map((l) => (k ? 'B' : 'A') + ' S. ' + l.page + ' · ' + l.text)
          .join('\n'),
      ),
    );
  }
  const box = add(audit, 'details');
  box.open = missing;
  add(box, 'summary', 'Textquelle und Seiten prüfen');
  const row = add(box, 'div');
  row.className = 'row';
  const sel = add(row, 'select');
  sel.setAttribute('aria-label', 'Seite prüfen');
  let first;
  sourcePages.forEach((pages, k) => {
    const gaps = new Set(data[k].missing);
    pages.forEach((_, i) => {
      const n = i + 1;
      const opt = add(
        sel,
        'option',
        (k ? 'B' : 'A') +
          ' S. ' +
          n +
          ' · ' +
          (pageOCR[k].has(n) ? 'OCR' : 'PDF-Text') +
          (gaps.has(n) ? ' · ohne Text' : ''),
      );
      opt.value = k + ':' + n;
      if (gaps.has(n)) first ??= opt.value;
    });
  });
  if (first) sel.value = first;
  const chosen = () => sel.value.split(':').map(Number);
  add(row, 'button', 'Seitenbild öffnen').onclick = () => {
    const [k, n] = chosen();
    current = null;
    const index = pagePairs.findIndex((pair) => pair[k] === n);
    page = index + 1;
    tab(true);
  };
  add(row, 'button', 'Seite mit OCR neu lesen').onclick = () => {
    const [k, n] = chosen();
    forced[k].add(n);
    delete scanCache[k][n - 1];
    analyze();
  };
  add(row, 'button', 'Einzelne OCR-Auswahl zurücksetzen').onclick = () => {
    forced.forEach((set) => set.clear());
    analyze();
  };
}
function pairName(n) {
  const [a, b] = pagePairs[n - 1];
  return 'A ' + (a || '–') + ' ↔ B ' + (b || '–');
}
// Only unique, unchanged text pages serve as anchors. Keep every unmatched page.
function pairPages(source) {
  const [a, b] = docs.map((d) => d.numPages);
  pagePairs = [];
  let i = 1,
    j = 1;
  function fill(x, y) {
    while (i < x || j < y)
      pagePairs.push([i < x ? i++ : null, j < y ? j++ : null]);
  }
  if ($('alignPages').checked) {
    const [left, right] = source.map((pages) => {
      const map = new Map();
      pages.forEach((lines, k) => {
        const key = lines
          .filter((l) => !l.edge)
          .map((l) => l.text)
          .join(' ')
          .replace(/\s+/g, ' ');
        if (key.length >= 12) map.set(key, map.has(key) ? null : k + 1);
      });
      return map;
    });
    for (const [text, x] of left) {
      const y = right.get(text);
      if (x >= i && y >= j) {
        fill(x, y);
        pagePairs.push([i++, j++]);
      }
    }
  }
  fill(a + 1, b + 1);
  max = pagePairs.length;
  $('total').textContent = '/ ' + max;
  num.max = max;
  page = 1;
  num.value = 1;
}
$('alignPages').onchange = () => {
  pairPages(sourcePages);
  show(1);
};
async function compareText(tokens) {
  const code =
    $('diffLib').textContent +
    '\n' +
    align.toString() +
    '\nonmessage=e=>postMessage(align(...e.data));';
  const url = URL.createObjectURL(
    new Blob([code], { type: 'text/javascript' }),
  );
  let worker;
  try {
    worker = new Worker(url);
    return await new Promise((resolve, reject) => {
      worker.onmessage = (e) => resolve(e.data);
      worker.onerror = reject;
      worker.postMessage([
        ...tokens.map((t) =>
          t.map(({ s, para, first }) => ({ s, para, first })),
        ),
        $('group').checked,
      ]);
    });
  } finally {
    worker?.terminate();
    URL.revokeObjectURL(url);
  }
}
function classify() {
  const moves = new Map();
  changes.forEach((g, i) => {
    const text = streams.map((t, k) =>
      g
        .flatMap((r) => t.slice(r[k * 2], r[k * 2 + 1]).map((z) => z.s))
        .join(' '),
    );
    g.number = text.some((s) => /\d/.test(s));
    if (!text[0] || !text[1]) {
      const key = text[0] || text[1];
      if (key.length < 12) return;
      if (!moves.has(key)) moves.set(key, []);
      moves.get(key).push([g, i, !!text[0]]);
    }
  });
  for (const entries of moves.values()) {
    if (entries.length !== 2 || entries[0][2] === entries[1][2]) continue;
    const [[a, i], [b, j]] = entries;
    a.move = j + 1;
    b.move = i + 1;
  }
}
