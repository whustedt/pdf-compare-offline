// Both viewers use the same positions, including context lines for insertions.
function visitRows(group, k, visit, limit = Infinity) {
  const tokens = streams[k],
    off = k * 2;
  for (const range of group) {
    const lo = range[off],
      hi = range[off + 1];
    if (lo === hi) {
      const before =
        lo > 0 && (!tokens[lo] || tokens[lo - 1].end !== tokens[lo].p);
      const t = tokens[before ? lo - 1 : lo];
      if (before) visit(t.end, t.lastPos ?? t.pos, t.lastHt ?? t.ht, true);
      else visit(t.p, t.pos, t.ht, true);
      continue;
    }
    for (let i = lo; i < hi; i++) {
      const t = tokens[i];
      if (t.p > limit) break;
      visit(t.p, t.pos, t.ht, false, t.box);
      if (t.lastPos != null)
        visit(t.end, t.lastPos, t.lastHt, false, t.lastBox);
    }
  }
}

const comparison = $('comparison');
const inks = {
  Relevant: '#e04532',
  Akzeptiert: '#00885f',
  Unsicher: '#ce8300',
  Offen: '#3662dd',
};
const books = [$('bookA'), $('bookB')];
let entries = [],
  hits = [],
  activeHit,
  bookPages,
  observer;
const renders = new Map();

// Keep canvases only for the current viewport and the pages just beyond it.
function dropPage(paper) {
  const job = renders.get(paper);
  if (!job) return;
  renders.delete(paper);
  job.task?.cancel();
  job.canvas.remove();
  job.canvas.width = job.canvas.height = 0;
}
async function loadPage(paper) {
  if (renders.has(paper)) return;
  const canvas = document.createElement('canvas'),
    job = { canvas };
  renders.set(paper, job);
  const { side, page } = paper.dataset;
  try {
    const pg = await docs[side].getPage(+page);
    if (renders.get(paper) !== job) return;
    const v = pg.getViewport({ scale: 1 });
    const viewport = pg.getViewport({
      scale: Math.min(
        1900 / v.width,
        2700 / v.height,
        Math.max(1, (2 * paper.clientWidth) / v.width),
      ),
    });
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    job.task = pg.render({ canvasContext: canvas.getContext('2d'), viewport });
    await job.task.promise;
    if (renders.get(paper) === job) paper.prepend(canvas);
  } catch {
    if (renders.get(paper) === job)
      paper.setAttribute('data-error', 'Vorschau nicht verfügbar');
  }
}
function createBooks() {
  observer = new IntersectionObserver(
    (records) => {
      for (const record of records) {
        if (!record.target.isConnected) continue;
        if (record.isIntersecting) loadPage(record.target);
        else dropPage(record.target);
      }
    },
    { rootMargin: '500px', scrollMargin: '250px' },
  );
  bookPages = [[], []];
  books.forEach((book, k) => {
    $(k ? 'nameB' : 'nameA').textContent = (k ? 'B · ' : 'A · ') + names[k];
    book.replaceChildren();
  });
  for (const pair of pagePairs) {
    const ratios = pair.map((n, k) =>
      n ? sourcePages[k][n - 1].ratio : Infinity,
    );
    const ratio = Math.min(...ratios);
    books.forEach((book, k) => {
      const n = pair[k];
      add(
        book,
        'small',
        n ? 'Seite ' + n + ' / ' + docs[k].numPages : 'Keine zugeordnete Seite',
      );
      const slot = add(book, 'div');
      slot.style.width = 'var(--book-width,100%)';
      slot.style.aspectRatio = String(ratio);
      if (!n) return;
      const paper = add(slot, 'div');
      paper.className = 'bookPage';
      paper.style.aspectRatio = String(ratios[k]);
      paper.dataset.page = n;
      paper.dataset.side = k;
      bookPages[k][n] = paper;
      observer.observe(paper);
    });
  }
  books.forEach((book) => (book.scrollTop = 0));
  pinBooks();
}
let origins = [],
  expected = [],
  horizontal = [],
  expectedX = [];
