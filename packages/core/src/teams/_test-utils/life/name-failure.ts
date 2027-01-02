const linesOf = (value: unknown): string[] =>
  (JSON.stringify(value, null, 1) ?? "nothing").split("\n").map((line) => line.trim());

/** Only the lines that one of them has more of than the other. */
function without(lines: readonly string[], others: readonly string[]): string[] {
  const left = [...others];

  return lines.filter((line) => {
    const index = left.indexOf(line);

    if (index !== -1) {
      left.splice(index, 1);
    }

    return index === -1;
  });
}

/** What we promised and what came, when that's what failed. */
export function nameFailure(error: unknown): string {
  if (error instanceof Error && "actual" in error && "expected" in error) {
    const came = linesOf(error.actual);
    const promised = linesOf(error.expected);

    return [
      ...without(promised, came).map((line) => `  promised ${line}`),
      ...without(came, promised).map((line) => `  came     ${line}`),
    ].join("\n");
  }

  return error instanceof Error ? (error.stack ?? error.message) : String(error);
}
