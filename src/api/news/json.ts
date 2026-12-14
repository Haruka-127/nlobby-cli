// Embedded JSON can contain delimiters inside quoted text, including escaped quotes.
export function findJsonEnd(source: string, start: number): number {
  const open = source[start];
  const close = open === "[" ? "]" : "}";
  let depth = 0;
  let quoted = false;
  for (let i = start; i < source.length; i++) {
    const ch = source[i];
    if (quoted && ch === "\\") {
      i++;
    } else if (ch === '"') {
      quoted = !quoted;
    } else if (!quoted && ch === open) {
      depth++;
    } else if (!quoted && ch === close) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

export function extractNextFPushPayloads(html: string): string[] {
  const marker = "self.__next_f.push(";
  const payloads: string[] = [];
  let cursor = 0;
  while (cursor < html.length) {
    const index = html.indexOf(marker, cursor);
    if (index === -1) break;
    cursor = index + marker.length;
    while (cursor < html.length && /\s/.test(html[cursor])) cursor++;
    if (html[cursor] !== "[") continue;

    const end = findJsonEnd(html, cursor);
    if (end === -1) break;
    payloads.push(html.slice(cursor, end + 1));
    cursor = end + 1;
  }
  return payloads;
}
