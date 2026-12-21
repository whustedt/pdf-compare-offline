let preloadTimer,
  warmed = [];
function clearPreload(keepCurrent = false) {
  clearTimeout(preloadTimer);
  for (const { pg, k } of warmed) {
    if (!keepCurrent || panels[k]?.n !== pg.pageNumber) pg.cleanup();
  }
  warmed = [];
}
function releasePanels() {
  for (const p of panels) {
    p.task?.cancel();
    p.page?.cleanup();
    p.seq++;
    p.c.width = 0;
    if (p.original) p.original.width = 0;
  }
}
function preloadNext() {
  clearPreload(true);
  const generation = previewId;
  preloadTimer = setTimeout(() => {
    const next = nextPending();
    if (next < 0 || !source.open || generation !== previewId) return;
    item(changes[next]).sides.forEach(async ({ anchor }, k) => {
      if (anchor.p === panels[k].n) return;
      try {
        const pg = await docs[k].getPage(anchor.p);
        if (generation !== previewId) return;
        warmed.push({ pg, k });
        await pg.getOperatorList();
      } catch {
        /* Rendering on demand still handles errors. */
      }
    });
  }, 350);
}
// Page labels do not scale. Anchor to the page slot under the pinch, not
// a fraction of the full scroll height or the currently selected hit.
function zoomPage(view, y) {
  if (view.classList.contains('paperView')) return view.firstElementChild;
  const slots = view.querySelectorAll(':scope > div');
  let low = 0,
    high = slots.length - 1;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (slots[mid].getBoundingClientRect().bottom < y) low = mid + 1;
    else high = mid;
  }
  return slots[low];
}
function pinchAnchors(views, target, [a, b]) {
  const active = views.find((v) => v.contains(target)) || views[0];
  const rect = active.getBoundingClientRect();
  const x = ((a.clientX + b.clientX) / 2 - rect.left) / rect.width;
  const y = ((a.clientY + b.clientY) / 2 - rect.top) / rect.height;
  // Each PDF may be scrolled to a different page. Remember both independently.
  return views.map((view) => {
    const frame = view.getBoundingClientRect();
    const left = frame.left + x * frame.width,
      top = frame.top + y * frame.height;
    const page = zoomPage(view, top);
    const start = page?.getBoundingClientRect();
    if (!start?.width || !start.height) return null;
    const u = (left - start.left) / start.width,
      v = (top - start.top) / start.height;
    return () => {
      const current = page.getBoundingClientRect();
      view.scrollLeft += current.left + current.width * u - left;
      view.scrollTop += current.top + current.height * v - top;
    };
  });
}

// Leave one-finger scrolling to the browser. Pinching scales both documents.
function gestures(el, detailView) {
  let start, pinch;
  const distance = ([a, b]) =>
    Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  el.addEventListener(
    'touchstart',
    (e) => {
      const t = e.touches[0];
      start =
        e.touches.length === 1
          ? { x: t.clientX, y: t.clientY, time: e.timeStamp }
          : null;
      pinch =
        e.touches.length === 2
          ? {
              span: distance(e.touches),
              anchors: pinchAnchors(
                detailView ? panels.map((p) => p.view) : books,
                e.target,
                e.touches,
              ),
              zoom: detailView ? parseInt($('magnify').value) : bookZoom,
            }
          : null;
    },
    { passive: true },
  );
  el.addEventListener(
    'touchmove',
    (e) => {
      if (!pinch || e.touches.length !== 2 || !pinch.span) return;
      e.preventDefault();
      const zoomValue = Math.max(
        100,
        Math.min(
          200,
          Math.round((pinch.zoom * distance(e.touches)) / pinch.span),
        ),
      );
      if (detailView) {
        panes.style.setProperty('--size', zoomValue + '%');
        const select = $('magnify');
        select.value = String(zoomValue);
        if (select.selectedIndex < 0) {
          let option = select.querySelector('[data-pinch]');
          if (!option) {
            option = add(select, 'option');
            option.dataset.pinch = 'true';
          }
          option.value = zoomValue;
          option.textContent = zoomValue + ' %';
          option.selected = true;
        }
      } else {
        bookZoom = zoomValue;
        for (const b of books)
          b.style.setProperty('--book-width', bookZoom + '%');
      }
      for (const restore of pinch.anchors) restore?.();
      if (detailView) pinScroll();
      else pinBooks();
    },
    { passive: false },
  );
  el.addEventListener('touchend', (e) => {
    if (start && !e.touches.length && e.timeStamp - start.time < 550) {
      const t = e.changedTouches[0],
        dx = t.clientX - start.x,
        dy = t.clientY - start.y;
      if (
        Math.abs(dx) > Math.max(68, Math.abs(dy) * 2.5) &&
        (detailView ? $('magnify').value === '100' : bookZoom === 100)
      ) {
        if (detailView) openNextPending(dx < 0 ? 1 : -1);
        else stepHit(dx < 0 ? 1 : -1);
      }
    }
    start = pinch = null;
  });
  el.addEventListener('touchcancel', () => {
    start = pinch = null;
  });
}
let bookZoom = 100;
gestures(panes, true);
books.forEach((b) => gestures(b, false));
