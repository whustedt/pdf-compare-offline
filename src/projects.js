const ratings = new Map(),
  notes = new Map(),
  fileIds = ['', ''],
  historyStack = [];
const statuses = ['Offen', 'Akzeptiert', 'Relevant', 'Unsicher', 'Ignoriert'];
const state = (g) =>
  ignored.has(g.key) ? 'Ignoriert' : ratings.get(g.key) || 'Offen';
const isOpen = (g) => state(g) === 'Offen';
function matchesKind(g) {
  if (!reviewMatches(g)) return false;
  const value = $('kind').value;
  return !value || (value === 'Zahlen' ? g.number : item(g).type === value);
}
function visibleGroup(g) {
  const filter = $('statusFilter').value;
  return (
    matchesKind(g) &&
    (filter
      ? state(g) === filter
      : !ignored.has(g.key) || $('showIgnored').checked)
  );
}
function updateOverview() {
  const list = $('overview');
  list.replaceChildren();
  const start = add(list, 'option');
  start.value = '';
  let count = 0;
  changes.forEach((g, i) => {
    if (!visibleGroup(g)) return;
    const [a, , b] = g[0];
    const page = (k, n) => (streams[k][n] || streams[k].at(-1)).p;
    add(
      list,
      'option',
      i + 1 + ' · A ' + page(0, a) + ' / B ' + page(1, b) + ' · ' + state(g),
    ).value = i;
    count++;
  });
  start.textContent = count + ' Fundstellen';
  historyButtons();
}
$('kind').onchange = $('statusFilter').onchange = filterReview;
function go(i) {
  if (!changes[i]) return;
  if (shown <= i) more(i + 1);
  openSource(item(changes[i]).sides, i + 1);
}
$('overview').onchange = () => {
  if ($('overview').value !== '') go(+$('overview').value);
  $('overview').value = '';
};
function snapshot() {
  return {
    categories: [...custom],
    stars: [...stars],
    ignored: [...ignored],
    ratings: [...ratings],
    notes: [...notes],
    key: changes[selectedIndex]?.key,
  };
}
function remember() {
  redoStack.length = 0;
  historyStack.push(snapshot());
  historyButtons();
  scheduleBackup();
  if (historyStack.length > 50) historyStack.shift();
}
function restoreState(data) {
  categoriesFrom(data.categories ?? []);
  ignored.clear();
  ratings.clear();
  notes.clear();
  stars.clear();
  (data.stars || []).forEach((key) => stars.add(key));
  data.ignored.forEach((key) => ignored.add(key));
  data.ratings.forEach(([key, value]) => ratings.set(key, value));
  data.notes.forEach(([key, value]) => notes.set(key, value));
  refresh();
  const index = changes.findIndex((g) => g.key === data.key);
  if (index >= 0) selectedIndex = index;
  if (source.open) go(selectedIndex);
}
function undo() {
  stepHistory(historyStack, redoStack);
}
$('undo').onclick = $('undoDetail').onclick = undo;
$('rating').onchange = () => {
  remember();
  const g = changes[selectedIndex],
    value = $('rating').value;
  setRating(g, value);
  refresh();
  syncReview();
  panels.forEach(paintPanel);
};
let commentGroup;
function commitComment() {
  const g = commentGroup;
  if (!g) return;
  const value = $('comment').value;
  if (value === (notes.get(g.key) || '')) return;
  remember();
  if (value) notes.set(g.key, value);
  else notes.delete(g.key);
  const card = cards.children[g.index];
  if (card?.group === g) updateMeta(card);
  if ($('search').value) filterReview();
}
$('comment').onblur = commitComment;
document.addEventListener('keydown', (e) => {
  if (
    $('transfer').open ||
    document.body.classList.contains('printing') ||
    busy ||
    bounds.open ||
    $('comparison').open ||
    $('info').open ||
    !visual.hidden ||
    e.altKey ||
    /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)
  )
    return;
  if (e.ctrlKey || e.metaKey) {
    if (e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) $('redo').click();
      else undo();
    }
    return;
  }
  if (!source.open) return;
  const key = e.key.toLowerCase();
  if (key === 'arrowright' || key === 'arrowleft')
    openNextPending(key === 'arrowright' ? 1 : -1);
  else if (key === 'i' && !e.repeat) $('ignoreDetail').click();
  else if (['+', '=', '-'].includes(key)) {
    const z = $('magnify');
    z.selectedIndex = Math.min(
      z.length - 1,
      Math.max(0, z.selectedIndex + (key === '-' ? -1 : 1)),
    );
    z.onchange();
  } else return;
  e.preventDefault();
});
function clearProject() {
  commentGroup = null;
  ignored.clear();
  ratings.clear();
  notes.clear();
  historyStack.length = redoStack.length = 0;
  stars.clear();
  categoriesFrom([]);
  $('stars').checked = false;
  $('search').value = $('risk').value = '';
  $('autosave').checked = false;
  $('statusFilter').value = $('kind').value = '';
}
async function fingerprint(file) {
  // Shortcuts can open the HTML as a data: URL without Web Crypto.
  if (globalThis.crypto?.subtle) {
    try {
      const digest = await crypto.subtle.digest('SHA-256', file);
      return Array.from(new Uint8Array(digest), (n) =>
        n.toString(16).padStart(2, '0'),
      ).join('');
    } catch {
      // Some browser contexts expose the API but reject digest().
    }
  }
  return globalThis.sha256(file);
}
function download(name, body, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([body], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
const flags = [
  'join',
  'edges',
  'group',
  'parallel',
  'alignPages',
  'syncScroll',
  'allMarks',
];
function projectData() {
  return {
    format: 1,
    fileIds,
    margins,
    method: $('method').value,
    flags: flags.map((id) => $(id).checked),
    forced: forced.map((set) => [...set]),
    ...snapshot(),
    matches: changes
      .filter(
        (g) => state(g) !== 'Offen' || notes.has(g.key) || stars.has(g.key),
      )
      .map((g) => ({
        key: g.key,
        signature: g.signature,
        context: g.context,
        number: g.index + 1,
      })),
  };
}
$('projectSave').onclick = () => {
  if (!max) return alert('Bitte beide PDFs öffnen.');
  download(
    'Vergleich.pdfcompare.json',
    JSON.stringify(projectData()),
    'application/json',
  );
};
$('projectLoad').onclick = () => {
  if (!max) return alert('Zuerst die beiden Original-PDFs öffnen.');
  $('projectFile').click();
};
$('projectFile').onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  e.target.value = '';
  await loadProject(file);
};
async function loadProject(file) {
  const ids = fileIds.slice();
  try {
    const d = JSON.parse(await file.text());
    const pairs = (a, valid) =>
      Array.isArray(a) && a.length === 2 && a.every(valid);
    const entries = (a, valid) =>
      Array.isArray(a) &&
      a.every(
        (row) =>
          Array.isArray(row) &&
          row.length === 2 &&
          typeof row[0] === 'string' &&
          valid(row[1]),
      );
    if (
      busy ||
      d.format !== 1 ||
      !pairs(d.fileIds, (id, k) => id === fileIds[k] && id === ids[k]) ||
      !pairs(
        d.margins,
        (m) =>
          m === null ||
          pairs(m, (n) => Number.isFinite(n) && n >= 0 && n <= 48),
      ) ||
      !pairs(
        d.forced,
        (a, k) =>
          Array.isArray(a) &&
          a.every((n) => Number.isInteger(n) && n > 0 && n <= docs[k].numPages),
      ) ||
      !['auto', 'pdf', 'ocr'].includes(d.method) ||
      !Array.isArray(d.flags) ||
      d.flags.length !== flags.length ||
      !d.flags.every((v) => typeof v === 'boolean') ||
      !Array.isArray(d.ignored) ||
      !d.ignored.every((v) => typeof v === 'string') ||
      !validCategories(d.categories ?? []) ||
      (d.stars !== undefined &&
        (!Array.isArray(d.stars) ||
          !d.stars.every((k) => typeof k === 'string'))) ||
      !entries(
        d.ratings,
        (v) => statuses.slice(0, 4).includes(v) || new Map(d.categories).has(v),
      ) ||
      !entries(d.notes, (v) => typeof v === 'string' && v.length <= 2000)
    )
      throw Error();
    flushBackup();
    clearProject();
    categoriesFrom(d.categories ?? []);
    margins = d.margins;
    updateMarginLabel();
    $('method').value = d.method;
    flags.forEach((id, i) => ($(id).checked = d.flags[i]));
    d.forced.forEach((a, k) => (forced[k] = new Set(a)));
    tab(false);
    await analyze();
    restoreState(d);
    if (changes[selectedIndex]?.key === d.key) go(selectedIndex);
    const keys = new Set(changes.map((g) => g.key));
    if (
      [...ignored, ...ratings.keys(), ...notes.keys()].some(
        (key) => !keys.has(key),
      )
    )
      alert(
        'Einige Bewertungen konnten den aktuellen Fundstellen nicht zugeordnet werden.',
      );
  } catch {
    alert(
      'Prüfstand ungültig oder andere PDFs. Bitte Originaldateien in gleicher Reihenfolge öffnen.',
    );
  }
}
$('report').onclick = () => {
  const body = document.createElement('main');
  reportHeader(body, reportGroups());
  for (const g of reportGroups()) {
    const { type, sides } = item(g);
    add(
      body,
      'h2',
      g.index +
        1 +
        '. ' +
        type +
        ' · ' +
        state(g) +
        (g.move ? ' ↔ ' + g.move : ''),
    );
    if (notes.has(g.key)) add(body, 'p', notes.get(g.key));
    sides.forEach((s, k) => {
      const p = add(body, 'p', (k ? 'B ' : 'A ') + s.page + ' · ' + s.left);
      for (const part of s.spans)
        if (part.changed) add(p, 'mark', part.text);
        else p.append(part.text);
      p.append(s.right);
    });
  }
  download(
    'Prüfbericht.html',
    '<!doctype html><meta charset="utf-8"><title>Prüfbericht</title><style>body{font:16px/1.5 system-ui;max-width:900px;margin:4% auto;padding:16px;overflow-wrap:anywhere}h2{border-top:1px solid #ccc;padding-top:1em;break-after:avoid}</style>' +
      body.outerHTML,
    'text/html',
  );
};
