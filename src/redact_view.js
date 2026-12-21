// Fixed page slots keep scroll geometry stable while off-screen bitmaps are
// discarded. Render at most one page at a time, starting with the visible one.
function redactionView(doc, sizes, handlers) {
  const view = $('redView'),
    num = $('redNum');
  const slots = sizes.map(({ width, height }, i) => {
    const el = add(view, 'div');
    el.className = 'redPaper';
    el.dataset.page = i + 1;
    el.style.aspectRatio = width + '/' + height;
    el.style.setProperty('--ratio', width / height);
    el.setAttribute('aria-label', 'Seite ' + (i + 1));
    return el;
  });
  let current = 1,
    closed = false,
    rendering = false,
    zoom = 1,
    fit = 'height';
  const near = new Set();
  function release(el) {
    const c = el.querySelector('canvas');
    if (c) {
      c.width = c.height = 0;
      c.remove();
    }
  }
  async function render() {
    if (rendering || closed) return;
    rendering = true;
    try {
      while (!closed) {
        const el = [...near]
          .filter((e) => !e.querySelector('canvas') && !e.dataset.error)
          .sort(
            (a, b) =>
              Math.abs(+a.dataset.page - current) -
              Math.abs(+b.dataset.page - current),
          )[0];
        if (!el) break;
        const c = document.createElement('canvas');
        let pg;
        try {
          pg = await doc.getPage(+el.dataset.page);
          await redactionRaster(pg, c, 2200000);
          if (!closed && near.has(el)) el.prepend(c);
          else c.width = c.height = 0;
        } catch {
          if (!closed)
            el.dataset.error = 'Seite konnte nicht angezeigt werden.';
        } finally {
          pg?.cleanup();
        }
      }
    } finally {
      rendering = false;
    }
  }
  const visible = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const el = entry.target;
        if (entry.isIntersecting) near.add(el);
        else {
          near.delete(el);
          release(el);
        }
      }
      render();
    },
    { root: view, rootMargin: '260px 0px' },
  );
  function select(n) {
    current = n;
    if (document.activeElement !== num) num.value = n;
    $('redPrev').disabled = n === 1;
    $('redNext').disabled = n === slots.length;
  }
  function jump(n) {
    if (!Number.isInteger(n) || !slots[n - 1]) {
      num.value = current;
      return;
    }
    select(n);
    view.scrollTop = slots[n - 1].offsetTop - slots[0].offsetTop;
  }
  num.max = sizes.length;
  $('redTotal').textContent = '/ ' + sizes.length;
  $('redPrev').onclick = () => jump(current - 1);
  $('redNext').onclick = () => jump(current + 1);
  num.onchange = () => jump(Number(num.value));
  view.onscroll = () => {
    if (closed) return;
    const frame = view.getBoundingClientRect();
    const slot = zoomPage(view, frame.top + Math.min(90, frame.height * 0.25));
    select(
      view.scrollTop > 0 &&
        view.scrollHeight - view.scrollTop - view.clientHeight < 2
        ? slots.length
        : +slot.dataset.page,
    );
  };
  function layout() {
    const padding = parseFloat(getComputedStyle(view).paddingLeft) * 2;
    const base = fit === 'width' ? view.clientWidth : view.clientHeight;
    view.style.setProperty(
      '--paper-size',
      Math.max(1, base - padding) * zoom + 'px',
    );
    view.classList.toggle('fitHeight', fit === 'height');
    $('redFit').value = zoom === 1 ? fit : 'custom';
    $('redMinus').disabled = zoom <= 0.4;
    $('redPlus').disabled = zoom >= 6;
  }
  function anchor(x, y) {
    const slot = zoomPage(view, y);
    const start = slot.getBoundingClientRect();
    const u = (x - start.left) / start.width,
      v = (y - start.top) / start.height;
    const initial = zoom;
    return (cx, cy, factor) => {
      const next = Math.min(6, Math.max(0.4, initial * factor));
      if (zoom !== next) {
        zoom = next;
        layout();
      }
      const rect = slot.getBoundingClientRect();
      view.scrollBy(
        rect.left + rect.width * u - cx,
        rect.top + rect.height * v - cy,
      );
    };
  }
  function scale(factor) {
    const rect = view.getBoundingClientRect();
    const x = rect.left + rect.width / 2,
      y = rect.top + rect.height / 2;
    anchor(x, y)(x, y, factor);
  }
  $('redMinus').onclick = () => scale(1 / 1.25);
  $('redPlus').onclick = () => scale(1.25);
  $('redFit').onchange = (e) => {
    zoom = 1;
    fit = e.target.value;
    layout();
    jump(current);
    view.scrollLeft = 0;
  };
  const resize = new ResizeObserver(() => {
    if (closed) return;
    const el = slots[current - 1];
    const frame = view.getBoundingClientRect();
    const old = el.getBoundingClientRect();
    const fraction = (frame.top - old.top) / old.height;
    layout();
    const rect = el.getBoundingClientRect();
    view.scrollTop += rect.top + fraction * rect.height - frame.top;
  });
  // Once a second pointer arrives the entire gesture belongs to navigation.
  // Lifting either finger must never finish the interrupted box or text range.
  const fingers = new Map();
  let gesture;
  function geometry() {
    const [a, b = a] = fingers.values();
    return {
      x: (a.clientX + b.clientX) / 2,
      y: (a.clientY + b.clientY) / 2,
      span: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
    };
  }
  view.onpointerdown = (e) => {
    if (e.button !== 0 || view.inert) return;
    const slot = e.target.closest('.redPaper');
    fingers.set(e.pointerId, e);
    view.setPointerCapture(e.pointerId);
    if (fingers.size > 1 || !slot || view.dataset.tool === 'move') {
      handlers.cancel();
      const { x, y, span } = geometry();
      gesture = {
        span,
        move: anchor(x, y),
        x,
        y,
        slot,
        tap: fingers.size === 1,
      };
    } else if (slot.querySelector('canvas')) handlers.start(e, slot);
  };
  view.onpointermove = (e) => {
    if (!fingers.has(e.pointerId)) return;
    fingers.set(e.pointerId, e);
    if (!gesture) {
      handlers.move(e);
      return;
    }
    if (fingers.size > 2 || (gesture.span && fingers.size < 2)) return;
    const { x, y, span } = geometry();
    if (Math.hypot(x - gesture.x, y - gesture.y) > 4) gesture.tap = false;
    gesture.move(x, y, gesture.span ? span / gesture.span : 1);
  };
  view.onpointerup = (e) => {
    if (!fingers.delete(e.pointerId)) return;
    if (!gesture) handlers.end(e);
    else if (gesture.tap && gesture.slot) handlers.remove(e, gesture.slot);
    if (!fingers.size) gesture = null;
  };
  view.onlostpointercapture = view.onpointercancel = (e) => {
    if (!fingers.delete(e.pointerId)) return;
    handlers.cancel();
    if (!fingers.size) gesture = null;
  };
  layout();
  view.scrollTo(0, 0);
  select(1);
  for (const slot of slots) visible.observe(slot);
  resize.observe(view);
  return {
    slots,
    close() {
      closed = true;
      resize.disconnect();
      visible.disconnect();
      view.onpointerdown =
        view.onpointermove =
        view.onpointerup =
        view.onpointercancel =
        view.onlostpointercapture =
        view.onscroll =
          null;
      for (const id of ['redPrev', 'redNext', 'redPlus', 'redMinus'])
        $(id).onclick = null;
      num.onchange = $('redFit').onchange = null;
      slots.forEach(release);
      view.replaceChildren();
    },
  };
}
