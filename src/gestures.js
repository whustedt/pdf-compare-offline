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
        centerPanes();
      } else {
        bookZoom = zoomValue;
        for (const b of books) {
          b.style.setProperty('--book-width', bookZoom + '%');
          b.scrollLeft = (b.scrollWidth - b.clientWidth) / 2;
        }
        if (activeHit) selectHit(activeHit);
      }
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
