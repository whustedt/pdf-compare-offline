// These are review suggestions, not a guarantee of anonymisation. Bound name
// and address matches to a single line to avoid consuming entire paragraphs.
// Keep the original offsets when excluding greetings and role descriptions.
// These exclusions apply only to the heuristic, never to explicit search terms.
const nonPersonalExpressions = [
  /(?<!\p{L})(?:Guten\s+(?:Morgen|Tag|Abend)|Gute\s+Nacht|Hallo\s+(?:alle|zusammen|miteinander)|Sehr\s+geehrte\s+Damen\s+und\s+Herren)(?!\p{L})/giu,
  /(?<!\p{L})(?:Vielen\s+(?:herzlichen\s+)?Dank|Herzlichen\s+Dank|Besten\s+Dank|(?:Liebe|Viele|Beste|Freundliche|Herzliche)\s+Grüße)(?!\p{L})/giu,
  /(?<!\p{L})(?:(?:(?:Grundstücks|Wohnungs)?Eigentümer|(?:Ver)?Mieter)(?:in(?:nen)?|n|s)?|(?:Kolleg|Kund)(?:en|innen)|Damen|Herren)(?!\p{L})/giu,
];
// Preserve the original offsets, including when a match spans multiple words.
function blankMatch(value) {
  return '#'.repeat(value.length);
}
// Section numbers can resemble postcodes, especially when OCR merges a
// paragraph sign with the digits (e.g. "8123 Absatz 4").
// A comma can also introduce a real postcode ("§ 182, 8001 Zürich").
// Only extend a list through numbers followed by a law abbreviation.
const sectionListPattern =
  /§\s*\d+[a-z]?(?:\s*(?:[-–,]|bis|und)\s*\d+[a-z]?)+(?=\s+(?:\p{Lu}\p{L}*\p{Ll}(?:G|GB|GO|PO|VO)|GG|BGB|HGB|ZPO|BAG|WEG)(?!\p{L}))/gu;
const sectionPattern =
  /§\s*\d+[a-z]?|\b\d{3,5}\s+(?=(?:Abs\.|Absatz\b|Satz\b|BGB\b|ZPO\b|StGB\b|HGB\b))/giu;
const datePattern =
  /\b(?:(?:0?[1-9]|[12]\d|3[01])\s*[./-]\s*(?:0?[1-9]|1[0-2])\s*[./-]\s*(?:\d{4}|\d{2})|\d{4}\s*-\s*(?:0[1-9]|1[0-2])\s*-\s*(?:0[1-9]|[12]\d|3[01])|(?:0?[1-9]|[12]\d|3[01])\s*\.\s*(?:Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)\s+\d{4})\b/giu;
const nameContext =
  /^(?:Sehr|geehrte[rns]?|Liebe[rns]?|Hallo|Frau|Herrn?|Frl|Hr|Mme|Mr|Mrs|Ms|Prof|Dr|med|jur|Nachname|Vorname|Name|Ansprechpartner(?:in)?|Patient(?:in)?|Bearbeiter(?:in)?|Unterschrift)[.:,]?$/iu;
