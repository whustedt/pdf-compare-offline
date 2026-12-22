// Exercise rules with positive examples and realistic surrounding prose.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const match = runInNewContext(
  readFileSync('src/redact_patterns.js', 'utf8') + '\npatternMatches',
);
function marked(rule, text) {
  const words = text.split(' ').map((text) => ({ text, y: 0, h: 1 }));
  const hits = match(
    [words],
    Array.isArray(rule)
      ? rule
      : rule === 'extended'
        ? ['people', 'peopleExtra']
        : [rule],
  );
  return words
    .filter((w) => hits.has(w))
    .map((w) => w.text)
    .join(' ');
}
for (const [rule, input, expected] of [
  ['people', 'Der Vertrag gilt bis Dezember.', ''],
  ['people', 'Frau Leser und Herr Kunde', 'Leser Kunde'],
  ['people', 'Bitte senden Sie Ihre Nachricht an Frau Müller.', 'Müller.'],
  ['people', 'Sehr geehrter Herr Max von Mustermann,', 'Max von Mustermann,'],
  ['people', 'Max Müller und Helga Zimmermann', ''],
  ['people', 'Ansprechpartnerin: Eva Meyer', 'Eva Meyer'],
  [
    'extended',
    'Max Müller und Helga Zimmermann',
    'Max Müller Helga Zimmermann',
  ],
  ['extended', 'Mia Walter und ein Walter', 'Mia Walter'],
  ['extended', 'Die Zahlung ist bis August fällig.', ''],
  ['extended', 'Erika Muster und Grundstückseigentümer', 'Erika Muster'],
  [
    'address',
    'Er wohnt in der Musterstraße 1, 10115 Berlin.',
    'Musterstraße 1, 10115 Berlin.',
  ],
  ['address', 'in der Karl Marx Straße 24b', 'Karl Marx Straße 24b'],
  ['address', 'Am Alten Markt 12', 'Am Alten Markt 12'],
  ['address', 'Im Jahr 2023 begann der Vertrag.', ''],
  ['address', '§ 182 BGB und § 123 Absatz 4', ''],
  ['address', '§ 1234 BGB, §1234 Absatz 4 und §§ 1234–1235 BGB', ''],
  ['address', '§ 1234 EStG sowie §§ 1234, 1235 MusterG', ''],
  ['address', '8182 BGB und 8123 Absatz 4', ''],
  ['address', '§ 182, 10115 Berlin', '10115 Berlin'],
  ['address', '§ 182, 8001 Zürich', '8001 Zürich'],
  ['address', '§§ 182, 183 und 1010 Wien', '1010 Wien'],
  ['address', '§§ 1234, 1235 BGB, 8001 Zürich', '8001 Zürich'],
  [
    'address',
    '§ 1234 BGB, Hauptstraße 5, 10115 Berlin',
    'Hauptstraße 5, 10115 Berlin',
  ],
  [
    'email',
    'An jane.doe+arbeit@example.org senden',
    'jane.doe+arbeit@example.org',
  ],
  ['email', 'An a.b @ beispiel.de senden', 'a.b @ beispiel.de'],
  ['phone', 'Privat +49 (30) 12345678', '+49 (30) 12345678'],
  ['iban', 'Konto DE89 3704 0044 0532 0130 00', 'DE89 3704 0044 0532 0130 00'],
  ['date', 'Geboren am 3. März 1990', '3. März 1990'],
])
  assert.equal(marked(rule, input), expected, input);
for (const rule of ['people', 'extended']) {
  for (const [text, expected] of [
    ['Sehr geehrter Herr Meier', 'Meier'],
    ['Sehr geehrte Frau Dr. Anna Meier,', 'Anna Meier,'],
    ['Liebe Eva', 'Eva'],
    ['Hallo Frau Meier', 'Meier'],
    ['Name: Herr Meier', 'Meier'],
    ['Sehr geehrter Herr Meier Betrag', 'Meier'],
    ['Hallo Max Meier, vielen Dank!', 'Max Meier,'],
    ['Herr Meier und Meier', 'Meier Meier'],
  ])
    assert.equal(marked(rule, text), expected, rule + ' ' + text);
  for (const phrase of [
    'Guten Morgen',
    'GUTEN MORGEN!',
    'Vielen Dank für Ihre Nachricht.',
    'Grundstückseigentümer',
    'Sehr geehrte Grundstückseigentümer,',
    'Hallo Grundstückseigentümer',
    'Liebe Grundstückseigentümerinnen und Grundstückseigentümer',
    'Sehr geehrte Damen und Herren,',
    'Hallo Zusammen!',
    'Liebe Kolleginnen und Kollegen',
    'Liebe Kunden',
    'Mit freundlichen Grüßen',
    'Guten Tag, vielen Dank!',
    'Vielen Dank und beste Grüße',
  ]) {
    assert.equal(marked(rule, phrase), '', phrase);
  }
  assert.equal(
    marked(rule, 'Guten Morgen Frau Dr. Erika Müller,'),
    'Erika Müller,',
  );
  assert.equal(marked(rule, 'Vielen Dank, Herr Schmidt!'), 'Schmidt!');
  assert.equal(
    marked(rule, 'Frau Muster und Muster sowie Frau'),
    'Muster Muster',
  );
  assert.equal(marked(rule, 'Herr Morgen sagt Guten Morgen'), 'Morgen');
}
const exceptDates = ['people', 'address', 'email', 'phone', 'iban'];
for (const date of [
  '01.07.2025',
  '01. 07. 2025',
  '01 . 07 . 2025',
  '01/07/2025',
  '01-07-2025',
  '2025-07-01',
  '1. Juli 2025',
  '01.07.25',
]) {
  for (const trailing of ['Betrag', 'Deutsche Bank', 'Deutsche', 'Berlin']) {
    const text = date + ' ' + trailing;
    assert.equal(marked(exceptDates, text), '', text);
    assert.equal(marked([...exceptDates, 'date'], text), date, text);
  }
}
for (const [text, expected] of [
  ['01.07.2025 030 12345678', '030 12345678'],
  ['Tel. 030123456 01.07.2025', 'Tel. 030123456'],
  ['01.07.2025 10115 Berlin Deutsche Bank', '10115 Berlin'],
  ['10115 Berlin Betrag 01.07.2025', '10115 Berlin'],
  ['2025 Betrag', ''],
  ['01.07.2025 Sehr geehrter Herr Meier', 'Meier'],
  ['01.07.2025@example.org', '01.07.2025@example.org'],
  ['030.123.4567', '030.123.4567'],
  ['Deutsche Straße 2', 'Deutsche Straße 2'],
  ['Deutsche Bank Betrag 01.07.2025', ''],
])
  assert.equal(marked(exceptDates, text), expected, text);
console.log('Redaction rule examples verified.');