function pinBooks() {
  origins = books.map((b) => b.scrollTop);
  expected = origins.slice();
  horizontal = books.map((b) => b.scrollLeft);
  expectedX = horizontal.slice();
}
$('resultSync').onchange = pinBooks;
books.forEach(
  (book, k) =>
    (book.onscroll = () => {
      if (!$('resultSync').checked) return;
      const other = books[1 - k];
      if (book.scrollLeft !== expectedX[k]) {
        expectedX[k] = book.scrollLeft;
        other.scrollLeft = horizontal[1 - k] + book.scrollLeft - horizontal[k];
        expectedX[1 - k] = other.scrollLeft;
      }
      if (book.scrollTop === expected[k]) return;
      expected[k] = book.scrollTop;
      other.scrollTop = origins[1 - k] + book.scrollTop - origins[k];
      expected[1 - k] = other.scrollTop;
    }),
);
function selectHit(hit) {
  if (activeHit) {
    activeHit.button.removeAttribute('aria-current');
    activeHit.marks.forEach((el) => el.classList.remove('focused'));
  }
  activeHit = hit;
  $('hitPosition').textContent = hit
    ? hits.indexOf(hit) + 1 + ' / ' + hits.length + ' · ' + hit.status
    : 'Keine Treffer';
  if (!hit) return;
  hit.button.setAttribute('aria-current', 'true');
  hit.button.scrollIntoView({ block: 'nearest' });
  hit.marks.forEach((el) => el.classList.add('focused'));
  hit.sides.forEach(({ anchor }, k) => {
    const paper = bookPages[k][anchor.p],
      book = books[k];
    book.scrollLeft = paper.clientWidth * anchor.x - book.clientWidth / 2;
    book.scrollTop =
      paper.offsetTop +
      paper.clientHeight * (anchor.pos ?? 0) -
      book.clientHeight / 2;
  });
  pinBooks();
}
function markHit(hit, k) {
  const seen = new Set();
  visitRows(hit.g, k, (n, pos, ht, gap, box) => {
    const key = [n, pos, box?.x, box?.w].join(':');
    if (!Number.isFinite(pos) || seen.has(key)) return;
    seen.add(key);
    const band = add(bookPages[k][n], 'div');
    band.className = gap ? 'band gap' : 'band';
    const size = (ht || 0.018) * 125;
    band.style.top = pos * 100 - size / 2 + '%';
    band.style.height = size + '%';
    if (box) {
      band.classList.add('word');
      band.style.left = box.x * 100 + '%';
      band.style.width = box.w * 100 + '%';
    }
    band.style.setProperty('--ink', inks[hit.status]);
    band.title = hit.label + (gap ? ' · Kontext' : '');
    band.onclick = () => selectHit(hit);
    hit.marks.push(band);
  });
}
function filterResults(status, initial) {
  const list = $('hitList');
  list.replaceChildren();
  for (const button of $('categories').children)
    button.setAttribute('aria-pressed', String(button.value === status));
  for (const hit of hits) hit.marks.forEach((el) => el.remove());
  hits = entries.filter((hit) => !status || hit.status === status);
  $('hitCount').textContent =
    hits.length + (hits.length === 1 ? ' Fundstelle' : ' Fundstellen');
  $('prevHit').disabled = $('nextHit').disabled = hits.length < 2;
  if (!hits.length) add(list, 'p', 'Keine Fundstellen in dieser Auswahl.');
  for (const hit of hits) {
    const { g, sides } = hit;
    hit.marks = [];
    const button = (hit.button = add(list, 'button'));
    button.style.setProperty('--ink', inks[hit.status]);
    add(button, 'b', hit.label);
    add(button, 'small', 'A ' + sides[0].page + ' · B ' + sides[1].page);
    const snippets = sides.map((s) =>
      s.empty
        ? '–'
        : s.spans
            .filter((p) => p.changed)
            .map((p) => p.text)
            .join(' … ')
            .trim(),
    );
    add(
      button,
      'span',
      snippets
        .map((s) => (s.length > 75 ? s.slice(0, 75) + '…' : s))
        .join(' → '),
    );
    if (notes.has(g.key)) add(button, 'small', notes.get(g.key));
    button.onclick = () => {
      if (comparison.classList.contains('showList')) {
        showList(false);
        $('toggleList').focus();
      }
      selectHit(hit);
    };
    markHit(hit, 0);
    markHit(hit, 1);
  }
  selectHit(hits.find((hit) => hit.g === initial) || hits[0]);
}
function showList(open) {
  comparison.classList.toggle('showList', open);
  $('toggleList').setAttribute('aria-expanded', String(open));
  $('toggleList').textContent = open ? 'Zurück' : 'Liste';
  if (open) activeHit?.button.scrollIntoView({ block: 'nearest' });
}
$('toggleList').onclick = () =>
  showList(!comparison.classList.contains('showList'));
matchMedia('(orientation: portrait)').addEventListener('change', () => {
  if (comparison.open && activeHit) selectHit(activeHit);
});
function openResults(initial) {
  commitComment();
  showList(false);
  entries = changes
    .filter((g) => !ignored.has(g.key) && (initial || matchesKind(g)))
    .map((g) => {
      const status = state(g),
        { sides, type } = item(g);
      return {
        g,
        sides,
        status,
        label:
          g.index +
          1 +
          ' · ' +
          status +
          ' · ' +
          type +
          (stars.has(g.key) ? ' ★' : '') +
          (g.hints.length ? ' · ' + g.hints.join(', ') : ''),
      };
    });
  const categories = $('categories');
  categories.replaceChildren();
  for (const status of ['', ...Object.keys(inks)]) {
    const count = entries.filter(
      (hit) => !status || hit.status === status,
    ).length;
    const button = add(
      categories,
      'button',
      (status || 'Alle') + ' (' + count + ')',
    );
    button.value = status;
    if (status) button.style.setProperty('--ink', inks[status]);
    button.onclick = () => filterResults(status);
  }
  comparison.showModal();
  createBooks();
  const status = $('statusFilter').value;
  filterResults(!initial && inks[status] ? status : '', initial);
}
function stepHit(direction) {
  if (hits.length)
    selectHit(
      hits[(hits.indexOf(activeHit) + direction + hits.length) % hits.length],
    );
}
$('prevHit').onclick = () => stepHit(-1);
$('nextHit').onclick = () => stepHit(1);
comparison.onkeydown = (e) => {
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    e.preventDefault();
    stepHit(e.key === 'ArrowRight' ? 1 : -1);
  }
};
comparison.onclose = () => {
  observer.disconnect();
  bookZoom = 100;
  for (const book of books) book.style.removeProperty('--book-width');
  for (const paper of renders.keys()) dropPage(paper);
  books.forEach((book) => book.replaceChildren());
  $('hitList').replaceChildren();
  hits = [];
  entries = [];
  activeHit = null;
  bookPages = null;
};
$('resultView').onclick = () => openResults();
$('detailResult').onclick = () => openResults(changes[selectedIndex]);