function personalText(text) {
  for (const expression of nonPersonalExpressions)
    text = text.replace(expression, blankMatch);
  return text;
}
const redactionPatterns = {
  // The final capture is the name. The prefix provides context only.
  people: [
    /\b(?:(?:Sehr geehrte[rns]?|Liebe[rns]?|Hallo)\s+)?(?:(?:Frau|Herrn?|Frl\.?|Hr\.?|Mme\.?|Mr\.?|Mrs\.?|Ms\.?|Prof\.?|Dr\.?|med\.?|jur\.?)\s+){1,4}((?:(?:von|van|de|zu|der)\s+){0,2}\p{Lu}[\p{L}’'-]+(?:\s+(?:(?:von|van|de|zu|der)\s+){0,2}\p{Lu}[\p{L}’'-]+){0,2})/gu,
    /\b(?:Liebe[rns]?|Hallo)\s+(?!(?:Frau|Herrn?|Prof|Dr)\b)(\p{Lu}[\p{L}’'-]+(?:\s+\p{Lu}[\p{L}’'-]+)?)/gu,
    /\b(?:Nachname|Vorname|Name|Ansprechpartner(?:in)?|Patient(?:in)?|Bearbeiter(?:in)?|Unterschrift)\s*[:=]\s*([\p{L}’'-]+(?:,?\s+(?:(?:von|van|de|zu|der)\s+){0,2}\p{Lu}[\p{L}’'-]+){0,3})/gu,
  ],
  // Optional free-standing names. Capitalisation alone is too weak a signal
  // for extending an individual word match to the rest of the document.
  peopleExtra: [
    /(?<!\p{L})\p{Lu}[\p{Ll}’'-]+(?:\s+(?:von|van|de|zu|der)){0,2}\s+\p{Lu}[\p{Ll}’'-]+(?:\s+\p{Lu}[\p{Ll}’'-]+){0,2}(?!\p{L})/gu,
    /(?<!\p{L})\p{Lu}{2,}(?:,? +\p{Lu}{2,}){1,3}(?!\p{L})/gu,
  ],
  email: [
    /[\p{L}\p{N}._%+'-]+\s*@\s*[\p{L}\p{N}-]+(?:\s*\.\s*[\p{L}\p{N}-]+)+/gu,
  ],
  address: [
    // A compound street (Musterstraße) needs no preceding context. For a
    // separate suffix, take the capitalised components (Karl Marx Straße).
    /(?:\p{Lu}[\p{L}.’'-]*\s+){1,3}(?:Straße|Strasse|Str\.?|Weg|Platz|Allee|Ring|Gasse|Damm)\s*\d{1,5}(?:\s?[a-zA-Z]\b)?(?:\s*[-/]\s*\d+[a-zA-Z]?)?/gu,
    /[\p{L}’'-]+(?:straße|strasse|str\.?|weg|platz|allee|ring|damm|gasse|ufer|markt|chaussee|steig|stieg|pfad|wall|graben|höhe|berg|hof|promenade|park|kai)\s*\d{1,5}(?:\s?[a-z]\b)?(?:\s*[-/]\s*\d+[a-z]?)?/giu,
    /\b(?:Am|Im|An der|Auf dem|Zum|Zur|Unter den)\s+(?!(?:Jahr|Jahre|Monat|Quartal)\b)(?:\p{Lu}[\p{L}-]+\s+){1,4}\d{1,5}[a-zA-Z]?\b/gu,
    /\b(?:[DA]|CH)?-?\d{4,5}\s+(?!(?:Deutsche|Betrag)\b)\p{Lu}[\p{L}.-]+(?:\s+(?!(?:Deutsche|Betrag)\b)(?:am|an|der|im|\p{Lu}[\p{L}.-]+)){0,3}/gu,
    /\bPostfach\s*[\d ]{3,12}/giu,
  ],
  phone: [
    /(?:\+\s?\d{1,3}|00\d{1,3}|\b0\d{1,5}|\b(?:Tel(?:efon)?|Mobil|Fax|Handy)[.: ]+)(?:[\s()/.-]*\d){6,15}\b/giu,
  ],
  iban: [/\b[A-Z]{2}\s*\d{2}(?:\s?[\dA-Z]){11,30}\b/gu],
  date: [datePattern],
};
function patternMatches(pages, enabled) {
  const hits = new Set();
  const names = new Set(),
    protectedWords = new Set();
  if (!enabled.length) return hits;
  function lineMatches(words) {
    let text = '';
    const spans = words.map((word) => {
      const start = text.length;
      text += word.text.normalize('NFKC') + ' ';
      return { word, start, end: text.length - 1 };
    });
    // A date resembles a local phone number and its year can look like
    // a postcode. Only the date rule should act on it. Keep email intact.
    const withoutDates = text.replace(datePattern, blankMatch);
    const candidates = enabled.includes('people')
      ? personalText(withoutDates)
      : withoutDates;
    if (candidates !== text) {
      for (const { word, start, end } of spans) {
        if (candidates.slice(start, end) !== text.slice(start, end))
          protectedWords.add(word);
      }
    }
    for (const category of enabled) {
      let input =
        category === 'date' || category === 'email' ? text : withoutDates;
      if (category === 'address')
        input = input
          .replace(sectionListPattern, blankMatch)
          .replace(sectionPattern, blankMatch);
      if (category === 'people' || category === 'peopleExtra') {
        input = candidates;
        if (category === 'peopleExtra') {
          input = input.replace(
            /\b(?:Der|Die|Das|Den|Dem|Des|Ein|Eine|Einer|Eines|Einem|Einen|Sie|Wir|Ich|Ihr(?:e|en|em|er|es)?|Unser(?:e|en|em|er|es)?|Im|Am|Bei|Zum|Zur|Mit|Für|Von|An|In|Auf|Bitte|Diese[rnms]?|Kein[enrms]*)\b/gu,
            blankMatch,
          );
        }
      }
      for (const rule of redactionPatterns[category]) {
        let i = 0;
        for (const m of input.matchAll(rule)) {
          const end = m.index + m[0].length;
          const start = category === 'people' ? end - m[1].length : m.index;
          while (spans[i].end <= start) i++;
          for (let j = i; j < spans.length && spans[j].start < end; j++) {
            const word = spans[j].word;
            if (
              (category === 'people' || category === 'peopleExtra') &&
              (nameContext.test(word.text) ||
                /^(?:Deutsche|Betrag)[:.,]?$/iu.test(word.text))
            )
              continue;
            hits.add(word);
            if (
              category === 'people' &&
              /^\p{Lu}[\p{L}’'-]{2,}[.,:]?$/u.test(word.text)
            ) {
              names.add(word.text.replace(/[.,:]$/, ''));
            }
          }
        }
      }
    }
  }
  for (const words of pages) {
    let line = [];
    for (const word of words) {
      const prev = line.at(-1);
      if (
        prev &&
        (prev.line !== word.line ||
          Math.abs(word.y + word.h / 2 - prev.y - prev.h / 2) >
            Math.max(word.h, prev.h) * 0.65)
      ) {
        lineMatches(line);
        line = [];
      }
      line.push(word);
    }
    if (line.length) lineMatches(line);
  }
  // Also catch stand-alone occurrences of a previously recognised name.
  if (names.size)
    for (const words of pages)
      for (const word of words) {
        if (
          !protectedWords.has(word) &&
          names.has(word.text.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ''))
        )
          hits.add(word);
      }
  return hits;
}
