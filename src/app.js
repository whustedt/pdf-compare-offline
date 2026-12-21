const $ = (id) => document.getElementById(id),
  msg = (s) => ($('msg').textContent = s);
$('help').onclick = () => $('info').showModal();
function bytes(s) {
  if (typeof Uint8Array.fromBase64 === 'function')
    return Uint8Array.fromBase64(s);
  const raw = atob(s),
    out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
const moduleURL = (s) =>
  URL.createObjectURL(new Blob([bytes(s)], { type: 'text/javascript' }));
const assets = ASSETS;
class DataFactory {
  async fetch({ filename }) {
    return bytes(assets[filename]);
  }
}
let pdf;
try {
  pdf = await import(moduleURL('LIBMAIN'));
  pdf.GlobalWorkerOptions.workerSrc = moduleURL('LIBWORK');
  msg('Bereit für zwei PDFs');
} catch (e) {
  msg('Bitte in einer aktuellen Version von Chrome öffnen.');
  throw e;
}
const labels = [...document.querySelectorAll('.file')],
  docs = [null, null],
  tasks = [null, null],
  sheet = $('sheet'),
  stage = $('stage'),
  num = $('num'),
  tol = $('tol'),
  zoom = $('zoom');
let page = 1,
  max = 0,
  mode = 0,
  busy = false,
  current = null,
  stopSearch = false;
function lock(b) {
  busy = b;
  $('audit').inert = $('settings').inert = b;
  $('manage').inert = $('savePanel').inert = b;
  $('cards').inert = b;
  for (const el of document.querySelectorAll(
    '#bar select,#bar input,#bar button:not(#export)',
  ))
    el.disabled = b;
  document
    .querySelectorAll('nav button,nav input,nav select,.file input')
    .forEach((el) => (el.disabled = b || (!max && el.type !== 'file')));
  $('prev').disabled = b || page <= 1;
  $('next').disabled = b || page >= max;
  $('save').disabled = b || !current;
}
const visual = $('graphic'),
  results = $('results'),
  summary = $('summary'),
  detail = $('detail'),
  cards = $('cards');
let raw = [null, null],
  changes = [],
  shown = 0,
  streams = [],
  names = ['', ''];
const say = (s) => {
  summary.textContent =
    summary.classList.contains('warn') &&
    !s.startsWith('Vergleich unvollständig')
      ? 'Vergleich unvollständig · ' + s
      : s;
};
function tab(image) {
  visual.hidden = !image;
  results.hidden = image;
  $('content').classList.toggle('active', !image);
  $('visual').classList.toggle('active', image);
  $('options').hidden = image;
  if (image) setPanel('options', false);
  if (image && max && !current && !busy) show(page);
  if (image) resize();
}
function setPanel(id, open) {
  const button = $(id);
  $(button.getAttribute('aria-controls')).hidden = !open;
  button.setAttribute('aria-expanded', String(open));
}
for (const id of ['options', 'saveMenu', 'filters']) {
  $(id).onclick = () => {
    const open = $(id).getAttribute('aria-expanded') !== 'true';
    if (id !== 'filters')
      setPanel(id === 'options' ? 'saveMenu' : 'options', false);
    setPanel(id, open);
  };
}
$('content').onclick = () => tab(false);
$('visual').onclick = () => tab(true);
function reset() {
  $('audit').replaceChildren();
  setPanel('saveMenu', false);
  $('saveMenu').hidden = true;
  $('autosave').disabled = $('recover').disabled = $('forget').disabled = true;
  summary.classList.remove('warn');
  $('resume').hidden = true;
  current = null;
  streams = [];
  sourcePages = [[], []];
  sharedEdges.clear();
  sheet.width = sheet.height = 0;
  selectedIndex = 0;
  identical.clear();
  clearPreload();

  $('manage').hidden = true;
  watch.disconnect();
  proofQueue = proofQueue
    .then(async () => {
      if (proofWorker) {
        const worker = proofWorker;
        proofWorker = null;
        URL.revokeObjectURL(proofURL);
        await worker.terminate();
      }
    })
    .catch(() => {});
  cards.replaceChildren();
  changes = [];
  shown = 0;
  $('more').hidden = true;
  $('export').disabled = true;
  detail.textContent = '';
}
function add(parent, tag, s = '') {
  const el = document.createElement(tag);
  el.textContent = s;
  parent.append(el);
  return el;
}
function more(until = shown + 40) {
  const limit = Math.min(until, changes.length);
  for (; shown < limit; shown++) {
    const { type, sides } = item(changes[shown]),
      card = add(cards, 'article');
    const g = changes[shown];
    card.group = g;
    const header = add(card, 'div');
    header.className = 'cardHead';
    add(header, 'h3', String(shown + 1).padStart(2, '0') + '   ·   ' + type);
    const meta = add(header, 'span');
    meta.className = 'meta';
    const ignore = add(header, 'button', 'Ignorieren');
    ignore.className = 'ignore';
    ignore.onclick = () => toggleGroup(g);
    const pair = add(card, 'div');
    pair.className = 'pair';
    sides.forEach(({ page, left, spans, right }, k) => {
      const side = add(pair, 'div');
      side.className = 'side';
      const btn = add(side, 'button', (k ? 'B' : 'A') + ' · ' + page + ' ↗');
      const changeNumber = shown + 1;
      btn.onclick = () => openSource(sides, changeNumber);
      const para = add(side, 'p', left);
      for (const part of spans) {
        if (part.changed)
          add(para, 'mark', part.text).className = /\d/.test(part.text)
            ? 'number'
            : '';
        else para.append(part.text);
      }
      para.append(right);
    });
    review(card, changes[shown]);
  }
  $('more').hidden = shown >= changes.length;
  refresh();
}
const ignored = new Set();
function keyFor(g) {
  return JSON.stringify(
    g.map((r) =>
      [0, 2].map((k) => {
        const t = streams[k / 2],
          i = r[k],
          j = r[k + 1],
          a = t[i] || t.at(-1);
        return [a.p, a.pos, a.offset, t.slice(i, j).map((z) => z.s)];
      }),
    ),
  );
}
function updateMeta(el) {
  const g = el.group;
  el.querySelector('.meta').textContent = [
    stars.has(g.key) ? '★' : '',
    state(g),
    ...g.hints,
    g.move ? '↔ ' + g.move : '',
    notes.get(g.key),
  ]
    .filter(Boolean)
    .join(' · ');
}
function refresh() {
  updateOverview();
  const done = changes.length - changes.filter(isOpen).length;
  $('progress').max = changes.length || 1;
  $('progress').value = done;
  $('done').textContent = done + ' von ' + changes.length + ' geprüft';
  const count = changes.filter((g) => ignored.has(g.key)).length;
  const filtered =
    ['search', 'kind', 'risk', 'statusFilter'].some((id) => $(id).value) ||
    $('stars').checked ||
    $('showIgnored').checked;
  $('filters').textContent = filtered
    ? 'Filter · ' + ($('overview').options.length - 1) + ' Treffer'
    : 'Filtern & suchen';
  $('manage').hidden = !changes.length;
  $('showCount').textContent = 'Ignorierte anzeigen (' + count + ')';
  $('restore').disabled = !count;
  if (changes.length)
    say(
      changes.filter(isOpen).length +
        ' von ' +
        changes.length +
        (changes.length === 1
          ? ' Änderungsblock offen'
          : ' Änderungsblöcken offen'),
    );
  for (const el of cards.children) {
    const skip = ignored.has(el.group.key);
    el.classList.toggle('ignored', skip);
    el.hidden = !visibleGroup(el.group);
    updateMeta(el);
    el.querySelector('.ignore').textContent = skip
      ? 'Wiederherstellen'
      : 'Ignorieren';
  }
}
$('showIgnored').onchange = refresh;
$('restore').onclick = () => {
  remember();
  ignored.clear();
  refresh();
};
function toggleGroup(g) {
  remember();
  if (ignored.has(g.key)) ignored.delete(g.key);
  else ignored.add(g.key);
  refresh();
  if (!cards.querySelector('article:not([hidden])') && shown < changes.length)
    more();
}
let selectedIndex = 0;
function paintPanel(p) {
  const { c, original, k, n } = p;
  if (!original || c.hidden) return;
  const ctx = c.getContext('2d');
  ctx.drawImage(original, 0, 0);
  const rows = new Map(),
    all = $('allMarks').checked;
  function line(pos, ht, current, gap, box) {
    if (!Number.isFinite(pos)) return;
    const id = [Math.round(pos * c.height), box?.x, box?.w].join(':');
    const old = rows.get(id);
    if (
      !old ||
      (current && !old.current) ||
      (old.gap && !gap && current === old.current)
    )
      rows.set(id, { pos, ht, current, gap, box });
  }
  for (const g of changes) {
    const current = g.index === selectedIndex;
    if (!current && (!all || !isOpen(g))) continue;
    visitRows(
      g,
      k,
      (page, pos, ht, gap, box) => {
        if (page === n) line(pos, ht, current, gap, box);
      },
      n,
    );
  }
  for (const { pos, ht, current, gap, box } of rows.values()) {
    const height = Math.max(14, (ht || 0.018) * c.height * 1.25),
      top = pos * c.height - height / 2;
    ctx.fillStyle = gap ? '#3766ff' : k ? '#00ab78' : '#ee245b';
    ctx.globalAlpha = current ? 0.24 : 0.13;
    ctx.fillRect(
      box ? box.x * c.width : 0,
      top,
      box ? box.w * c.width : c.width,
      height,
    );
    ctx.globalAlpha = 1;
    if (current) ctx.fillRect(0, top, Math.max(6, c.width * 0.006), height);
  }
}
$('allMarks').onchange = () => panels.forEach(paintPanel);

let previewId = 0;
$('source').addEventListener('click', (e) => {
  if (e.target === $('source')) $('source').close();
});
$('source').addEventListener('close', () => {
  previewId++;
});
let margins = [null, null],
  draftMargins,
  sampleId = 0;
const bounds = $('bounds'),
  sample = $('sample'),
  which = $('which'),
  frame = $('frame'),
  ex = $('example');
function fitSample() {
  const box = $('paper'),
    ratio = Math.min(
      (box.clientWidth - 32) / ex.width,
      (box.clientHeight - 32) / ex.height,
    );
  frame.style.width = ex.width * ratio + 'px';
  frame.style.height = ex.height * ratio + 'px';
}
new ResizeObserver(fitSample).observe($('paper'));
function paint() {
  for (const [slider, out, zone] of [
    ['upper', 'tv', 'north'],
    ['lower', 'bv', 'south'],
  ]) {
    const value = +$(slider).value;
    $(out).textContent =
      value.toLocaleString('de-DE', { minimumFractionDigits: 1 }) + ' %';
    $(zone).style.height = value + '%';
  }
}
for (const [zone, key] of [
  ['north', 'upper'],
  ['south', 'lower'],
]) {
  $(key).oninput = setManualMargins;
  const grip = $(zone).firstElementChild;
  function move(e) {
    const r = frame.getBoundingClientRect(),
      v = (e.clientY - r.top) / r.height;
    $(key).value = (zone === 'north' ? v : 1 - v) * 100;
    setManualMargins();
  }
  grip.onpointerdown = (e) => {
    grip.setPointerCapture(e.pointerId);
    move(e);
  };
  grip.onpointermove = (e) => {
    if (grip.hasPointerCapture(e.pointerId)) move(e);
  };
}
async function renderSample() {
  const doc = docs[+which.value],
    id = ++sampleId;
  const n = Math.min(doc.numPages, Math.max(1, Math.round(+sample.value) || 1));
  sample.value = n;
  sample.max = doc.numPages;
  $('of').textContent = '/ ' + doc.numPages;
  $('back').disabled = n === 1;
  $('forward').disabled = n === doc.numPages;
  frame.style.visibility = 'hidden';
  $('notice').textContent = 'Lade Seite …';
  try {
    const pg = await doc.getPage(n),
      v = pg.getViewport({ scale: 1 }),
      viewport = pg.getViewport({
        scale: Math.min(1400 / v.width, 2000 / v.height),
      });
    const c = document.createElement('canvas');
    c.width = viewport.width;
    c.height = viewport.height;
    await pg.render({ canvasContext: c.getContext('2d'), viewport }).promise;
    if (id !== sampleId) return;
    ex.width = c.width;
    ex.height = c.height;
    ex.getContext('2d').drawImage(c, 0, 0);
    fitSample();
    frame.style.visibility = 'visible';
    $('notice').textContent = '';
  } catch {
    if (id === sampleId) $('notice').textContent = 'Seite nicht darstellbar.';
  }
}
$('back').onclick = () => {
  sample.stepDown();
  renderSample();
};
$('forward').onclick = () => {
  sample.stepUp();
  renderSample();
};
function setManualMargins() {
  draftMargins[which.value] = [+$('upper').value, +$('lower').value];
  $('auto').checked = false;
  paint();
}
function showMargins() {
  const values = draftMargins[which.value];
  $('auto').checked = !values;
  $('upper').value = values?.[0] ?? 10.5;
  $('lower').value = values?.[1] ?? 10;
  paint();
}
$('auto').onchange = () => {
  if ($('auto').checked) draftMargins[which.value] = null;
  else setManualMargins();
};
sample.onchange = renderSample;
which.onchange = () => {
  showMargins();
  renderSample();
};
$('edit').onclick = () => {
  if (!docs.some(Boolean)) {
    say('Bitte zuerst mindestens eine PDF auswählen.');
    return;
  }
  for (let i = 0; i < 2; i++) which.options[i].disabled = !docs[i];
  if (!docs[+which.value]) which.value = docs[0] ? '0' : '1';
  draftMargins = margins.slice();
  showMargins();
  bounds.showModal();
  renderSample();
};
$('dismiss').onclick = () => bounds.close();
function updateMarginLabel() {
  $('edgeLabel').textContent = margins.some(Boolean)
    ? margins
        .map(
          (values, i) =>
            (i ? 'B: ' : 'A: ') +
            (values
              ? 'oben ' + values[0] + ' %, unten ' + values[1] + ' %'
              : 'automatisch'),
        )
        .join(' · ')
    : 'Rand automatisch filtern';
}
$('apply').onclick = () => {
  margins = draftMargins;
  $('edges').checked = true;
  updateMarginLabel();
  bounds.close();
  if (max) analyze();
};
async function analyze() {
  flushBackup();
  reset();
  lock(true);
  cancelled = false;
  let useOCR = $('method').value === 'ocr';
  try {
    if (!useOCR) {
      for (let k = 0; k < 2; k++)
        raw[k] ??= await extract(docs[k], k ? 'B' : 'A');
    }
    if (useOCR) raw = [null, null];
    if ($('method').value === 'pdf')
      scanCache.forEach((cache, k) =>
        cache.forEach((_, n) => {
          if (!forced[k].has(n + 1)) delete cache[n];
        }),
      );
    const source = await readPages();
    useOCR = pageOCR.some((set) => set.size);
    sourcePages = source;
    sharedEdges = commonEdges(source);
    pairPages(source);
    say('Vergleiche Text …');
    await new Promise((r) => setTimeout(r, 10));
    const data = source.map(tokenize);
    streams = data.map((d) => d.tokens);
    const gaps = data
      .map((d, k) =>
        d.missing.length ? (k ? 'B' : 'A') + ' S. ' + d.missing.join(', ') : '',
      )
      .filter(Boolean);
    showAudit(data);
    if (streams.some((t) => !t.length)) {
      say('Vergleich unvollständig · Zu wenig auslesbarer Text');
      detail.textContent =
        'Prüfe Textquelle und Bildqualität. Unter „Seitenbild“ kannst du die PDFs grafisch prüfen. Prüfe auch den Kopfzeilenfilter.';
      return;
    }
    changes = await compareText(streams);
    classify();
    changes.forEach((g, index) => {
      g.key = keyFor(g);
      g.index = index;
      prepareReview(g);
    });
    say(
      changes.length
        ? changes.length +
            (changes.length === 1 ? ' Änderungsblock' : ' Änderungsblöcke')
        : 'Keine Unterschiede im ausgelesenen Text',
    );
    detail.textContent =
      (useOCR && pageOCR.some((pages, k) => pages.size < docs[k].numPages)
        ? 'PDF-Text und OCR · Bitte am Original prüfen. '
        : useOCR
          ? 'OCR · Einzelne Wörter und Zeilen werden beim Scrollen erneut gelesen. Bitte am Original prüfen. '
          : raw.some(suspicious)
            ? 'Auffällige PDF-Zeichen. Bitte „Bild lesen“ auswählen. '
            : 'PDF-Text · ') +
      (gaps.length
        ? 'Achtung, ohne auswertbaren Text: ' + gaps.join(' · ') + '. '
        : '') +
      'Rot zeigt den alten Wortlaut, Grün den neuen.' +
      (data[0].ignored + data[1].ignored
        ? ' ' +
          (data[0].ignored + data[1].ignored) +
          ' Randzeilen ausgeblendet.'
        : '');
    more();
    $('export').disabled = false;
    backupControls();
    scheduleBackup();
  } catch (e) {
    if (!cancelled) console.error(e);
    detail.textContent = '';
    $('resume').hidden = !cancelled;
    say(
      cancelled
        ? 'Gestoppt. OCR kann fortgesetzt werden.'
        : 'Vergleich fehlgeschlagen. Andere Textquelle wählen oder in aktuellem Chrome öffnen.',
    );
  } finally {
    $('saveMenu').hidden = !max;
    $('reports').hidden = !changes.length;
    lock(false);
  }
}
for (const id of ['join', 'edges', 'method', 'group'])
  $(id).onchange = () => {
    if (max) analyze();
  };
$('export').onclick = () => {
  const lines = [
    'APP_DISPLAY_NAME',
    'A: ' + names[0],
    'B: ' + names[1],
    summary.textContent,
    detail.textContent,
    'Die zweite Lesung ist nur bei bereits geprüften Wörtern und Zeilen enthalten.',
    $('edges').checked ? $('edgeLabel').textContent : 'Ohne Randfilter',
    'Silbentrennung glätten: ' + ($('join').checked ? 'ja' : 'nein'),
    'Markierung: [[abweichender Wortlaut]]',
  ];
  changes.forEach((r, n) => {
    if (ignored.has(r.key)) return;
    const { type, sides } = item(r);
    lines.push(
      '',
      n + 1 + '. ' + (r.proof?.startsWith('Möglicher') ? 'OCR prüfen' : type),
      state(r),
      notes.get(r.key) || '',
      ...(r.proof ? [r.proof] : []),
      ...sides.map(
        (s, k) =>
          (k ? 'B' : 'A') +
          ' ' +
          s.page +
          '  ' +
          s.left +
          s.spans
            .map((part) => (part.changed ? '[[' + part.text + ']]' : part.text))
            .join('') +
          s.right,
      ),
    );
  });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(
    new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }),
  );
  a.download = 'Textvergleich.txt';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
};

