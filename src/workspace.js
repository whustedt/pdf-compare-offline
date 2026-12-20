// Accessing localStorage itself can throw on opaque data: origins.
let storage, backupTimer;
try {
  storage = window.localStorage;
} catch {
  storage = null;
}
const backupKey = () => 'pdf-compare:project:' + fileIds.join(':');
function backupControls() {
  let found = false;
  try {
    found = !!storage?.getItem(backupKey());
  } catch {
    storage = null;
  }
  $('autosave').disabled = !storage || !max;
  $('forget').disabled = $('recover').disabled = !found;
  $('backupStatus').textContent = !storage
    ? 'Lokaler Speicher nicht verfügbar. Bitte Prüfstand speichern.'
    : found
      ? 'Lokale Sicherung vorhanden.'
      : max
        ? 'Keine Sicherung für dieses PDF-Paar.'
        : 'Zuerst zwei PDFs öffnen.';
}
backupControls();
function cancelBackup() {
  clearTimeout(backupTimer);
  backupTimer = null;
}
function flushBackup() {
  if (!backupTimer) return;
  cancelBackup();
  if (!$('autosave').checked || !max || $('autosave').disabled) return;
  try {
    storage.setItem(backupKey(), JSON.stringify(projectData()));
    backupControls();
    $('backupStatus').textContent =
      'Lokal gesichert um ' + new Date().toLocaleTimeString('de-DE');
  } catch {
    $('autosave').checked = false;
    $('backupStatus').textContent =
      'Sicherung fehlgeschlagen. Bitte Prüfstand als Datei sichern.';
  }
}
function scheduleBackup() {
  if (!$('autosave').checked) return;
  clearTimeout(backupTimer);
  backupTimer = setTimeout(flushBackup, 700);
}
$('autosave').onchange = () => {
  if (
    $('autosave').checked &&
    !$('recover').disabled &&
    !confirm('Bestehende lokale Sicherung für dieses PDF-Paar überschreiben?')
  )
    $('autosave').checked = false;
  scheduleBackup();
};
$('forget').onclick = () => {
  if (!confirm('Lokale Sicherung für dieses PDF-Paar löschen?')) return;
  $('autosave').checked = false;
  cancelBackup();
  try {
    storage.removeItem(backupKey());
  } catch {
    return alert('Sicherung konnte nicht gelöscht werden.');
  }
  backupControls();
};
$('recover').onclick = async () => {
  if (!confirm('Aktuellen Prüfstand durch die lokale Sicherung ersetzen?'))
    return;
  try {
    const saved = storage.getItem(backupKey());
    if (!saved) throw Error();
    // Discard the pending edit before loadProject can flush or yield.
    cancelBackup();
    await loadProject(new Blob([saved]));
  } catch {
    alert('Sicherung konnte nicht geladen werden.');
  }
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    commitComment();
    flushBackup();
  }
});
window.addEventListener('pagehide', () => {
  commitComment();
  flushBackup();
});
const profiles = new Map([
  ['Vertrag · PDF-Text', ['pdf', true, true, true, true]],
  ['Scan · OCR', ['ocr', true, true, true, true]],
  ['Wortlaut · ohne Gruppierung', ['auto', false, false, false, false]],
]);
const profileKey = 'pdf-compare:profiles';
const defaults = profiles.size;
function fillProfiles() {
  $('profiles').replaceChildren();
  for (const name of profiles.keys()) add($('profiles'), 'option', name);
}
try {
  for (const [name, v] of JSON.parse(storage?.getItem(profileKey) || '[]')) {
    if (
      typeof name === 'string' &&
      !profiles.has(name) &&
      Array.isArray(v) &&
      v.length === 5 &&
      ['auto', 'pdf', 'ocr'].includes(v[0]) &&
      v.slice(1).every((b) => typeof b === 'boolean')
    )
      profiles.set(name, v);
  }
} catch {
  /* A damaged preference must not stop offline use. */
}
fillProfiles();
function storeProfiles() {
  fillProfiles();
  try {
    storage.setItem(profileKey, JSON.stringify([...profiles].slice(defaults)));
  } catch {
    alert('Vorlagen sind hier nur für diese Sitzung verfügbar.');
  }
}
const profileFlags = ['join', 'edges', 'group', 'alignPages'];
$('saveProfile').onclick = () => {
  const name = prompt(
    'Name der Vorlage (Textquelle, Silbentrennung, Randfilter, Gruppierung und Seitenzuordnung)',
  )?.trim();
  if (!name) return;
  if (profiles.has(name)) return alert('Dieser Name ist bereits vergeben.');
  profiles.set(name, [
    $('method').value,
    ...profileFlags.map((id) => $(id).checked),
  ]);
  storeProfiles();
  $('profiles').value = name;
};
$('deleteProfile').onclick = () => {
  if ($('profiles').selectedIndex < defaults)
    return alert('Vorgegebene Vorlagen bleiben erhalten.');
  profiles.delete($('profiles').value);
  storeProfiles();
};
$('applyProfile').onclick = () => {
  const [method, ...values] = profiles.get($('profiles').value);
  $('method').value = method;
  profileFlags.forEach((id, i) => ($(id).checked = values[i]));
  if (max) analyze();
};
$('migrate').onclick = () => {
  if (!changes.length)
    return alert('Zuerst PDF A mit der neuen Fassung vergleichen.');
  $('previous').click();
};
$('cancelTransfer').onclick = () => $('transfer').close();
$('previous').onchange = async (e) => {
  const file = e.target.files[0],
    generation = changes;
  e.target.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (generation !== changes || busy) return;
    if (
      data.format !== 1 ||
      !Array.isArray(data.fileIds) ||
      data.fileIds[0] !== fileIds[0]
    )
      return alert('Für die Übernahme muss PDF A unverändert sein.');
    if (!Array.isArray(data.matches))
      return alert(
        'Prüfstand zuerst mit den beiden ursprünglichen PDFs öffnen und erneut sichern.',
      );
    const colors = data.categories ?? [];
    if (!validCategories(colors)) throw Error();
    const combined = new Map([...colors, ...custom]);
    if (!validCategories([...combined])) throw Error();
    const oldRatings = new Map(data.ratings),
      oldNotes = new Map(data.notes),
      skipped = new Set(data.ignored),
      marked = new Set(data.stars);
    const target = $('candidates'),
      options = [],
      frequency = new Map();
    target.replaceChildren();
    for (const m of data.matches) {
      const key = JSON.stringify([m.signature, m.context]);
      frequency.set(key, (frequency.get(key) || 0) + 1);
    }
    let exact = 0,
      unmatched = 0;
    for (const m of data.matches) {
      const status = skipped.has(m.key)
          ? 'Ignoriert'
          : (oldRatings.get(m.key) ?? 'Offen'),
        note = oldNotes.get(m.key) ?? '';
      if (
        typeof m.key !== 'string' ||
        !Number.isInteger(m.number) ||
        typeof note !== 'string' ||
        note.length > 2000 ||
        (!statuses.includes(status) && !new Map(colors).has(status))
      )
        throw Error();
      const available = (identical.get(m.signature) || []).filter(
        (g) =>
          isOpen(g) &&
          !ratings.has(g.key) &&
          !notes.has(g.key) &&
          !stars.has(g.key),
      );
      if (!available.length) {
        unmatched++;
        continue;
      }
      const same = identical
        .get(m.signature)
        .filter((g) => g.context === m.context);
      const sure =
        same.length === 1 &&
        available.includes(same[0]) &&
        frequency.get(JSON.stringify([m.signature, m.context])) === 1;
      const label = add(target, 'label'),
        select = add(label, 'select');
      add(select, 'option', 'Auslassen').value = '';
      const fill = () => {
        for (const g of available) {
          if (String(g.index) === select.value) continue;
          const { sides } = item(g);
          add(
            select,
            'option',
            'Nr. ' +
              (g.index + 1) +
              ' · ' +
              sides.map((s) => s.page).join(' / ') +
              ' · ' +
              sides
                .map((s) =>
                  (
                    s.left.slice(-42) +
                    s.spans.map((p) => p.text).join('') +
                    s.right.slice(0, 35)
                  ).slice(0, 130),
                )
                .join(' → '),
          ).value = g.index;
        }
      };
      if (available.length > 20) {
        if (sure)
          add(
            select,
            'option',
            'Nr. ' + (same[0].index + 1) + ' · gleicher Kontext',
          ).value = same[0].index;
        select.addEventListener('focus', fill, { once: true });
      } else fill();
      if (sure) {
        select.value = same[0].index;
        exact++;
      }
      add(
        label,
        'small',
        'Bisher Nr. ' +
          m.number +
          ' · ' +
          status +
          (note ? ' · ' + note : '') +
          (sure ? ' · gleicher Kontext' : ' · Zuordnung prüfen'),
      );
      options.push({ select, status, note, star: marked.has(m.key) });
    }
    $('transferInfo').textContent =
      exact +
      ' eindeutige Treffer vorausgewählt · ' +
      (options.length - exact) +
      ' bitte selbst zuordnen · ' +
      unmatched +
      ' ohne freien Treffer. Bereits bearbeitete Stellen bleiben erhalten.';
    $('acceptTransfer').disabled = !options.length;
    $('acceptTransfer').onclick = () => {
      const selected = options.filter((o) => o.select.value !== '');
      if (new Set(selected.map((o) => o.select.value)).size !== selected.length)
        return alert('Jede neue Fundstelle darf nur einmal zugeordnet werden.');
      if (selected.length) {
        remember();
        categoriesFrom([...combined]);
        for (const o of selected) {
          const g = changes[Number(o.select.value)];
          setRating(g, o.status);
          if (o.note) notes.set(g.key, o.note);
          if (o.star) stars.add(g.key);
        }
        refresh();
      }
      $('transfer').close();
    };
    $('transfer').showModal();
  } catch {
    alert('Diese Datei kann nicht übernommen werden.');
  }
};
