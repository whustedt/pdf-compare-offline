// Coordinates are fractions of the rotated, cropped viewport. Keep complete
// words on partial matches: PDF text runs only expose the total advance.
function redactionWords(content, viewport) {
  const ctx = document.createElement('canvas').getContext('2d');
  const words = [];
  for (const item of content.items) {
    if (!item.str?.trim()) continue;
    const style = content.styles[item.fontName];
    const [a, b, c, d, x, y] = pdf.Util.transform(
      viewport.transform,
      item.transform,
    );
    const length = Math.hypot(a, b);
    const h = Math.hypot(c, d);
    if (!length || !h || !item.width || style?.vertical) continue;
    const ux = a / length,
      uy = b / length;
    ctx.font = '100px ' + (style?.fontFamily || 'sans-serif');
    const full = ctx.measureText(item.str).width;
    if (!full) continue;
    const width = item.width * viewport.scale * viewport.userUnit;
    const ascent = Math.max(1, style?.ascent || 0);
    const descent = Math.max(0.32, -style?.descent || 0);
    for (const match of item.str.matchAll(/\S+/gu)) {
      const text = match[0];
      const advance = (i) =>
        (width * ctx.measureText(item.str.slice(0, i)).width) / full;
      let start = advance(match.index),
        end = advance(match.index + text.length);
      if (item.dir === 'rtl') [start, end] = [width - end, width - start];
      const xs = [],
        ys = [];
      for (const along of [start - h * 0.18, end + h * 0.18]) {
        for (const up of [-descent, ascent]) {
          xs.push((x + along * ux + c * up) / viewport.width);
          ys.push((y + along * uy + d * up) / viewport.height);
        }
      }
      words.push({
        text,
        x: Math.min(...xs),
        y: Math.min(...ys),
        w: Math.max(...xs) - Math.min(...xs),
        h: Math.max(...ys) - Math.min(...ys),
      });
    }
  }
  return words;
}

async function redactionOCR(worker, canvas) {
  const { data } = await worker.recognize(
    canvas,
    {},
    { text: true, blocks: true },
  );
  const words = [];
  for (const block of data.blocks || [])
    for (const paragraph of block.paragraphs || [])
      for (const line of paragraph.lines || [])
        for (const {
          text,
          bbox: { x0, x1, y0, y1 },
        } of line.words || []) {
          const pad = Math.max(3, (y1 - y0) * 0.16);
          if (text.trim())
            words.push({
              text: text.trim(),
              x: (x0 - pad) / canvas.width,
              y: (y0 - pad) / canvas.height,
              w: (x1 - x0 + 2 * pad) / canvas.width,
              h: (y1 - y0 + 2 * pad) / canvas.height,
            });
        }
  return words;
}

// Match independently of PDF run boundaries, including split e-mail addresses.
function redactionKey(text) {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/[\s\u00ad\u200b]/gu, '');
}
function redactionMatches(pages, terms) {
  const needles = new Set(terms.map(redactionKey).filter(Boolean));
  const result = [];
  if (!needles.size) return result;
  for (const words of pages) {
    const text = words.map((w) => w.key).join('');
    const hits = new Set();
    for (const needle of needles) {
      let i = 0;
      for (
        let pos = text.indexOf(needle);
        pos >= 0;
        pos = text.indexOf(needle, pos + 1)
      ) {
        while (words[i].end <= pos) i++;
        for (
          let j = i;
          j < words.length && words[j].start < pos + needle.length;
          j++
        )
          hits.add(words[j]);
      }
    }
    result.push(...hits);
  }
  return result;
}

