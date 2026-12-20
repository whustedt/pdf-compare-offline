let scanCache = [[], []],
  cancelled = false;
$('cancel').onclick = () => {
  cancelled = true;
  say('Stoppe nach den laufenden Seiten …');
};
function suspicious(pages) {
  return pages.some((lines) => {
    const s = lines.map((l) => l.text).join(' ');
    return (
      !s.trim() ||
      /[\uE000-\uF8FF\uFFFD]/u.test(s) ||
      /\p{L}[¸‰ˆ^]\p{L}/u.test(s) ||
      (s.match(/(?![A-Za-zÄÖÜäöüßẞ])\p{L}/gu) || []).length >
        Math.max(4, s.length * 0.035)
    );
  });
}
async function startReader() {
  let worker, url;
  url = URL.createObjectURL(
    new Blob(
      [
        `self.addEventListener('message',({data})=>{if(data.action==='initialize')data.payload.langs='deu'});`,
        bytes('CORE64'),
        '\n;',
        bytes('WORK64'),
      ],
      { type: 'text/javascript' },
    ),
  );
  worker = await Tesseract.createWorker(
    [{ code: 'deu', data: bytes('DEU64') }],
    1,
    {
      workerPath: url,
      workerBlobURL: false,
      cacheMethod: 'none',
      errorHandler: (e) => console.error(e),
    },
  );
  return { worker, url };
}
function boxes(l, c) {
  let offset = 0;
  const line = l.text.trim().normalize('NFKC'),
    list = [];
  for (const w of l.words || []) {
    const text = w.text.trim().normalize('NFKC'),
      start = line.indexOf(text, offset);
    if (start < 0 || !text) continue;
    offset = start + text.length;
    const { x0, y0, x1, y1 } = w.bbox;
    if (x1 > x0 && y1 > y0)
      list.push({
        start,
        end: offset,
        x: x0 / c.width,
        y: y0 / c.height,
        w: (x1 - x0) / c.width,
        h: (y1 - y0) / c.height,
      });
  }
  return list;
}
async function clip(k, t) {
  const box = t.box,
    pg = await docs[k].getPage(t.p),
    v = pg.getViewport({ scale: 1 });
  const scale = t.line
      ? Math.min(4, 2400 / v.width)
      : Math.min(6, 70 / (v.height * box.h), 1500 / (v.width * box.w)),
    viewport = pg.getViewport({ scale });
  const c = document.createElement('canvas'),
    padding = t.line ? 2 : 12;
  c.width = Math.ceil(box.w * viewport.width) + padding * 2;
  c.height = Math.ceil(box.h * viewport.height) + padding * 2;
  await pg.render({
    canvasContext: c.getContext('2d'),
    viewport,
    transform: [
      1,
      0,
      0,
      1,
      padding - box.x * viewport.width,
      padding - box.y * viewport.height,
    ],
  }).promise;
  return c;
}
let proofWorker,
  proofURL,
  proofQueue = Promise.resolve();
