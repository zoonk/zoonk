function findLineEnd({ from, page }: { from: number; page: string }): number {
  const end = page.indexOf("\n", from);
  return end === -1 ? page.length : end;
}

/**
 * Where an entry's own row ends: its next name, or the end of its name's line, or of the next line
 * when a wrapped line puts its number there.
 */
export function findRowEnd({
  entry,
  page,
}: {
  entry: { end: number; nameEnd: number };
  page: string;
}): number {
  const lineEnd = findLineEnd({ from: entry.nameEnd, page });
  const holdsNumber = /\d/u.test(page.slice(entry.nameEnd, lineEnd));
  const rowEnd = holdsNumber ? lineEnd : findLineEnd({ from: lineEnd + 1, page });
  return Math.min(entry.end, rowEnd);
}
