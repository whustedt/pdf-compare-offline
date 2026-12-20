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
  stop = false;
function lock(b) {
  busy = b;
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
  summary.textContent = s;
};
function tab(image) {
  visual.hidden = !image;
  results.hidden = image;
  $('content').classList.toggle('active', !image);
  $('visual').classList.toggle('active', image);
  for (const el of document.querySelectorAll('#bar label,#export,#edit'))
    el.hidden = image;
  if (image && max && !current && !busy) show(1);
  if (image) resize();
}
$('content').onclick = () => tab(false);
$('visual').onclick = () => tab(true);
function reset() {
  $('manage').hidden = true;
  watch.disconnect();
  cards.replaceChildren();
  changes = [];
  shown = 0;
  $('more').hidden = true;
  $('export').disabled = true;
  detail.textContent = '';
}
async function extract(doc, k) {
  const all = [];
  for (let n = 1; n <= doc.numPages; n++) {
    say('Lese ' + k + ' · Seite ' + n + ' von ' + doc.numPages);
    const p = await doc.getPage(n),
      v = p.getViewport({ scale: 1 }),
      lines = [];
    let line = null;
    for (const it of (await p.getTextContent()).items) {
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
          page: n,
          edge:
            y < v.height * 0.105 ? 'top' : y > v.height * 0.9 ? 'bottom' : '',
        };
        lines.push(line);
      } else if (x - line.right > h * 0.17) line.text += ' ';
      line.text += it.str;
      line.right = x + it.width;
      line.short = line.right / v.width < 0.7;
      if (it.hasEOL) line = null;
    }
    for (const l of lines)
      l.text = l.text
        .normalize('NFKC')
        .replace(/[\u00ad\u200b]/g, '')
        .trim();
    all.push(lines.filter((l) => l.text));
    p.cleanup();
  }
  return all;
}
function tokenize(pages, index) {
  const limits = margins[index];
  const freq = new Map(),
    tokens = [];
  for (const page of pages) {
    const seen = new Set();
    for (const l of page) {
      l.key =
        l.edge +
        '|' +
        l.text
          .replace(/\s+/g, ' ')
          .replace(/Seite \d+(?: von \d+)?/gi, 'Seite #');
      if (l.edge && !seen.has(l.key)) {
        seen.add(l.key);
        freq.set(l.key, (freq.get(l.key) || 0) + 1);
      }
    }
  }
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
        ignored++;
        continue;
      }
      if (
        $('edges').checked &&
        !limits &&
        l.edge &&
        (/^(?:[-–—]\s*)?(?:Seite\s+|S\.\s*)?\d+(?:\s*(?:von|\/)\s*\d+)?(?:\s*[-–—])?$/i.test(
          l.text,
        ) ||
          ((freq.get(l.key) || 0) >=
            Math.max(3, Math.ceil(pages.length * 0.55)) &&
            l.text.length < 140))
      ) {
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
        } else
          tokens.push({
            s,
            offset: m.index,
            row: l,
            box: l.boxes?.find((b) => m.index >= b.start && m.index < b.end),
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
  return { tokens, ignored, missing };
}
function align(a, b) {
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
    if (
      prev &&
      $('group').checked &&
      same(a, prev[1], r[0]) &&
      same(b, prev[3], r[2])
    )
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
  const anchor = {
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
    type: sides[0].empty
      ? 'Eingefügt'
      : sides[1].empty
        ? 'Entfernt'
        : 'Geändert',
    sides,
  };
}
function add(parent, tag, s = '') {
  const el = document.createElement(tag);
  el.textContent = s;
  parent.append(el);
  return el;
}
function more() {
  const limit = Math.min(shown + 40, changes.length);
  for (; shown < limit; shown++) {
    const { type, sides } = item(changes[shown]),
      card = add(cards, 'article');
    const g = changes[shown];
    card.group = g;
    const header = add(card, 'div');
    header.className = 'cardHead';
    add(header, 'h3', String(shown + 1).padStart(2, '0') + '   ·   ' + type);
    const ignore = add(header, 'button', 'Ignorieren');
    ignore.className = 'ignore';
    ignore.onclick = () => toggleGroup(g);
    const pair = add(card, 'div');
    pair.className = 'pair';
    sides.forEach(({ anchor, page, left, spans, right, empty }, k) => {
      const side = add(pair, 'div');
      side.className = 'side';
      const btn = add(side, 'button', (k ? 'B' : 'A') + ' · ' + page + ' ↗');
      const changeNumber = shown + 1;
      btn.onclick = () => openSource(sides, changeNumber);
      const para = add(side, 'p', left);
      for (const part of spans) {
        if (part.changed) add(para, 'mark', part.text);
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
function refresh() {
  const count = changes.filter((g) => ignored.has(g.key)).length;
  $('manage').hidden = !changes.length;
  $('showCount').textContent = 'Ignorierte anzeigen (' + count + ')';
  $('restore').disabled = !count;
  if (changes.length)
    say(
      changes.length -
        count +
        ' von ' +
        changes.length +
        (changes.length === 1
          ? ' Änderungsblock offen'
          : ' Änderungsblöcken offen'),
    );
  for (const el of cards.children) {
    const skip = ignored.has(el.group.key);
    el.classList.toggle('ignored', skip);
    el.hidden = skip && !$('showIgnored').checked;
    el.querySelector('.ignore').textContent = skip
      ? 'Wiederherstellen'
      : 'Ignorieren';
  }
}
$('showIgnored').onchange = refresh;
$('restore').onclick = () => {
  ignored.clear();
  refresh();
};
function toggleGroup(g) {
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
  function line(pos, ht, current, gap) {
    if (!Number.isFinite(pos)) return;
    const id = Math.round(pos * c.height);
    const old = rows.get(id);
    if (
      !old ||
      (current && !old.current) ||
      (old.gap && !gap && current === old.current)
    )
      rows.set(id, { pos, ht, current, gap });
  }
  const t = streams[k],
    off = k * 2;
  for (let index = 0; index < changes.length; index++) {
    const g = changes[index],
      current = index === selectedIndex;
    if (!current && (!all || ignored.has(g.key))) continue;
    for (const r of g) {
      const lo = r[off],
        hi = r[off + 1];
      if (lo === hi) {
        const prev = lo > 0 && (!t[lo] || t[lo - 1].end !== t[lo].p),
          a = prev ? t[lo - 1] : t[lo];
        if ((prev ? a.end : a.p) === n)
          line(
            prev ? (a.lastPos ?? a.pos) : a.pos,
            prev ? (a.lastHt ?? a.ht) : a.ht,
            current,
            true,
          );
        continue;
      }
      for (let z = lo; z < hi; z++) {
        const a = t[z];
        if (a.p > n) break;
        if (a.p === n) line(a.pos, a.ht, current, false);
        if (a.lastPos && a.end === n) line(a.lastPos, a.lastHt, current, false);
      }
    }
  }
  for (const { pos, ht, current, gap } of rows.values()) {
    const height = Math.max(14, (ht || 0.018) * c.height * 1.25),
      top = pos * c.height - height / 2;
    ctx.fillStyle = gap ? '#3766ff' : k ? '#00ab78' : '#ee245b';
    ctx.globalAlpha = current ? 0.24 : 0.13;
    ctx.fillRect(0, top, c.width, height);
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
    ? margins.map((values, i) => (i ? 'B: ' : 'A: ') + (values
        ? 'oben ' + values[0] + ' %, unten ' + values[1] + ' %'
        : 'automatisch')).join(' · ')
    : 'Rand automatisch filtern';
}
$('apply').onclick = () => {
  margins = draftMargins;
  $('edges').checked = true;
  updateMarginLabel();
  bounds.close();
  if (max) analyze();
};
const panes = $('panes'),
  source = $('source');
let panels = [];
// Treat current positions as aligned. Use absolute offsets from these points
// so reaching one document's edge does not accumulate drift.
function pinScroll() {
  for (const p of panels) {
    const v = p.view;
    p.pin = {
      x: v.scrollLeft,
      y: v.scrollTop,
      w: Math.max(1, p.c.clientWidth),
      h: Math.max(1, p.c.clientHeight),
    };
    p.expected = { x: v.scrollLeft, y: v.scrollTop };
  }
}
function followScroll(p) {
  if (
    !$('syncScroll').checked ||
    panels[p.k] !== p ||
    panels.some((q) => q.c.hidden || !q.pin)
  )
    return;
  const other = panels[1 - p.k],
    v = p.view,
    d = other.view;
  if (
    p.expected &&
    v.scrollLeft === p.expected.x &&
    v.scrollTop === p.expected.y
  )
    return;
  if (
    panels.some(
      (q) => q.c.clientWidth !== q.pin.w || q.c.clientHeight !== q.pin.h,
    )
  ) {
    pinScroll();
    return;
  }
  const x = Math.min(v.scrollWidth - v.clientWidth, Math.max(0, v.scrollLeft));
  const y = Math.min(v.scrollHeight - v.clientHeight, Math.max(0, v.scrollTop));
  const dx = v.scrollLeft !== p.expected.x,
    dy = v.scrollTop !== p.expected.y;
  p.expected = { x: v.scrollLeft, y: v.scrollTop };
  if (dx) d.scrollLeft = other.pin.x + ((x - p.pin.x) * other.pin.w) / p.pin.w;
  if (dy) d.scrollTop = other.pin.y + ((y - p.pin.y) * other.pin.h) / p.pin.h;
  other.expected = { x: d.scrollLeft, y: d.scrollTop };
}
// Move both pages by the same delta. Never clamp just one side.
function canTurn(panel, delta) {
  const targets = $('syncScroll').checked ? panels : [panel];
  return targets.every(
    (p) => p.n + delta >= 1 && p.n + delta <= docs[p.k].numPages,
  );
}
function updateArrows() {
  for (const p of panels) {
    for (const [button, delta] of [
      [p.prev, -1],
      [p.next, 1],
    ]) {
      button.disabled = !canTurn(p, delta);
      button.title =
        button.disabled && $('syncScroll').checked
          ? 'Seitengrenze erreicht. Zum getrennten Blättern „Synchron scrollen“ ausschalten.'
          : button.getAttribute('aria-label');
    }
  }
}
function turnPage(p, delta) {
  if (!canTurn(p, delta)) return;
  const targets = $('syncScroll').checked ? panels : [p];
  for (const target of targets) renderPanel(target, target.n + delta);
}
$('syncScroll').onchange = () => {
  pinScroll();
  updateArrows();
};
window.addEventListener('resize', pinScroll);

function centerPanes() {
  for (const p of panels) {
    const { view, c, side, n } = p;
    if (c.hidden) continue;
    const pos = n === side.anchor.p ? side.anchor.pos : null;
    view.scrollTop = Number.isFinite(pos)
      ? c.clientHeight * pos - view.clientHeight / 2
      : 0;
    view.scrollLeft = (view.scrollWidth - view.clientWidth) / 2;
  }
  pinScroll();
}
function layout(across) {
  panes.classList.toggle('across', across);
  for (const el of [$('stack'), $('across')]) {
    const on = (el.id === 'across') === across;
    el.classList.toggle('active', on);
    el.setAttribute('aria-pressed', String(on));
  }
  centerPanes();
}
$('stack').onclick = () => layout(false);
$('across').onclick = () => layout(true);
$('magnify').onchange = () => {
  panes.style.setProperty('--size', $('magnify').value + '%');
  centerPanes();
};
$('homePage').onclick = () => {
  for (const p of panels)
    if (p.n !== p.side.anchor.p || p.c.hidden) renderPanel(p, p.side.anchor.p);
  centerPanes();
};
source.addEventListener('close', () => {
  panels = [];
  panes.replaceChildren();
});
panes.onclick = (e) => {
  if (e.target === panes || e.target.classList.contains('paperView'))
    source.close();
};
// The detail view and the list share the same stable block keys.
function nextPending() {
  for (let step = 1; step < changes.length; step++) {
    const i = (selectedIndex + step) % changes.length;
    if (!ignored.has(changes[i].key)) return i;
  }
  return -1;
}
function syncReview() {
  const skip = ignored.has(changes[selectedIndex].key);
  $('caption').textContent =
    'Änderung ' +
    String(selectedIndex + 1).padStart(2, '0') +
    (skip ? ' · ignoriert' : '');
  $('ignoreDetail').textContent = skip ? 'Wiederherstellen' : 'Ignorieren';
  $('ignoreDetail').classList.toggle('active', skip);
  $('nextOpen').disabled = nextPending() < 0;
}
$('ignoreDetail').onclick = () => {
  const group = changes[selectedIndex];
  toggleGroup(group);
  if (ignored.has(group.key) && openNextPending()) return;
  syncReview();
  panels.forEach(paintPanel);
};
$('nextOpen').onclick = openNextPending;
function openNextPending() {
  const i = nextPending();
  if (i < 0) return false;
  while (shown <= i) more();
  openSource(item(changes[i]).sides, i + 1);
  return true;
}
function openSource(sides, num) {
  selectedIndex = num - 1;
  syncReview();
  const generation = ++previewId;

  panes.replaceChildren();
  panels = sides.map((side, k) => {
    const panel = add(panes, 'section');
    panel.className = 'sheetPanel';
    const bar = add(panel, 'div');
    bar.className = 'sheetBar';
    const letter = k ? 'B' : 'A';
    add(bar, 'b', letter);
    const name = add(bar, 'div', names[k]);
    name.className = 'sheetName';
    name.title = names[k];
    const cap = add(bar, 'span');
    const prev = add(bar, 'button', '‹'),
      next = add(bar, 'button', '›');
    prev.setAttribute('aria-label', letter + ' vorherige Seite');
    next.setAttribute('aria-label', letter + ' nächste Seite');
    const view = add(panel, 'div');
    view.className = 'paperView';
    view.tabIndex = 0;
    const c = add(view, 'canvas');
    c.hidden = true;
    const p = { k, side, view, c, cap, prev, next, generation, seq: 0 };
    view.addEventListener('scroll', () => followScroll(p), { passive: true });
    prev.onclick = () => turnPage(p, -1);
    next.onclick = () => turnPage(p, 1);
    return p;
  });
  if (!source.open) source.showModal();
  for (const p of panels) renderPanel(p, p.side.anchor.p);
}
async function renderPanel(p, n) {
  const {
      k,
      c,
      cap,
      view,
      side: { anchor, empty },
    } = p,
    doc = docs[k];
  if (n < 1 || n > doc.numPages) return;
  const seq = ++p.seq;
  p.n = n;
  updateArrows();
  cap.textContent =
    'S. ' +
    n +
    ' / ' +
    doc.numPages +
    (n === anchor.p ? (empty ? ' · Kontext' : ' · Fundstelle') : '');
  c.hidden = true;
  try {
    const pg = await doc.getPage(n),
      v = pg.getViewport({ scale: 1 }),
      viewport = pg.getViewport({
        scale: Math.min(2200 / v.width, 3300 / v.height),
      });
    const tmp = document.createElement('canvas');
    tmp.width = viewport.width;
    tmp.height = viewport.height;
    await pg.render({ canvasContext: tmp.getContext('2d'), viewport }).promise;
    if (p.generation !== previewId || p.seq !== seq) return;
    c.width = tmp.width;
    c.height = tmp.height;
    p.original = tmp;
    c.hidden = false;
    paintPanel(p);
    const focus = n === anchor.p && Number.isFinite(anchor.pos);
    view.scrollTop = focus
      ? c.clientHeight * anchor.pos - view.clientHeight / 2
      : 0;
    view.scrollLeft = (view.scrollWidth - view.clientWidth) / 2;
    pinScroll();
  } catch {
    if (p.seq === seq) cap.textContent = 'Vorschau nicht verfügbar';
  }
}
$('more').onclick = more;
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
  scanCache[k][n - 1] = lines;
  c.width = c.height = 0;
}
async function scanBoth() {
  const pending = [0, 1].map((k) =>
    Array.from({ length: docs[k].numPages }, (_, i) => i + 1).filter(
      (n) => !scanCache[k][n - 1],
    ),
  );
  const total = pending[0].length + pending[1].length;
  if (!total) return scanCache;
  const parallel =
    $('parallel').checked &&
    (navigator.hardwareConcurrency || 2) >= 4 &&
    (!navigator.deviceMemory || navigator.deviceMemory >= 4) &&
    pending.every((a) => a.length);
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
              n,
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

async function analyze() {
  reset();
  lock(true);
  cancelled = false;
  let useOCR = $('method').value === 'ocr';
  try {
    if (!useOCR) {
      for (let k = 0; k < 2; k++)
        raw[k] ??= await extract(docs[k], k ? 'B' : 'A');
      useOCR = $('method').value === 'auto' && raw.some(suspicious);
    }
    const source = useOCR ? await scanBoth() : raw;
    say('Vergleiche Text …');
    await new Promise((r) => setTimeout(r, 10));
    const data = source.map(tokenize);
    streams = data.map((d) => d.tokens);
    const gaps = data
      .map((d, k) =>
        d.missing.length ? (k ? 'B' : 'A') + ' S. ' + d.missing.join(', ') : '',
      )
      .filter(Boolean);
    if (streams.some((t) => !t.length)) {
      say('Zu wenig auslesbarer Text');
      detail.textContent =
        'Prüfe Textquelle und Bildqualität. Unter „Seitenbild“ kannst du die PDFs grafisch prüfen. Prüfe auch den Kopfzeilenfilter.';
      return;
    }
    changes = align(...streams);
    changes.forEach((g, index) => {
      g.key = keyFor(g);
      g.index = index;
    });
    say(
      changes.length
        ? changes.length +
            (changes.length === 1 ? ' Änderungsblock' : ' Änderungsblöcke')
        : 'Keine Unterschiede im ausgelesenen Text',
    );
    detail.textContent =
      (useOCR
        ? 'OCR · Einzelne Wörter und Zeilen werden beim Scrollen erneut gelesen. Bitte am Original prüfen. '
        : raw.some(suspicious)
          ? 'Auffällige PDF-Zeichen. Bitte „Bild lesen“ auswählen. '
          : 'PDF-Text · ') +
      (gaps.length
        ? 'Achtung, ohne auswertbaren Text: ' + gaps.join(' · ') + '. '
        : '') +
      'Rot zeigt den alten Wortlaut, Grün den neuen. Seitenangaben öffnen das Original. ' +
      (data[0].ignored + data[1].ignored) +
      ' Randzeilen ausgeblendet.';
    more();
    $('export').disabled = false;
  } catch (e) {
    console.error(e);
    detail.textContent = '';
    say(
      cancelled
        ? 'Gestoppt. Zum Fortsetzen eine Filteroption ändern.'
        : 'Vergleich fehlgeschlagen. Andere Textquelle wählen oder in aktuellem Chrome öffnen.',
    );
  } finally {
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
async function openFiles(files, i) {
  if (busy || !files.length) return;
  lock(true);
  reset();
  tab(false);
  current = null;
  sheet.hidden = true;
  $('empty').hidden = false;
  try {
    for (const f of [...files].slice(0, 2 - i)) {
      msg('Öffne PDF ' + (i ? 'B' : 'A') + ' …');
      say('Öffne PDF …');
      const task = pdf.getDocument({
        data: await f.arrayBuffer(),
        BinaryDataFactory: DataFactory,
        useWorkerFetch: false,
        isEvalSupported: false,
      });
      task.onPassword = (send, reason) => {
        const pw = prompt(
          (reason === 2 ? 'Passwort falsch. ' : '') + 'Passwort für ' + f.name,
        );
        if (pw === null) send(new Error('Abbruch'));
        else send(pw);
      };
      const d = await task.promise;
      docs[i]?.destroy().catch(() => {});
      ignored.clear();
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
        ' konnte nicht geöffnet werden. Bitte Datei und Passwort prüfen.',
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
    max = Math.max(...docs.map((d) => d.numPages));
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
async function compare(n) {
  const pages = await Promise.all(
    docs.map((d) => (n <= d.numPages ? d.getPage(n) : null)),
  );
  const views = pages.map((p) => p?.getViewport({ scale: 1 }));
  const [w, h] = ['width', 'height'].map((k) =>
    Math.max(...views.map((v) => v?.[k] || 0)),
  );
  const scale = Math.min(2, Math.sqrt(7990000 / (w * h)), 8000 / w, 8000 / h);
  const c = document.createElement('canvas'),
    W = (c.width = Math.ceil(w * scale)),
    H = (c.height = Math.ceil(h * scale));
  const ctx = c.getContext('2d', { willReadFrequently: true }),
    imgs = [];
  for (const p of pages) {
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, W, H);
    if (p) {
      await p.render({ canvasContext: ctx, viewport: p.getViewport({ scale }) })
        .promise;
      p.cleanup();
    }
    imgs.push(ctx.getImageData(0, 0, W, H));
  }
  c.width = c.height = 0;
  const note = !pages[0]
    ? 'Seite nur in B'
    : !pages[1]
      ? 'Seite nur in A'
      : views[0].width !== views[1].width || views[0].height !== views[1].height
        ? 'Unterschiedliche Seitengrößen'
        : '';
  return diff({ imgs, n, note, w, h });
}
function diff(r) {
  const [a, b] = r.imgs.map((i) => i.data),
    out = (r.out ??= new ImageData(r.imgs[0].width, r.imgs[0].height)),
    d = out.data,
    t = +tol.value;
  let count = 0;
  for (let i = 0; i < a.length; i += 4) {
    const x = a[i] - b[i],
      y = a[i + 1] - b[i + 1],
      z = a[i + 2] - b[i + 2];
    if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) > t) {
      count++;
      const l = 0.299 * x + 0.587 * y + 0.114 * z;
      if (l < -3) {
        d[i] = 220;
        d[i + 1] = 20;
        d[i + 2] = 76;
      } else if (l > 3) {
        d[i] = 0;
        d[i + 1] = 131;
        d[i + 2] = 111;
      } else {
        d[i] = 130;
        d[i + 1] = 59;
        d[i + 2] = 221;
      }
    } else
      d[i] =
        d[i + 1] =
        d[i + 2] =
          180 + ((a[i] + a[i + 1] + a[i + 2]) * 75) / 765;
    d[i + 3] = 255;
  }
  r.count = count;
  return r;
}
function resize() {
  if (!current) return;
  const { w, h } = current;
  const k =
    zoom.value === 'fit'
      ? Math.min((stage.clientWidth - 30) / w, (stage.clientHeight - 30) / h)
      : zoom.value === 'wide'
        ? (stage.clientWidth - 32) / w
        : (+zoom.value * 96) / 72;
  sheet.style.width = w * k + 'px';
  sheet.style.height = h * k + 'px';
}
function draw() {
  if (!current) return;
  const { imgs, out, note, count } = current;
  $('empty').hidden = true;
  sheet.hidden = false;
  sheet.width = out.width;
  sheet.height = out.height;
  sheet.getContext('2d').putImageData(mode ? imgs[mode - 1] : out, 0, 0);
  Array.from($('modes').children).forEach((el, i) =>
    el.classList.toggle('active', i === mode),
  );
  resize();
  msg(
    [
      note,
      count
        ? count.toLocaleString('de-DE') + ' abweichende Pixel'
        : note
          ? ''
          : 'Keine sichtbare Abweichung',
    ]
      .filter(Boolean)
      .join(' · '),
  );
}
async function show(n, search = false) {
  lock(true);
  stop = false;
  if (search) {
    $('seek').disabled = false;
    $('seek').textContent = 'Suche stoppen';
  }
  try {
    for (let j = 0; j < (search ? max : 1); j++) {
      if (stop) {
        msg('Suche gestoppt');
        return;
      }
      const p = ((n + j - 1) % max) + 1;
      msg('Vergleiche Seite ' + p + ' von ' + max + ' …');
      const r = await compare(p);
      if (stop) {
        msg('Suche gestoppt');
        return;
      }
      if (search && !r.note && !r.count) continue;
      page = p;
      num.value = p;
      current = r;
      draw();
      stage.scrollTo(0, 0);
      return;
    }
    msg(
      'Keine Abweichung auf allen ' + max + ' Seiten bei Toleranz ' + tol.value,
    );
  } catch (e) {
    console.error(e);
    current = null;
    sheet.hidden = true;
    msg('Seite konnte nicht dargestellt werden. Bitte PDF prüfen.');
  } finally {
    $('seek').textContent = 'Nächste Änderung';
    lock(false);
  }
}
$('prev').onclick = () => show(page - 1);
$('next').onclick = () => show(page + 1);
$('seek').onclick = () => (busy ? (stop = true) : show(page + 1, true));
num.onchange = () =>
  show(Math.min(max, Math.max(1, Math.round(+num.value) || 1)));
window.onkeydown = (e) => {
  if (
    visual.hidden ||
    busy ||
    !max ||
    $('info').open ||
    /INPUT|SELECT/.test(e.target.tagName)
  )
    return;
  if (e.key === 'ArrowRight') $('next').click();
  if (e.key === 'ArrowLeft') $('prev').click();
};
Array.from($('modes').children).forEach(
  (el, i) =>
    (el.onclick = () => {
      mode = i;
      draw();
    }),
);
tol.oninput = () => ($('val').textContent = tol.value);
tol.onchange = () => {
  if (current) {
    diff(current);
    draw();
  }
};
zoom.onchange = resize;
window.onresize = resize;
$('save').onclick = () => {
  const link = document.createElement('a');
  link.download =
    ['Differenz', 'Original', 'Version-B'][mode] + '-Seite-' + page + '.png';
  sheet.toBlob((blob) => {
    link.href = URL.createObjectURL(blob);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  });
};
