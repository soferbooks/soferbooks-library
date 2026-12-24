// "Report a mistake": where a correction for the text on screen is sent.
//
// The routing is one table, by the library the text came from (sources.js ids). A source with
// its own corrections address gets the report; any other goes to SoferBooks, which passes it on.
//
// Which library a text came from is read from its version's metadata: `librarySource` (the
// sources.js id the loader stamps on versions it downloads). It is NOT guessed from
// `versionSource`: Sefaria's own copies of texts cite where Sefaria got them (he.wikisource.org,
// Dicta...), and an error in Sefaria's copy is fixed by Sefaria. Until another library can be
// downloaded, every version without `librarySource` is Sefaria's.

export const FALLBACK_EMAIL = 'corrections@soferbooks.com';

export const CORRECTIONS = {
  // as Sefaria's own app does (Sefaria-Mobile ReaderApp.reportError)
  sefaria: { name: 'Sefaria', email: 'corrections@sefaria.org', subject: 'Sefaria Text Correction' },
  // no dedicated corrections address found (2026-11); general feedback: dicta@dicta.org.il
  dicta: { name: 'Dicta', email: null },
  // no dedicated corrections address found (2026-11); general support: otzaria.1@gmail.com,
  // or issues at github.com/otzaria/otzaria
  otzaria: { name: 'Otzaria', email: null },
  // a wiki: corrections are made on the page itself; no email
  wikisource: { name: 'Wikisource', email: null },
  // the Sofer Library (extras/sofer.js): SoferBooks' own copies
  sofer_library: { name: 'Sofer Library', email: FALLBACK_EMAIL },
  // Pninim's own books (extras/pninim.js): their notice asks for errors at contact@pninim.org
  pninim: { name: 'Pninim', email: 'contact@pninim.org' },
};

/**
 * "Report Error in Markup" (owner, 2026-12-24): a mistake in the Gemara's labels (reader/gemaraLabels.js), which
 * are Sofer's own and so go to SoferBooks, not to Sefaria: the passage, and the labels as it shows them.
 */
export function markupErrorEmail({ ref, labels, platform }) {
  return {
    to: FALLBACK_EMAIL,
    subject: `Gemara Labels Correction from SoferBooks Library (${platform})`,
    body: [ref, labels, 'Describe the error:'].filter(Boolean).join('\n\n'),
  };
}

export const sourceOfVersion = version => (version && version.librarySource) || 'sefaria';

/**
 * The version the reader is looking at: the Hebrew one unless only English is shown.
 * @param {{en: object|null, he: object|null}} currVersionObjects
 * @param {string} textLanguage  "hebrew" | "english" | "bilingual"
 */
export function versionOnScreen(currVersionObjects, textLanguage) {
  const { en, he } = currVersionObjects || {};
  return textLanguage === 'english' ? (en || he || null) : (he || en || null);
}

/**
 * The email for a correction: {to, subject, body, source}.
 *
 * The body says no more than Sefaria's own app does (Sefaria-Mobile ReaderApp.reportError: the
 * ref, the text, its sefaria.org address, "Describe the error:"). A Sefaria text gets exactly
 * that. Any other library's text gets the ref, the text and the version's title (which edition
 * it is, as Sefaria's address tells Sefaria) - never the version's source URL or other metadata.
 * @param {object} p
 * @param {string} p.ref         the segment ref
 * @param {string} p.text        the displayed text (without a URL)
 * @param {string} [p.url]       the text's sefaria.org address (used for Sefaria texts only)
 * @param {object|null} p.version  the version on screen (versionOnScreen)
 * @param {string} p.platform    Platform.OS
 */
export function correctionEmail({ ref, text, url, version, platform }) {
  const source = sourceOfVersion(version);
  const entry = CORRECTIONS[source] || { name: source, email: null };
  const to = entry.email || FALLBACK_EMAIL;
  const subject = `${entry.subject || `Text Correction (${entry.name})`} from SoferBooks Library (${platform})`;
  // (a long passage made a mailto: link too long for some phones to open: its start is enough)
  const MAX = 1500;
  const shown = typeof text === 'string' && text.length > MAX ? `${text.slice(0, MAX)}…` : text;
  const parts = [ref, shown];
  if (source === 'sefaria') {
    if (url) { parts.push(url); }
  } else if (version && version.versionTitle) {
    parts.push(`Version: ${version.versionTitle}`);
  }
  parts.push('Describe the error:');
  return { to, subject, body: parts.filter(Boolean).join('\n\n'), source };
}