const watch = new IntersectionObserver(
  (entries) => {
    for (const en of entries)
      if (en.isIntersecting) {
        const el = en.target;
        watch.unobserve(el);
        proofQueue = proofQueue
          .then(() => el.inspect())
          .catch(() => {
            el.textContent =
              'Wortprüfung nicht verfügbar. Bitte PDF-Seite öffnen.';
          });
      }
  },
  { rootMargin: '150px' },
);
function review(card, g) {
  const [i, x, j, y] = g[0],
    tokens = [streams[0][i], streams[1][j]];
  if (!tokens.every((t) => t?.row?.boxes && Number.isFinite(t.pos))) return;
  const word =
    g.length === 1 &&
    x - i === 1 &&
    y - j === 1 &&
    tokens.every((t) => t.box && t.end === t.p && /^\p{L}{2,}$/u.test(t.s));
  const line = !word;
  if (
    line &&
    g.some((r) =>
      [0, 1].some(
        (k) =>
          r[k * 2 + 1] > r[k * 2] &&
          streams[k][r[k * 2 + 1] - 1]?.row !== tokens[k].row,
      ),
    )
  )
    return;
  if (line && tokens.some((t) => !t.ht)) return;
  const panel = add(card, 'div');
  panel.className = 'proof' + (line ? ' line' : '');
  const status = add(
    panel,
    'strong',
    line
      ? 'Prüfe beide Zeilen im Seitenbild …'
      : 'Prüfe beide Wörter im Seitenbild …',
  );
  const row = add(panel, 'div');
  row.className = 'pair';
  panel.inspect = async () => {
    if (!panel.isConnected) return;
    const images = await Promise.all(
      tokens.map((t, k) =>
        line
          ? clip(k, {
              p: t.p,
              box: { x: 0, y: t.pos - t.ht * 0.58, w: 1, h: t.ht * 1.16 },
              line: true,
            })
          : clip(k, t),
      ),
    );
    if (!panel.isConnected) return;
    const labels = images.map((im, k) => {
      const side = add(row, 'div');
      side.className = 'side';
      add(side, 'small', 'Original ' + (k ? 'B' : 'A'));
      side.append(im);
      return add(side, 'small', 'Zweite Lesung läuft …');
    });
    if (!proofWorker) {
      const engine = await startReader();
      proofWorker = engine.worker;
      proofURL = engine.url;
    }
    await proofWorker.setParameters({
      tessedit_pageseg_mode: line ? '7' : '8',
      user_defined_dpi: '300',
    });
    const readings = [];
    for (const [k, im] of images.entries()) {
      const { data } = await proofWorker.recognize(im);
      const text = data.text.trim().normalize('NFKC');
      readings.push(text);
      labels[k].textContent = 'Zweite Lesung · ' + (text || 'nicht lesbar');
    }
    const identical =
      images[0].width === images[1].width &&
      images[0].height === images[1].height &&
      (() => {
        const [a, b] = images.map(
          (c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data,
        );
        return a.some((v) => v < 140) && a.every((v, i) => v === b[i]);
      })();
    const match = identical || (readings[0] && readings[0] === readings[1]);
    const extra = /^[A-ZÄÖÜ][A-ZÄÖÜ][a-zäöüß]/u;
    const [a, b] = tokens.map((t) => t.s);
    const suspect =
      match ||
      (line && tokens.some((t) => /\$[& ]|[„“]K\b/.test(t.row.text))) ||
      (extra.test(a) && a.slice(1) === b) ||
      (extra.test(b) && b.slice(1) === a);
    status.textContent = identical
      ? 'Möglicher OCR-Fehler · Bildausschnitte sind pixelgleich'
      : match
        ? 'Möglicher OCR-Fehler · zweite Lesungen stimmen überein'
        : line
          ? suspect
            ? 'Möglicher OCR-Fehler · Zeilen prüfen'
            : 'Zeilenvergleich · bitte am Original prüfen'
          : suspect
            ? 'Möglicher OCR-Fehler · Wortanfang prüfen'
            : 'Wortvergleich · bitte am Original prüfen';
    if (suspect) {
      card.querySelector('h3').textContent =
        card.querySelector('h3').textContent.split('·')[0] + '· OCR prüfen';
      panel.classList.add('suspect');
    }
    g.proof =
      status.textContent +
      ' · A: ' +
      (readings[0] || '–') +
      ' · B: ' +
      (readings[1] || '–');
  };
  watch.observe(panel);
}

// Keep the renderer, resolution, language model and segmentation identical in both modes.
async function scanPage(k, n, worker) {
  const p = await docs[k].getPage(n),
    v = p.getViewport({ scale: 1 });
  const viewport = p.getViewport({
    scale: Math.min(
      3,
      Math.sqrt(6000000 / (v.width * v.height)),
      5000 / v.width,
      5000 / v.height,
    ),
  });
  const c = document.createElement('canvas');
  c.width = Math.ceil(viewport.width);
  c.height = Math.ceil(viewport.height);
  await p.render({ canvasContext: c.getContext('2d'), viewport }).promise;
  p.cleanup();
  const { data } = await worker.recognize(c, {}, { text: true, blocks: true });
  const lines = [];
  for (const block of data.blocks || [])
    for (const para of block.paragraphs || [])
      for (const l of para.lines || []) {
        const y = (l.bbox.y0 + l.bbox.y1) / 2 / c.height;
        if (l.text.trim())
          lines.push({
            boxes: boxes(l, c),
            page: n,
            short: l.bbox.x1 / c.width < 0.7,
            pos: y,
            ht: (l.bbox.y1 - l.bbox.y0) / c.height,
            text: l.text.trim().normalize('NFKC'),
            edge: y < 0.105 ? 'top' : y > 0.9 ? 'bottom' : '',
          });
      }
  if (!lines.length && data.text.trim())
    for (const text of data.text.trim().split(/\n+/))
      lines.push({ text, page: n, edge: '' });
  lines.ratio = v.width / v.height;
  scanCache[k][n - 1] = lines;
  c.width = c.height = 0;
}
async function scanBoth() {
  const pending = [0, 1].map((k) =>
    Array.from({ length: docs[k].numPages }, (_, i) => i + 1).filter(
      (n) => pageOCR[k].has(n) && !scanCache[k][n - 1],
    ),
  );
  const total = pending[0].length + pending[1].length;
  if (!total) return scanCache;
  const parallel =
    $('parallel').checked &&
    (navigator.hardwareConcurrency || 2) >= 4 &&
    (!navigator.deviceMemory || navigator.deviceMemory >= 4) &&
    pending.every((a) => a.length);
  const started = performance.now();
  let done = 0;
  $('cancel').hidden = false;
  detail.textContent =
    'Lokale Texterkennung · ' +
    (parallel ? 'zwei parallele Dokumente' : 'ein Dokument nach dem anderen');
  say('Starte Texterkennung …');
  // Each engine handles only one PDF at a time, in ascending page order.
  async function run(k) {
    let engine;
    try {
      if (!pending[k].length || cancelled) return;
      engine = await startReader();
      await engine.worker.setParameters({
        tessedit_pageseg_mode: '3',
        user_defined_dpi: '216',
      });
      for (const n of pending[k]) {
        if (cancelled) return;
        await scanPage(k, n, engine.worker);
        done++;
        if (!cancelled)
          say(
            'Texterkennung · ' +
              done +
              ' von ' +
              total +
              ' Seiten · ' +
              (k ? 'B' : 'A') +
              ' S. ' +
              n +
              ' · noch ca. ' +
              Math.ceil(
                ((performance.now() - started) * (total - done)) / done / 1000,
              ) +
              ' s',
          );
      }
    } finally {
      if (engine) {
        await engine.worker.terminate();
        URL.revokeObjectURL(engine.url);
      }
    }
  }
  try {
    if (parallel) {
      const results = await Promise.allSettled([run(0), run(1)]);
      for (const [k, outcome] of results.entries()) {
        if (cancelled) break;
        if (outcome.status === 'rejected') {
          detail.textContent =
            'Einzelverarbeitung nach einem Fehler beim parallelen Lesen.';
          pending[k] = pending[k].filter((n) => !scanCache[k][n - 1]);
          await run(k);
        }
      }
    } else {
      await run(0);
      await run(1);
    }
    if (cancelled) throw Error('Stopp');
    return scanCache;
  } finally {
    $('cancel').hidden = true;
  }
}
