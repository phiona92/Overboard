/** Reads the usual export formats (Arena, Moxfield, Archidekt, MTGO, plain text) and returns unique card names. */
export function parseDeck(text: string): string[] {
  const out = new Set<string>();
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.trim();
    if (!line || /^(\/\/|#)/.test(line)) continue;
    if (/^(deck|commanders?|companion|sideboard|maybeboard|mainboard|about|tokens?|creatures?|lands?|artifacts?|enchantments?|instants?|sorceries|planeswalkers?|name\s.*)\s*(\(\d+\))?:?$/i.test(line)) continue;
    line = line
      .replace(/^(SB|CMDR):\s*/i, '')
      .replace(/^\d+\s*x?\s+/i, '')
      .replace(/\s+[\[{^].*$/, '')
      .replace(/\s+\*[A-Z]+\*/gi, '')
      .replace(/\s+\([A-Z0-9_]{2,7}\)(\s+\S+)?\s*$/i, '')
      .replace(/\s+#.*$/, '')
      .trim();
    if (line) out.add(line);
  }
  return [...out];
}
