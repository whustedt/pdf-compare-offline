// These are review suggestions, not a guarantee of anonymisation. Bound name
// and address matches to a single line to avoid consuming entire paragraphs.
const redactionPatterns = {
  people: [
    /\b(?:Sehr geehrte[rns]?|Liebe[rns]?|Guten Tag|Hallo)\b(?:\s+(?:Frau|Herrn?|Prof\.?|Dr\.?|[\p{Lu}][\p{L}’'-]+)){0,5}/gu,
    /\b(?:Frau|Herrn?|Frl\.?|Hr\.?|Dr\.?|Prof\.?|Mme\.?|Mr\.?|Mrs\.?|Ms\.?)(?=\s|$|,)(?:\s+(?:von|van|de|zu|der|Dr\.?|med\.?|[\p{Lu}][\p{L}’'-]*\.?)){0,5}/gu,
    /\b(?:Nachname|Vorname|Name|Ansprechpartner(?:in)?|Patient(?:in)?|Bearbeiter(?:in)?|Unterschrift)\s*[:=]\s*[\p{L}’'-]+(?:[, ]+\p{Lu}[\p{L}’'-]+){0,3}/gu,
    /(?<!\p{L})(?!(?:Der|Die|Das|Den|Dem|Des|Ein|Eine|Einer|Eines|Einem|Einen|Sie|Wir|Ich|Ihr(?:e|en|em|er|es)?|Unser(?:e|en|em|er|es)?|Im|Am|Bei|Zum|Zur|Mit|Für|Von|An|In|Auf|Bitte|Diese[rnms]?|Kein[enrms]*)\b)\p{Lu}[\p{Ll}’'-]+(?:\s+(?:von|van|de|zu|der)){0,2}\s+\p{Lu}[\p{Ll}’'-]+(?:\s+\p{Lu}[\p{Ll}’'-]+){0,2}(?!\p{L})/gu,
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
    /\b(?:[DA]|CH)?-?\d{4,5}\s+\p{Lu}[\p{L}.-]+(?:\s+(?:am|an|der|im|\p{Lu}[\p{L}.-]+)){0,3}/gu,
    /\bPostfach\s*[\d ]{3,12}/giu,
  ],
  phone: [
    /(?:\+\s?\d{1,3}|00\d{1,3}|\b0\d{1,5}|\b(?:Tel(?:efon)?|Mobil|Fax|Handy)[.: ]+)(?:[\s()/.-]*\d){6,15}\b/giu,
  ],
  iban: [/\b[A-Z]{2}\s*\d{2}(?:\s?[\dA-Z]){11,30}\b/gu],
  date: [
    /\b(?:\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|\d{4}-\d\d-\d\d|\d{1,2}\.\s*(?:Januar|Februar|März|April|Mai|Juni|Juli|August|September|Oktober|November|Dezember)\s+\d{4})\b/giu,
  ],
};
function patternMatches(pages, enabled) {
  const hits = new Set();
  const names = new Set();
  if (!enabled.length) return hits;
  function lineMatches(words) {
    let text = '';
    const spans = words.map((word) => {
      const start = text.length;
      text += word.text.normalize('NFKC') + ' ';
      return { word, start, end: text.length - 1 };
    });
    for (const category of enabled) {
      for (const rule of redactionPatterns[category]) {
        let i = 0;
        for (const m of text.matchAll(rule)) {
          while (spans[i].end <= m.index) i++;
          for (
            let j = i;
            j < spans.length && spans[j].start < m.index + m[0].length;
            j++
          ) {
            const word = spans[j].word;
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
        if (names.has(word.text.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '')))
          hits.add(word);
      }
  return hits;
}
