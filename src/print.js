function reportGroups() {
  return $('onlyRelevant').checked
    ? changes.filter((g) => state(g) === 'Relevant')
    : changes;
}
function reportHeader(body, groups) {
  add(body, 'h1', 'APP_DISPLAY_NAME · Prüfbericht');
  add(
    body,
    'p',
    new Date().toLocaleString('de-DE') +
      ' · ' +
      groups.length +
      ' von ' +
      changes.length +
      ' Fundstellen' +
      ($('onlyRelevant').checked ? ' · nur Relevant' : ''),
  );
  names.forEach((name, k) =>
    add(body, 'p', (k ? 'B · ' : 'A · ') + name + ' · SHA-256 ' + fileIds[k]),
  );
  const counts = new Map();
  for (const g of groups) counts.set(state(g), (counts.get(state(g)) || 0) + 1);
  add(
    body,
    'p',
    Array.from(counts, ([name, count]) => name + ' ' + count).join(' · '),
  );
  add(body, 'p', detail.textContent);
  add(
    body,
    'p',
    $('edges').checked ? $('edgeLabel').textContent : 'Ohne Randfilter',
  );
}
async function excerpt(parent, g, k, n, rows) {
  const pg = await docs[k].getPage(n),
    v = pg.getViewport({ scale: 1 }),
    viewport = pg.getViewport({
      scale: Math.min(920 / v.width, 1450 / v.height),
    });
  const y = Math.max(
    0,
    Math.floor(Math.min(...rows.map((r) => r.pos)) * viewport.height) - 70,
  );
  const bottom = Math.min(
    viewport.height,
    Math.ceil(Math.max(...rows.map((r) => r.pos)) * viewport.height) + 70,
  );
  const c = document.createElement('canvas');
  c.width = Math.ceil(viewport.width);
  c.height = Math.max(1, bottom - y);
  const ctx = c.getContext('2d');
  try {
    await pg.render({
      canvasContext: ctx,
      viewport,
      transform: [1, 0, 0, 1, 0, -y],
    }).promise;
    ctx.fillStyle = k ? '#00ab784d' : '#ee245b4d';
    for (const { pos, ht, box } of rows) {
      const h = Math.max(8, (ht || 0.018) * viewport.height * 1.25);
      ctx.fillRect(
        (box?.x || 0) * c.width,
        pos * viewport.height - y - h / 2,
        (box?.w || 1) * c.width,
        h,
      );
    }
    const img = add(parent, 'img');
    img.alt = 'Original · Seite ' + n + ' · Fundstelle ' + (g.index + 1);
    img.src = c.toDataURL('image/jpeg', 0.88);
    await img.decode();
  } finally {
    c.width = 0;
    pg.cleanup();
  }
}
let printGeneration = 0;
$('endPrint').onclick = () => {
  printGeneration++;
  $('printBody').replaceChildren();
  $('printPreview').hidden = true;
  document.body.classList.remove('printing');
  $('printReport').focus();
};
$('printNow').onclick = () => window.print();
$('printReport').onclick = async () => {
  const groups = reportGroups(),
    body = $('printBody'),
    generation = ++printGeneration;
  if (!groups.length) return alert('Keine Fundstellen in dieser Auswahl.');
  body.replaceChildren();
  reportHeader(body, groups);
  $('printPreview').hidden = false;
  document.body.classList.add('printing');
  $('printNow').disabled = true;
  window.scrollTo(0, 0);
  let errors = 0;
  for (const [i, g] of groups.entries()) {
    $('printStatus').textContent =
      'Erstelle Ausschnitte · ' + (i + 1) + ' / ' + groups.length;
    const section = add(body, 'section'),
      { type, sides } = item(g);
    add(
      section,
      'h2',
      g.index + 1 + '. ' + [type, state(g), ...g.hints].join(' · '),
    );
    if (notes.has(g.key)) add(section, 'p', notes.get(g.key));
    const columns = add(section, 'div');
    columns.className = 'columns';
    for (const [k, s] of sides.entries()) {
      const col = add(columns, 'div');
      add(col, 'strong', (k ? 'B · Neu · ' : 'A · Alt · ') + s.page);
      const p = add(col, 'p', s.left);
      for (const part of s.spans) {
        if (part.changed) add(p, 'mark', part.text);
        else p.append(part.text);
      }
      p.append(s.right);
      const pages = new Map();
      visitRows(g, k, (n, pos, ht, gap, box) => {
        if (!Number.isFinite(pos)) return;
        if (!pages.has(n)) pages.set(n, []);
        pages.get(n).push({ pos, ht, box });
      });
      for (const [n, rows] of pages) {
        try {
          await excerpt(col, g, k, n, rows);
        } catch {
          errors++;
          add(col, 'small', 'Ausschnitt nicht verfügbar · S. ' + n);
        }
        if (generation !== printGeneration) return;
      }
    }
  }
  $('printStatus').textContent = errors
    ? errors + ' Ausschnitte fehlen.'
    : 'Im Druckdialog als PDF sichern.';
  $('printNow').disabled = false;
};
