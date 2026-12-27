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

async function redactionOCR(worker, canvas, padded = true) {
  const { data } = await worker.recognize(
    canvas,
    {},
    { text: true, blocks: true },
  );
  const words = [];
  let row = 0;
  for (const block of data.blocks || [])
    for (const paragraph of block.paragraphs || [])
      for (const line of paragraph.lines || []) {
        row++;
        for (const {
          text,
          bbox: { x0, x1, y0, y1 },
        } of line.words || []) {
          const pad = padded ? Math.max(3, (y1 - y0) * 0.16) : 0;
          if (text.trim())
            words.push({
              line: row,
              text: text.trim(),
              x: (x0 - pad) / canvas.width,
              y: (y0 - pad) / canvas.height,
              w: (x1 - x0 + 2 * pad) / canvas.width,
              h: (y1 - y0 + 2 * pad) / canvas.height,
            });
        }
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
    canvas = document.createElement('canvas'),
    patterns = [...$('redPatterns').querySelectorAll('input')],
    view = $('redView'),
    choice = $('redChoice'),
    similar = $('redSimilar'),
    repeat = $('redRepeat'),
    defaults = $('redDefaults'),
    confirmation = $('redConfirm'),
    storageKey = 'pdfCompare.redactionTerms.v1',
    status = (s) => {
      repeat.hidden = true;
      $('redStatus').hidden = false;
      $('redStatus').textContent = s;
    };
  let task,
    doc,
    pages = [],
    marks = new Set(),
    history = [],
    automatic = new Set(),
    book,
    enabled = [],
    drag,
    template,
    selection = [],
    running = false,
    stopped = false,
    terms = '',
    persistent = false;
  try {
    terms = localStorage.getItem(storageKey) || '';
    const saved =
      localStorage.getItem(storageKey + '.patterns')?.split(',') || [];
    enabled = patterns.map((el) => el.value).filter((k) => saved.includes(k));
    if (enabled.includes('people') && saved.includes('peopleExtra'))
      enabled.push('peopleExtra');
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
  function updateToggle() {
    $('redNameOptions').hidden = !$('redPeople').checked;
    $('redToggleRules').textContent = patterns.every((el) => el.checked)
      ? 'Alle abwählen'
      : 'Alle wählen';
  }
  $('redPatterns').onchange = updateToggle;
  $('redToggleRules').onclick = () => {
    const checked = !patterns.every((el) => el.checked);
    for (const input of patterns) input.checked = checked;
    updateToggle();
  };
  $('redList').onclick = () => {
    $('redTerms').value = terms;
    for (const input of patterns) input.checked = enabled.includes(input.value);
    $('redNameMode').value = enabled.includes('peopleExtra')
      ? 'extended'
      : 'context';
    updateToggle();
    listLinks();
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
      listLinks();
    } catch {
      $('redStorage').textContent = 'Liste konnte nicht gelesen werden.';
    }
  };
  function listLinks() {
    const a = $('redTextTab');
    if (a.href) URL.revokeObjectURL(a.href);
    const value = $('redTerms').value;
    a.href = $('redBackup').href = URL.createObjectURL(
      new Blob([value], { type: 'text/plain;charset=utf-8' }),
    );
  }
  $('redTerms').oninput = listLinks;
  defaults.onclose = () => {
    URL.revokeObjectURL($('redTextTab').href);
    $('redTextTab').removeAttribute('href');
    $('redBackup').removeAttribute('href');
  };
  function applyTerms() {
    const next = patternMatches(pages, enabled);
    for (const w of redactionMatches(pages, terms.split('\n'))) next.add(w);
    clearDownload();
    const nextSet = new Set(marks);
    for (const m of automatic) nextSet.delete(m);
    // Keep manual selections independent of the saved list.
    automatic = new Set([...next].filter((w) => !nextSet.has(w)));
    for (const m of automatic) nextSet.add(m);
    marks = nextSet;
    history = [];
    paint();
    status(
      automatic.size + ' automatisch markierte Wörter. Alle Seiten prüfen.',
    );
  }
  $('redApply').onclick = () => {
    enabled = patterns
      .filter((input) => input.checked)
      .map((input) => input.value);
    if (enabled.includes('people') && $('redNameMode').value === 'extended')
      enabled.push('peopleExtra');
    terms = $('redTerms').value.trim();
    savePreferences();
    if (doc) applyTerms();
    defaults.close();
    if (!persistent)
      status('Liste nur für diese Sitzung. Bitte als TXT sichern.');
    else if (!doc) status('Begriffsliste lokal gespeichert.');
  };
  function savePreferences() {
    try {
      localStorage.setItem(storageKey + '.patterns', enabled.join(','));
      if (terms) localStorage.setItem(storageKey, terms);
      else localStorage.removeItem(storageKey);
      persistent = true;
    } catch {
      persistent = false;
    }
  }

  function hint() {
    const mode = view.dataset.tool;
    if (mode === 'area')
      status('Mit einem Finger markieren, mit zwei scrollen oder zoomen.');
    else if (mode === 'text')
      status('Wort antippen oder Text auswählen. Mit zwei Fingern scrollen.');
    else if (mode === 'erase')
      status(
        'Antippen oder Mittelpunkte einrahmen, um Markierungen sofort zu entfernen.',
      );
    else status('Zum Verschieben ziehen. Markierung zum Entfernen antippen.');
  }
  function tool(mode) {
    view.dataset.tool = mode;
    for (const b of editor.querySelectorAll('[data-mode]')) {
      const active = b.dataset.mode === mode;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    }
    hint();
  }
  for (const b of editor.querySelectorAll('[data-mode]'))
    b.onclick = () => tool(b.dataset.mode);
  function box(mark, draft) {
    const { page, x, y, w, h } = mark;
    if (x >= 1 || y >= 1 || x + w <= 0 || y + h <= 0) return;
    const el = add(book.slots[page - 1], 'div');
    if (draft) el.className = 'draft';
    else overlays.set(mark, el);
    Object.assign(el.style, {
      left: x * 100 + '%',
      top: y * 100 + '%',
      width: w * 100 + '%',
      height: h * 100 + '%',
    });
  }
  function preview(draft = [], removing = []) {
    view.querySelectorAll('.draft').forEach((el) => el.remove());
    view
      .querySelectorAll('.removing')
      .forEach((el) => el.classList.remove('removing'));
    for (const m of removing) overlays.get(m)?.classList.add('removing');
    for (const m of draft) box(m, true);
  }
  const overlays = new WeakMap();
  function paint() {
    if (!book) return;
    view.querySelectorAll('.redPaper div').forEach((el) => el.remove());
    for (const m of marks) box(m, false);
    $('redCount').textContent = marks.size + ' markiert';
    $('redUndo').disabled = !history.length;
  }
  function change(added, removed = [], sourceArea = null) {
    const fresh = added.filter((w) => !marks.has(w));
    // A user may explicitly protect a word already selected by a rule.
    // Keep that choice even if the corresponding rule is later turned off.
    const manual = added.filter((w) => automatic.has(w));
    if (!fresh.length && !removed.length && !manual.length) return;
    for (const word of manual) automatic.delete(word);
    clearDownload();
    for (const m of removed) marks.delete(m);
    for (const m of fresh) marks.add(m);
    history.push({ fresh, removed, manual, sourceArea });
    paint();
  }
  $('redUndo').onclick = () => {
    clearDownload();
    const { fresh, removed, manual, sourceArea } = history.pop();
    for (const word of manual) automatic.add(word);
    for (const m of fresh) marks.delete(m);
    for (const m of removed) marks.add(m);
    paint();
    hint();
    if (sourceArea && view.dataset.tool === 'area') offerSearch(sourceArea);
  };
  function offerSearch(area) {
    template = area;
    $('redStatus').hidden = true;
    repeat.textContent = 'Alle Vorkommen schwärzen';
    repeat.hidden = false;
  }
  function reviewMarks(checked) {
    $('redReview').checked = checked;
    view.classList.toggle('review', checked);
  }
  $('redReview').onchange = () => reviewMarks($('redReview').checked);
  function point(e, paper) {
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
    pages[drag.page - 1].forEach((w, i) => {
      const d = Math.hypot(
        Math.max(0, w.x - p.x, p.x - w.x - w.w) * drag.paper.offsetWidth,
        Math.max(0, w.y - p.y, p.y - w.y - w.h) * drag.paper.offsetHeight,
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
    if (view.dataset.tool !== 'text')
      return [
        {
          page: drag.page,
          x: Math.min(x, p.x),
          y: Math.min(y, p.y),
          w: Math.abs(p.x - x),
          h: Math.abs(p.y - y),
        },
      ];
    const i = drag.index,
      j = closest(p);
    if (i < 0 || j < 0) return [];
    return pages[drag.page - 1].slice(Math.min(i, j), Math.max(i, j) + 1);
  }
  function hitAt(page, p) {
    return [...marks].reverse().find((m) => m.page === page && contains(m, p));
  }
  function eraseTargets(rect) {
    if (
      Math.hypot(
        rect.w * drag.paper.offsetWidth,
        rect.h * drag.paper.offsetHeight,
      ) < 5
    ) {
      const hit = hitAt(rect.page, drag.start);
      return hit ? [hit] : [];
    }
    return [...marks].filter(
      (m) =>
        m.page === rect.page &&
        contains(rect, { x: m.x + m.w / 2, y: m.y + m.h / 2 }),
    );
  }
  const handlers = {
    start(e, paper) {
      const page = +paper.dataset.page;
      const start = point(e, paper);
      const index =
        view.dataset.tool === 'text'
          ? pages[page - 1].findIndex((w) => contains(w, start))
          : -1;
      drag = { paper, page, start, index };
      preview(draft(start));
    },
    move(e) {
      if (!drag) return;
      const boxes = draft(point(e, drag.paper));
      preview(
        boxes,
        view.dataset.tool === 'erase' ? eraseTargets(boxes[0]) : [],
      );
    },
    cancel() {
      drag = null;
      preview();
    },
    remove(e, paper) {
      const p = point(e, paper);
      const hit = hitAt(+paper.dataset.page, p);
      if (hit && confirm('Diese Markierung entfernen?')) change([], [hit]);
    },
    end(e) {
      if (!drag) return;
      const paper = drag.paper;
      selection = draft(point(e, paper));
      if (view.dataset.tool === 'erase') {
        const removed = eraseTargets(selection[0]);
        handlers.cancel();
        change([], removed);
        status(
          removed.length
            ? removed.length + ' entfernt. Mit ↶ rückgängig machen.'
            : 'Keine Markierung getroffen.',
        );
        return;
      }
      drag = null;
      preview();
      if (!selection.length) {
        status('Kein Wort getroffen. Bei Bildern „Bereich“ wählen.');
        return;
      }
      if (view.dataset.tool === 'area') {
        const m = selection[0];
        if (m.w * paper.offsetWidth >= 1 && m.h * paper.offsetHeight >= 1) {
          change([m]);
          offerSearch(m);
        }
        return;
      }
      preview(selection);
      $('redSelected').textContent = selection.map((w) => w.text).join(' ');
      $('redSaveHint').textContent = persistent
        ? 'Die Liste bleibt unverschlüsselt in diesem Browser gespeichert.'
        : 'Liste nur für diese Sitzung. Bitte als TXT sichern.';
      choice.showModal();
    },
  };
  choice.onclose = () => paint();
  $('redCancel').onclick = () => choice.close();
  $('redOne').onclick = () => {
    change(selection);
    choice.close();
  };
  $('redAll').onclick = () => markAll(false);
  $('redAllSave').onclick = () => markAll(true);
  function markAll(save) {
    const query = $('redSelected').textContent.replace(
      /^[\p{P}]+|[\p{P}]+$/gu,
      '',
    );
    const term = query || $('redSelected').textContent;
    const found = redactionMatches(pages, [term]);
    change([...new Set([...selection, ...found])]);
    let message = found.length + ' passende Wörter. Alle Seiten prüfen.';
    if (save) {
      const key = redactionKey(term);
      if (!terms.split('\n').some((line) => redactionKey(line) === key))
        terms = terms ? terms + '\n' + term : term;
      savePreferences();
      message += persistent
        ? ' Begriff in der lokalen Liste.'
        : ' Liste nur für diese Sitzung. Bitte als TXT sichern.';
    }
    status(message);
    choice.close();
  }
  repeat.onclick = () => similar.showModal();
  $('redKeep').onclick = () => similar.close();
  $('redFind').onclick = async () => {
    similar.close();
    lockEditor(true);
    try {
      const matches = await findRedactionAreas(
        doc,
        template,
        $('redTolerance').value,
        (n) => progress('Suche ähnliche Bereiche', n),
      );
      if (stopped) throw new Error('Abbruch');
      if (!matches) {
        status(
          'Vorlage zu klein oder zu gleichförmig. Nur die Auswahl wurde markiert.',
        );
        return;
      }
      if (!matches.length) {
        offerSearch(template);
        repeat.textContent = 'Keine weiteren Treffer · Erneut suchen';
        return;
      }
      change(matches, [], template);
      status(
        (matches.length === 1
          ? '1 weiterer Bereich'
          : matches.length + ' weitere Bereiche') +
          ' markiert. Alle Seiten prüfen.',
      );
    } catch {
      status(
        (stopped ? 'Suche abgebrochen.' : 'Suche fehlgeschlagen.') +
          ' Nur die Auswahl wurde markiert.',
      );
    } finally {
      lockEditor(false);
    }
  };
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
  function resetEditor() {
    clearDownload();
    book?.close();
    book = null;
    task?.destroy().catch(() => {});
    task = doc = drag = template = null;
    pages = [];
    history = [];
    automatic = new Set();
    selection = [];
    marks.clear();

    canvas.width = canvas.height = 0;
    $('redSelected').textContent = '';
    editor.classList.remove('editing');
    $('redStart').hidden = false;
    $('redTools').hidden = view.hidden = $('redActions').hidden = true;
  }
  $('redact').onclick = () => {
    status(terms || enabled.length ? 'Automatische Markierung aktiv.' : '');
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
  for (const dialog of [editor, choice, similar, defaults, confirmation]) {
    dialog.onkeydown = (e) => {
      e.stopPropagation();
      if (
        dialog !== editor ||
        !book ||
        running ||
        /INPUT|SELECT/.test(e.target.tagName)
      )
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
  $('redFile').onchange = (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    openRedaction(f);
  };
  async function openRedaction(f) {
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
      const sizes = [];
      for (let n = 1; n <= doc.numPages; n++) {
        progress(reader ? 'OCR' : 'Lese Text', n);
        const pg = await doc.getPage(n);
        let words;
        try {
          const size = pg.getViewport({ scale: 1 });
          sizes.push(size);
          // Apply pending PDF 1.7 redactions conservatively by their bounding
          // rectangles. Other annotation appearances never enter the raster.
          for (const a of await pg.getAnnotations()) {
            if (a.subtype !== 'Redact') continue;
            const [x, y] = size.convertToViewportPoint(a.rect[0], a.rect[1]);
            const [r, b] = size.convertToViewportPoint(a.rect[2], a.rect[3]);
            marks.add({
              page: n,
              x: Math.min(x, r) / size.width,
              y: Math.min(y, b) / size.height,
              w: Math.abs(r - x) / size.width,
              h: Math.abs(b - y) / size.height,
            });
          }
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
      reviewMarks(true);
      tool('move');
      book = redactionView(doc, sizes, handlers);
      if (terms || enabled.length) applyTerms();
      else paint();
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
  }
  // Opening and saving each use a fresh user gesture, even after long OCR jobs.
  const link = $('redDownload');
  function clearDownload() {
    if ($('redResult').hidden) return;
    URL.revokeObjectURL(link.href);
    link.removeAttribute('href');
    $('redOpen').removeAttribute('href');
    $('redResult').hidden = true;
    hint();
  }
  $('redExport').onclick = () => {
    hint();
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
    let reader;
    lockEditor(true);
    try {
      const byPage = new Map();
      for (const m of marks) {
        if (!byPage.has(m.page)) byPage.set(m.page, []);
        byPage.get(m.page).push(m);
      }
      if ($('redSearchable').checked) {
        status('Starte neue OCR für die geschwärzte Kopie …');
        reader = await startReader();
      }
      const result = await redactedPdf(
        doc,
        byPage,
        (n) => progress(reader ? 'Erstelle PDF mit OCR' : 'Erstelle PDF', n),
        reader?.worker,
      );
      if (!stopped) {
        $('redOpen').href = link.href = URL.createObjectURL(result);
        $('redResult').hidden = false;
        $('redOpen').focus();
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
      if (reader) {
        URL.revokeObjectURL(reader.url);
        await reader.worker.terminate().catch(() => {});
      }
      lockEditor(false);
    }
  };
  return openRedaction;
}
const openSharedRedaction = setupRedaction();