function setupRedaction() {
  const editor = $('redactor'),
    paper = $('redPaper'),
    canvas = $('redCanvas'),
    view = $('redView'),
    choice = $('redChoice'),
    defaults = $('redDefaults'),
    confirmation = $('redConfirm'),
    storageKey = 'pdfCompare.redactionTerms.v1',
    status = (s) => ($('redStatus').textContent = s);
  let task,
    doc,
    pages = [],
    marks = new Set(),
    history = [],
    automatic = [],
    number = 1,
    magnification = 1,
    drag,
    selection = [],
    running = false,
    stopped = false,
    terms = '',
    persistent = false;
  try {
    terms = localStorage.getItem(storageKey) || '';
    persistent = true;
  } catch {
    /* Opaque data URLs do not have local storage. */
  }

  function storageHint() {
    $('redStorage').textContent =
      (persistent
        ? 'Unverschlüsselt in diesem Browser gespeichert.'
        : 'Browserspeicher gesperrt. Liste nur für diese Sitzung. Bitte als TXT sichern.') +
      ' TXT-Dateien enthalten Klartext. Änderungen ersetzen die automatischen Markierungen.';
  }
  $('redList').onclick = () => {
    $('redTerms').value = terms;
    storageHint();
    defaults.showModal();
  };
  $('redDismiss').onclick = () => defaults.close();
  $('redImport').onclick = () => $('redTxt').click();
  $('redTxt').onchange = async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      $('redTerms').value = await f.text();
    } catch {
      $('redStorage').textContent = 'Liste konnte nicht gelesen werden.';
    }
  };
  $('redBackup').onclick = () =>
    download(
      'Begriffsliste.txt',
      $('redTerms').value,
      'text/plain;charset=utf-8',
    );
  function applyTerms() {
    const next = redactionMatches(pages, terms.split('\n'));
    clearDownload();
    const nextSet = new Set(marks);
    for (const m of automatic) nextSet.delete(m);
    // Keep manual selections independent of the saved list.
    automatic = next.filter((w) => !nextSet.has(w));
    for (const m of automatic) nextSet.add(m);
    marks = nextSet;
    history = [];
    paint();
    status(
      automatic.length + ' Wortmarkierungen aus der Liste. Alle Seiten prüfen.',
    );
  }
  $('redApply').onclick = () => {
    terms = $('redTerms').value.trim();
    try {
      if (terms) localStorage.setItem(storageKey, terms);
      else localStorage.removeItem(storageKey);
      persistent = true;
    } catch {
      persistent = false;
    }
    if (doc) applyTerms();
    defaults.close();
    if (!persistent)
      status('Liste nur für diese Sitzung. Bitte als TXT sichern.');
    else if (!doc) status('Begriffsliste lokal gespeichert.');
  };

  function hint() {
    const tool = paper.dataset.tool;
    if (tool === 'area') status('Rechteck über den gesamten Bereich ziehen.');
    else if (tool === 'move')
      status('Seite verschieben. Markierung antippen zum Entfernen.');
    else
      status(
        pages[number - 1]?.length
          ? 'Wort antippen oder über mehrere Wörter ziehen.'
          : 'Kein Text erkannt. Bereich wählen oder mit OCR öffnen.',
      );
  }
  function tool(mode) {
    paper.dataset.tool = mode;
    for (const b of editor.querySelectorAll('[data-mode]')) {
      const active = b.dataset.mode === mode;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    }
    hint();
  }
  for (const b of editor.querySelectorAll('[data-mode]'))
    b.onclick = () => tool(b.dataset.mode);
  function box({ x, y, w, h }, draft) {
    if (x >= 1 || y >= 1 || x + w <= 0 || y + h <= 0) return;
    const el = add(paper, 'div');
    if (draft) el.className = 'draft';
    Object.assign(el.style, {
      left: x * 100 + '%',
      top: y * 100 + '%',
      width: w * 100 + '%',
      height: h * 100 + '%',
    });
  }
  function paint(draft = []) {
    paper.querySelectorAll('div').forEach((el) => el.remove());
    for (const m of marks) if (m.page === number) box(m);
    for (const m of draft) box(m, true);
    $('redCount').textContent = marks.size + ' markiert';
    $('redUndo').disabled = !history.length;
  }
  function change(added, removed = []) {
    const fresh = added.filter((w) => !marks.has(w));
    if (!fresh.length && !removed.length) return;
    clearDownload();
    for (const m of removed) marks.delete(m);
    for (const m of fresh) marks.add(m);
    history.push({ fresh, removed });
    paint();
  }
  $('redUndo').onclick = () => {
    clearDownload();
    const { fresh, removed } = history.pop();
    for (const m of fresh) marks.delete(m);
    for (const m of removed) marks.add(m);
    paint();
    hint();
  };
  $('redReview').onchange = () =>
    paper.classList.toggle('review', $('redReview').checked);
  function point(e) {
    const rect = paper.getBoundingClientRect();
    const clamp = (v) => Math.min(1, Math.max(0, v));
    return {
      x: clamp((e.clientX - rect.left) / rect.width),
      y: clamp((e.clientY - rect.top) / rect.height),
    };
  }
  function contains(m, p) {
    return p.x >= m.x && p.x <= m.x + m.w && p.y >= m.y && p.y <= m.y + m.h;
  }
  function closest(p) {
    let best = -1,
      distance = Infinity;
    pages[number - 1].forEach((w, i) => {
      const d = Math.hypot(
        Math.max(0, w.x - p.x, p.x - w.x - w.w) * canvas.width,
        Math.max(0, w.y - p.y, p.y - w.y - w.h) * canvas.height,
      );
      if (d < distance) {
        best = i;
        distance = d;
      }
    });
    return best;
  }
  function draft(p) {
    const { x, y } = drag.start;
    if (paper.dataset.tool === 'area')
      return [
        {
          page: number,
          x: Math.min(x, p.x),
          y: Math.min(y, p.y),
          w: Math.abs(p.x - x),
          h: Math.abs(p.y - y),
        },
      ];
    const i = drag.index,
      j = closest(p);
    if (i < 0 || j < 0) return [];
    return pages[number - 1].slice(Math.min(i, j), Math.max(i, j) + 1);
  }
  paper.onpointerdown = (e) => {
    if (
      !e.isPrimary ||
      e.button !== 0 ||
      running ||
      paper.dataset.tool === 'move'
    )
      return;
    const start = point(e);
    const index =
      paper.dataset.tool === 'text'
        ? pages[number - 1].findIndex((w) => contains(w, start))
        : -1;
    drag = { id: e.pointerId, start, index };
    paper.setPointerCapture(e.pointerId);
    paint(draft(start));
  };
  paper.onpointermove = (e) => {
    if (drag?.id === e.pointerId) paint(draft(point(e)));
  };
  paper.onlostpointercapture = paper.onpointercancel = () => {
    if (drag) {
      drag = null;
      paint();
    }
  };
  paper.onclick = (e) => {
    if (paper.dataset.tool !== 'move') return;
    const p = point(e);
    const hit = [...marks]
      .reverse()
      .find((m) => m.page === number && contains(m, p));
    if (hit && confirm('Diese Markierung entfernen?')) change([], [hit]);
  };
  paper.onpointerup = (e) => {
    if (drag?.id !== e.pointerId) return;
    selection = draft(point(e));
    drag = null;
    paint();
    if (!selection.length) {
      status('Kein Wort getroffen. Bei Bildern „Bereich“ wählen.');
      return;
    }
    if (paper.dataset.tool === 'area') {
      const m = selection[0];
      if (m.w * canvas.width >= 1 && m.h * canvas.height >= 1) change([m]);
      return;
    }
    paint(selection);
    $('redSelected').textContent = selection.map((w) => w.text).join(' ');
    choice.showModal();
  };
  choice.onclose = () => paint();
  $('redCancel').onclick = () => choice.close();
  $('redOne').onclick = () => {
    change(selection);
    choice.close();
  };
  $('redAll').onclick = () => {
    const query = $('redSelected').textContent.replace(
      /^[\p{P}]+|[\p{P}]+$/gu,
      '',
    );
    const found = redactionMatches(pages, [
      query || $('redSelected').textContent,
    ]);
    change([...new Set([...selection, ...found])]);
    status(found.length + ' passende Wörter. Alle Seiten prüfen.');
    choice.close();
  };
  function zoomPage(step) {
    magnification = Math.min(5, Math.max(1, magnification + step));
    paper.style.width =
      'min(' + magnification * 100 + '%, ' + magnification * 900 + 'px)';
    $('redMinus').disabled = magnification === 1;
    $('redPlus').disabled = magnification === 5;
  }
  $('redMinus').onclick = () => zoomPage(-0.5);
  $('redPlus').onclick = () => zoomPage(0.5);
  function lockEditor(value) {
    running = value;
    for (const id of [
      'redHead',
      'redTools',
      'redStart',
      'redView',
      'redActions',
    ])
      $(id).inert = value;
    $('redStop').hidden = !value;
    $('redStop').disabled = false;
    stopped = false;
  }
  $('redStop').onclick = () => {
    stopped = true;
    $('redStop').disabled = true;
    status('Stoppe nach dieser Seite …');
  };
  function progress(label, n) {
    if (stopped) throw new Error('Abbruch');
    status(label + ' · Seite ' + n + ' von ' + doc.numPages);
  }
  async function display(n) {
    const pg = await doc.getPage(n);
    try {
      await redactionRaster(pg, canvas);
    } finally {
      pg.cleanup();
    }
    number = n;
    $('redNum').value = n;
    $('redPrev').disabled = n === 1;
    $('redNext').disabled = n === doc.numPages;
    view.scrollTo(0, 0);
    paint();
    hint();
  }
  async function navigate(n) {
    if (running) return;
    if (!Number.isInteger(n) || n < 1 || n > doc.numPages) {
      $('redNum').value = number;
      return;
    }
    lockEditor(true);
    $('redStop').hidden = true;
    try {
      await display(n);
    } catch {
      resetEditor();
      status('Seite konnte nicht dargestellt werden. Dokument geschlossen.');
    } finally {
      lockEditor(false);
    }
  }
  $('redPrev').onclick = () => navigate(number - 1);
  $('redNext').onclick = () => navigate(number + 1);
  $('redNum').onchange = (e) => navigate(Number(e.target.value));
  function resetEditor() {
    clearDownload();
    task?.destroy().catch(() => {});
    task = doc = drag = null;
    pages = [];
    history = [];
    automatic = [];
    selection = [];
    marks.clear();
    number = magnification = 1;
    canvas.width = canvas.height = 0;
    paper.replaceChildren(canvas);
    paper.classList.remove('review');
    $('redReview').checked = false;
    $('redSelected').textContent = '';
    editor.classList.remove('editing');
    $('redStart').hidden = false;
    $('redTools').hidden = view.hidden = $('redActions').hidden = true;
  }
  $('redact').onclick = () => {
    status(terms ? 'Begriffsliste aktiv.' : '');
    editor.showModal();
  };
  $('redClose').onclick = () => {
    if (
      running ||
      (marks.size && !confirm('Schließen und Markierungen verwerfen?'))
    )
      return;
    resetEditor();
    editor.close();
  };
  editor.oncancel = (e) => {
    e.preventDefault();
    $('redClose').click();
  };
  for (const dialog of [editor, choice, defaults, confirmation]) {
    dialog.onkeydown = (e) => {
      e.stopPropagation();
      if (dialog !== editor || running || /INPUT|SELECT/.test(e.target.tagName))
        return;
      if (e.key === 'ArrowRight') $('redNext').click();
      if (e.key === 'ArrowLeft') $('redPrev').click();
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        $('redUndo').click();
      }
    };
  }
  $('redPick').onclick = () => $('redFile').click();
  $('redFile').onchange = async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f || running) return;
    let reader;
    lockEditor(true);
    try {
      status('Öffne PDF …');
      task = openLocalPdf(await f.arrayBuffer(), f.name);
      doc = await task.promise;
      if ($('redSource').value === 'ocr') {
        status('Starte lokale Texterkennung …');
        reader = await startReader();
      }
      for (let n = 1; n <= doc.numPages; n++) {
        progress(reader ? 'OCR' : 'Lese Text', n);
        const pg = await doc.getPage(n);
        let words;
        try {
          if (reader) {
            await redactionRaster(pg, canvas);
            words = await redactionOCR(reader.worker, canvas);
            canvas.width = canvas.height = 0;
          } else {
            words = redactionWords(
              await pg.getTextContent(),
              pg.getViewport({ scale: 1 }),
            );
          }
        } finally {
          pg.cleanup();
        }
        let offset = 0;
        for (const word of words) {
          word.page = n;
          word.key = redactionKey(word.text);
          word.start = offset;
          offset += word.key.length;
          word.end = offset;
        }
        pages.push(words);
      }
      progress('Öffne', 1);
      editor.classList.add('editing');
      $('redStart').hidden = true;
      $('redTools').hidden = view.hidden = $('redActions').hidden = false;
      $('redNum').max = doc.numPages;
      $('redTotal').textContent = '/ ' + doc.numPages;
      zoomPage(0);
      tool(pages[0].length ? 'text' : 'area');
      await display(1);
      if (stopped) throw new Error('Abbruch');
      if (terms) applyTerms();
    } catch {
      resetEditor();
      status(
        stopped
          ? 'Öffnen abgebrochen.'
          : 'PDF konnte nicht gelesen werden. Datei, Passwort und Textquelle prüfen.',
      );
    } finally {
      if (reader) {
        URL.revokeObjectURL(reader.url);
        await reader.worker.terminate().catch(() => {});
      }
      lockEditor(false);
    }
  };
  // Keep a direct, user-activated download available on iOS if the automatic
  // download loses its user gesture during a long export.
  const link = $('redDownload');
  function clearDownload() {
    if (link.hidden) return;
    URL.revokeObjectURL(link.href);
    link.removeAttribute('href');
    link.hidden = true;
    hint();
  }
  $('redExport').onclick = () => {
    clearDownload();
    $('redSummary').textContent = marks.size
      ? marks.size +
        ' Markierungen auf ' +
        new Set([...marks].map((m) => m.page)).size +
        ' von ' +
        doc.numPages +
        ' Seiten.'
      : 'Achtung, keine Schwärzungen gesetzt. Sichtbare Inhalte bleiben erhalten.';
    confirmation.showModal();
  };
  $('redBack').onclick = () => confirmation.close();
  $('redSave').onclick = async () => {
    confirmation.close();
    lockEditor(true);
    try {
      const byPage = new Map();
      for (const m of marks) {
        if (!byPage.has(m.page)) byPage.set(m.page, []);
        byPage.get(m.page).push(m);
      }
      const result = await redactedPdf(doc, byPage, (n) =>
        progress('Erstelle PDF', n),
      );
      if (!stopped) {
        link.href = URL.createObjectURL(result);
        link.hidden = false;
        link.click();
      }
      status(
        stopped
          ? 'Export abgebrochen.'
          : 'Kopie erstellt. Vor Weitergabe prüfen.',
      );
    } catch {
      status(
        stopped
          ? 'Export abgebrochen.'
          : 'Export fehlgeschlagen. Aktuellen Browser und freien Speicher prüfen.',
      );
    } finally {
      lockEditor(false);
    }
  };
}
setupRedaction();
