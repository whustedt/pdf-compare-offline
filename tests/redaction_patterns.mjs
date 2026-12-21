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
    rule === 'extended' ? ['people', 'peopleExtra'] : [rule],
  );
  return words
    .filter((w) => hits.has(w))
    .map((w) => w.text)
    .join(' ');
}
for (const [rule, input, expected] of [
  ['people', 'Der Vertrag gilt bis Dezember.', ''],
  ['people', 'Frau Leser und Herr Kunde', 'Frau Leser Herr Kunde'],
  ['people', 'Bitte senden Sie Ihre Nachricht an Frau Müller.', 'Frau Müller.'],
  [
    'people',
    'Sehr geehrter Herr Max von Mustermann,',
    'Sehr geehrter Herr Max von Mustermann,',
  ],
  ['people', 'Max Müller und Helga Zimmermann', ''],
  ['people', 'Ansprechpartnerin: Eva Meyer', 'Ansprechpartnerin: Eva Meyer'],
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
    'Frau Dr. Erika Müller,',
  );
  assert.equal(marked(rule, 'Vielen Dank, Herr Schmidt!'), 'Herr Schmidt!');
  assert.equal(
    marked(rule, 'Frau Muster und Muster sowie Frau'),
    'Frau Muster Muster',
  );
  assert.equal(marked(rule, 'Herr Morgen sagt Guten Morgen'), 'Herr Morgen');
}
console.log('Redaction rule examples verified.');
