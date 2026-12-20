async function compare(n) {
  const pages = await Promise.all(
    docs.map((d, k) => {
      const actual = pagePairs[n - 1][k];
      return actual ? d.getPage(actual) : null;
    }),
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
  stopSearch = false;
  if (search) {
    $('seek').disabled = false;
    $('seek').textContent = 'Suche stoppen';
  }
  try {
    for (let j = 0; j < (search ? max : 1); j++) {
      if (stopSearch) {
        msg('Suche gestoppt');
        return;
      }
      const p = ((n + j - 1) % max) + 1;
      msg('Vergleiche Seite ' + p + ' von ' + max + ' …');
      const r = await compare(p);
      if (stopSearch) {
        msg('Suche gestoppt');
        return;
      }
      if (search && !r.note && !r.count) continue;
      page = p;
      num.value = p;
      $('pairLabel').textContent = pairName(p);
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
$('seek').onclick = () => (busy ? (stopSearch = true) : show(page + 1, true));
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