lock(false);
let queue = Promise.resolve();
function load(files, i) {
  const list = [...files];
  queue = queue.then(() => openFiles(list, i));
}
function openLocalPdf(data, name, onPassword) {
  const task = pdf.getDocument({
    data,
    BinaryDataFactory: DataFactory,
    useWorkerFetch: false,
    isEvalSupported: false,
  });
  task.onPassword = (send, reason) => {
    onPassword?.();
    const pw = prompt(
      (reason === 2 ? 'Passwort falsch. ' : '') + 'Passwort für ' + name,
    );
    if (pw === null) send(new Error('Abbruch'));
    else send(pw);
  };
  return task;
}
async function openFiles(files, i) {
  if (busy || !files.length) return;
  flushBackup();
  lock(true);
  reset();
  tab(false);
  current = null;
  sheet.hidden = true;
  $('empty').hidden = false;
  let phase;
  try {
    for (const f of [...files].slice(0, 2 - i)) {
      msg('Öffne PDF ' + (i ? 'B' : 'A') + ' …');
      say('Öffne PDF …');
      phase = 'Datei konnte nicht gelesen werden.';
      const data = await f.arrayBuffer();
      phase = 'Prüfsumme konnte nicht berechnet werden.';
      const id = await fingerprint(data);
      phase = 'PDF-Verarbeitung im Browser fehlgeschlagen.';
      const task = openLocalPdf(data, f.name, () => {
        phase = 'Passworteingabe abgebrochen oder Passwort ungültig.';
      });
      const d = await task.promise.catch(async (error) => {
        await task.destroy().catch(() => {});
        throw error;
      });
      tasks[i]?.destroy().catch(() => {});
      tasks[i] = task;
      clearProject();
      fileIds[i] = id;
      forced[i].clear();
      $('showIgnored').checked = false;
      scanCache[i] = [];
      raw[i] = null;
      margins[i] = null;
      updateMarginLabel();
      names[i] = f.name;
      docs[i] = d;
      labels[i].querySelector('span').textContent = f.name;
      labels[i].title = f.name;
      labels[i].querySelector('small').textContent = d.numPages + ' S.';
      i++;
    }
  } catch (e) {
    console.error(e);
    msg(
      'PDF ' +
        (i ? 'B' : 'A') +
        ' konnte nicht geöffnet werden. ' +
        (e.name === 'InvalidPDFException'
          ? 'Ungültige oder beschädigte PDF.'
          : phase),
    );
    current = null;
    sheet.hidden = true;
    $('empty').hidden = false;
    max = 0;
    say($('msg').textContent);
    lock(false);
    return;
  }
  if (docs.every(Boolean)) {
    pairPages([[], []]);
    $('total').textContent = '/ ' + max;
    mode = 0;
    page = 1;
    num.value = 1;
    await analyze();
  } else {
    msg('Bitte noch PDF ' + (docs[0] ? 'B' : 'A') + ' wählen.');
    say($('msg').textContent);
    lock(false);
  }
}
labels.forEach((l, i) => {
  const input = l.querySelector('input');
  input.onchange = () => {
    load([...input.files], i);
    input.value = '';
  };
  l.ondragover = (e) => {
    e.preventDefault();
    l.classList.add('over');
  };
  l.ondragleave = () => l.classList.remove('over');
  l.ondrop = (e) => {
    e.preventDefault();
    l.classList.remove('over');
    load(e.dataTransfer.files, i);
  };
});
window.ondragover = (e) => e.preventDefault();
window.ondrop = (e) => e.preventDefault();
