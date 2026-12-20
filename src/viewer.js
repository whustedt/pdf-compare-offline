const panes = $('panes'),
  source = $('source');
// Safari can scroll the document behind a modal even with overflow:hidden.
// Freeze its visual position before focusing the dialog. A result can open
// on top of a detail, so only restore after the last viewer closes.
let savedScroll;
function showViewer(dialog) {
  if (!savedScroll) {
    savedScroll = { left: window.scrollX, top: window.scrollY };
    document.body.style.setProperty('--saved-top', -savedScroll.top + 'px');
    document.documentElement.classList.add('viewerOpen');
  }
  dialog.showModal();
}
for (const viewer of [source, $('comparison')]) {
  viewer.addEventListener('close', () => {
    if (!savedScroll || source.open || $('comparison').open) return;
    document.documentElement.classList.remove('viewerOpen');
    document.body.style.removeProperty('--saved-top');
    window.scrollTo(savedScroll);
    savedScroll = null;
  });
}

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
    view.scrollLeft =
      view.scrollWidth * (n === p.side.anchor.p ? p.side.anchor.x : 0.5) -
      view.clientWidth / 2;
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
const toggleTools = $('toggleTools');
toggleTools.onclick = () => {
  toggleTools.setAttribute(
    'aria-expanded',
    String(toggleTools.getAttribute('aria-expanded') !== 'true'),
  );
  pinScroll();
};
source.addEventListener('close', () => {
  commitComment();
  commentGroup = null;
  toggleTools.setAttribute('aria-expanded', 'false');
  releasePanels();
  clearPreload();
  panels = [];
  panes.replaceChildren();
});
panes.onclick = (e) => {
  if (e.target === panes || e.target.classList.contains('paperView'))
    source.close();
};
// The detail view and the list share the same stable block keys.
function nextPending(direction = 1) {
  for (let step = 1; step < changes.length; step++) {
    const i =
      (selectedIndex + direction * step + changes.length) % changes.length;
    if (isOpen(changes[i]) && matchesKind(changes[i])) return i;
  }
  return -1;
}
function syncReview() {
  const g = changes[selectedIndex];
  updateReviewTools(g);
  $('rating').value = state(g);
  commitComment();
  commentGroup = g;
  $('comment').value = notes.get(g.key) || '';
  $('prevOpen').disabled = nextPending(-1) < 0;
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
$('nextOpen').onclick = () => openNextPending();
$('prevOpen').onclick = () => openNextPending(-1);
function openNextPending(direction = 1) {
  const i = nextPending(direction);
  if (i < 0) return false;
  if (shown <= i) more(i + 1);
  openSource(item(changes[i]).sides, i + 1);
  return true;
}
function openSource(sides, num) {
  selectedIndex = num - 1;
  syncReview();
  const generation = ++previewId;

  releasePanels();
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
  if (!source.open) showViewer(source);
  for (const p of panels) renderPanel(p, p.side.anchor.p);
  preloadNext();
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
  p.task?.cancel();
  if (p.page && p.n !== n) p.page.cleanup();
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
      width = matchMedia('(max-width:960px)').matches
        ? Math.min(1600, Math.max(1080, innerWidth * 2))
        : 2200,
      viewport = pg.getViewport({
        scale: Math.min(width / v.width, (1.5 * width) / v.height),
      });
    if (p.generation !== previewId || p.seq !== seq) return;
    p.page = pg;
    const tmp = document.createElement('canvas');
    tmp.width = viewport.width;
    tmp.height = viewport.height;
    p.task = pg.render({ canvasContext: tmp.getContext('2d'), viewport });
    await p.task.promise;
    if (p.generation !== previewId || p.seq !== seq) {
      tmp.width = 0;
      return;
    }
    if (p.original) p.original.width = 0;
    c.width = tmp.width;
    c.height = tmp.height;
    p.original = tmp;
    c.hidden = false;
    paintPanel(p);
    const focus = n === anchor.p && Number.isFinite(anchor.pos);
    view.scrollTop = focus
      ? c.clientHeight * anchor.pos - view.clientHeight / 2
      : 0;
    view.scrollLeft =
      view.scrollWidth * (n === p.side.anchor.p ? p.side.anchor.x : 0.5) -
      view.clientWidth / 2;
    pinScroll();
  } catch {
    if (p.seq === seq) cap.textContent = 'Vorschau nicht verfügbar';
  }
}
$('more').onclick = () => more();
