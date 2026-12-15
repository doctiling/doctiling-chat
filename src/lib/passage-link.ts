// web spec 103 (same as web src/lib/web-research/passage-link.ts): a web citation is a link to a passage (`#:~:text=`); the chip shows its first words on hover.

const TEXT_DIRECTIVE = '#:~:text=';

/** The quoted words of a passage link, or null for any other link. */
export function passageQuote(href: string): string | null {
  const at = href.indexOf(TEXT_DIRECTIVE);
  if (at === -1 || !/^https?:\/\//i.test(href)) return null;
  const raw = href.slice(at + TEXT_DIRECTIVE.length).split('&')[0] ?? '';
  try {
    return decodeURIComponent(raw).trim() || null;
  } catch {
    return null;
  }
}
