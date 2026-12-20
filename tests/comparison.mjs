import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const context = {
  $: () => ({ checked: true }),
  margins: [null, null],
  Diff: {},
};
for (const name of [
  'vendor/diff.min.js',
  'src/compare.js',
  'src/pipeline.js',
]) {
  runInNewContext(readFileSync(name, 'utf8'), context);
}
function compare(a, b) {
  context.pages = [a, b].map((doc) =>
    doc.map((lines, i) =>
      lines.map((text, j) => ({
        text,
        page: i + 1,
        pos: j ? 0.5 : 0.05,
        edge: j ? '' : 'top',
      })),
    ),
  );
  return runInNewContext(
    `
    sourcePages=pages;
    sharedEdges=commonEdges(pages);
    (() => {
      const data=pages.map(tokenize);
      return {data,groups:align(...data.map(d=>d.tokens),true)};
    })()
  `,
    context,
  );
}
const doc = (header) =>
  Array.from({ length: 5 }, (_, i) => [header, 'Inhalt ' + i]);
for (const [a, b] of [
  ['2025', '2026'],
  ['Vertrag 123', 'Vertrag 124'],
  ['30 Tage', '90 Tage'],
  ['1.000 €', '10.000 €'],
  ['zulässig', 'nicht zulässig'],
]) {
  assert.ok(compare(doc(a), doc(b)).groups.length, a);
}
assert.equal(compare(doc('Gleich'), doc('Gleich')).data[0].ignored, 5);
const numbered = doc('Gleich').map(([, body], i) => ['Seite ' + (i + 1), body]);
assert.equal(compare(numbered, numbered).data[0].ignored, 5);
assert.ok(compare(numbered, numbered.slice(1)).groups.length);
const paragraph = [
  'Eine längere Bestimmung zum Vertrag',
  'Ein anderer Absatz zum Thema Zahlung',
];
const moved = compare([paragraph], [[...paragraph].reverse()]);
context.streams = moved.data.map((d) => d.tokens);
context.changes = moved.groups;
runInNewContext('classify()', context);
assert.ok(context.changes.some((g) => g.move));
console.log('Margins, critical changes and moved text verified.');
