// A match describes changed tokens only. Context is checked separately on migration.
const stars = new Set(),
  redoStack = [],
  identical = new Map();
const riskRules = [
  [
    'Negation',
    /\b(?:nicht|nie|niemals|kein(?:e|en|em|er|es)?|ohne|weder|unzulässig|verboten)\b/i,
  ],
  [
    'Verpflichtung',
    /\b(?:muss|müssen|müsste|hat zu|soll(?:en)?|darf|dürfen|kann|können|verpflichtet|zwingend|freiwillig|optional)\b/i,
  ],
  ['Betrag', /€|\$|£|\b(?:EUR|Euro|CHF|USD)\b/i],
  ['Prozent', /%|‰|\bProzent/i],
  [
    'Frist',
    /\b(?:Frist\w*|(?:Werk|Kalender)?tag(?:e|en)?|Stunden?|Wochen?|Monat(?:e|en)?|Jahr(?:e|en)?|spätestens|innerhalb|unverzüglich)\b/i,
  ],
  [
    'Datum',
    /\d{1,2}\s*[./-]\s*\d{1,2}\s*[./-]\s*\d{2,4}|\d{4}-\d{2}-\d{2}|\b(?:Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)\b/i,
  ],
];
function tokenString(list) {
  return list.map((t, i) => (i && t.space ? ' ' : '') + t.s).join('');
}
function prepareReview(g) {
  const hints = new Set(),
    contexts = [];
  const edits = g.map((r) =>
    streams.map((tokens, k) => {
      const i = r[k * 2],
        j = r[k * 2 + 1],
        changed = tokenString(tokens.slice(i, j));
      const context = tokenString(tokens.slice(Math.max(0, i - 6), j + 6));
      contexts.push(context);
      if (changed)
        for (const [name, test] of riskRules) {
          if (
            test.test(changed) ||
            (/\d/.test(changed) &&
              !['Negation', 'Verpflichtung'].includes(name) &&
              test.test(context))
          )
            hints.add(name);
        }
      return changed;
    }),
  );
  g.hints = [...hints];
  g.signature = JSON.stringify(edits);
  g.context = globalThis.sha256(JSON.stringify(contexts));
  if (!identical.has(g.signature)) identical.set(g.signature, []);
  identical.get(g.signature).push(g);
}
function reviewMatches(g) {
  const risk = $('risk').value;
  if ($('stars').checked && !stars.has(g.key)) return false;
  if (
    risk &&
    !(risk === 'Mit Hinweis' ? g.hints.length : g.hints.includes(risk))
  )
    return false;
  const q = $('search').value.trim().toLocaleLowerCase('de');
  if (!q) return true;
  g.searchText ??= item(g)
    .sides.map((s) => s.left + s.spans.map((p) => p.text).join('') + s.right)
    .join('\n')
    .toLocaleLowerCase('de');
  return (
    g.searchText.includes(q) ||
    notes.get(g.key)?.toLocaleLowerCase('de').includes(q)
  );
}
function filterReview() {
  const first = changes.findIndex(visibleGroup);
  if (first >= shown) more(first + 40);
  else refresh();
}
$('stars').onchange = $('risk').onchange = filterReview;
let searchTimer;
$('search').oninput = () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(filterReview, 150);
};
function historyButtons() {
  for (const id of ['undo', 'undoDetail'])
    $(id).disabled = !historyStack.length;
  for (const id of ['redo', 'redoDetail']) $(id).disabled = !redoStack.length;
}
function stepHistory(from, to) {
  commitComment();
  if (!from.length) return;
  to.push(snapshot());
  commentGroup = null;
  restoreState(from.pop());
  scheduleBackup();
}
$('redo').onclick = $('redoDetail').onclick = () =>
  stepHistory(redoStack, historyStack);
function updateReviewTools(g) {
  const count = identical.get(g.signature).length;
  $('bookmark').setAttribute('aria-pressed', String(stars.has(g.key)));
  $('bookmark').textContent = stars.has(g.key)
    ? '★ Lesezeichen'
    : '☆ Lesezeichen';
  $('batch').textContent = 'Auf ' + count + ' anwenden';
  $('batch').hidden = $('batchRating').parentElement.hidden = count < 2;
  $('hint').hidden = !g.hints.length;
  $('hint').textContent = 'Prüfen · ' + g.hints.join(' · ');
}
$('bookmark').onclick = () => {
  const g = changes[selectedIndex];
  remember();
  if (stars.has(g.key)) stars.delete(g.key);
  else stars.add(g.key);
  refresh();
  syncReview();
};
function setRating(g, value) {
  if (value === 'Ignoriert') ignored.add(g.key);
  else {
    ignored.delete(g.key);
    ratings.set(g.key, value);
  }
}
$('batch').onclick = () => {
  const list = identical.get(changes[selectedIndex].signature),
    value = $('batchRating').value;
  if (
    !confirm(
      'Alle ' +
        list.length +
        ' identischen Änderungen als „' +
        value +
        '“ bewerten? Bestehende Bewertungen werden überschrieben.',
    )
  )
    return;
  remember();
  list.forEach((g) => setRating(g, value));
  refresh();
  syncReview();
  panels.forEach(paintPanel);
};
const custom = new Map();
function validCategories(list) {
  return (
    Array.isArray(list) &&
    list.length <= 24 &&
    list.every(
      (row) =>
        Array.isArray(row) &&
        row.length === 2 &&
        typeof row[0] === 'string' &&
        row[0].length <= 28 &&
        row[0].trim() === row[0] &&
        !!row[0] &&
        !/\s{2,}|[^\S ]/u.test(row[0]) &&
        row[0] !== 'Alle' &&
        !statuses.includes(row[0]) &&
        !(row[0] in Object.prototype) &&
        typeof row[1] === 'string' &&
        /^#[a-f0-9]{6}$/i.test(row[1]),
    ) &&
    new Map(list).size === list.length
  );
}
function categoriesFrom(list) {
  for (const name of custom.keys()) delete inks[name];
  custom.clear();
  for (const [name, color] of list) {
    custom.set(name, color);
    inks[name] = color;
  }
  for (const id of ['statusFilter', 'rating', 'batchRating']) {
    const select = $(id),
      old = select.value;
    select.replaceChildren();
    if (id === 'statusFilter')
      add(select, 'option', 'Alle Bewertungen').value = '';
    for (const name of [...statuses, ...custom.keys()])
      add(select, 'option', name);
    select.value = Array.from(select.options).some((o) => o.value === old)
      ? old
      : id === 'batchRating'
        ? 'Ignoriert'
        : select.options[0].value;
  }
}
categoriesFrom([]);
$('addCategory').onclick = () => {
  if (!max)
    return alert('Zuerst beide PDFs öffnen. Kategorien gehören zum Prüfstand.');
  const name = $('categoryName').value.trim(),
    list = [...custom, [name, $('categoryColor').value]];
  if (!validCategories(list))
    return alert(
      'Bitte einen eindeutigen Namen angeben. Bis zu 24 eigene Kategorien sind möglich.',
    );
  remember();
  categoriesFrom(list);
  $('categoryName').value = '';
  scheduleBackup();
};
const deviceTheme = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const mode = $('theme').value;
  document.documentElement.classList.toggle(
    'dark',
    mode === 'dark' || (mode === 'auto' && deviceTheme.matches),
  );
}
$('theme').onchange = applyTheme;
deviceTheme.addEventListener('change', applyTheme);
applyTheme();
