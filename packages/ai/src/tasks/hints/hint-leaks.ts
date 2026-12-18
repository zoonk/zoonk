function normalize(text: string): string {
  return text.replaceAll(/\s+/gu, " ").trim();
}

/**
 * The solution's own lines that a hint may never contain whole: the editable lines it changes, or
 * the whole query. Expected output isn't one: a code runner shows it while the learner works.
 */
export function solutionLines({
  editableLines,
  solution,
  starterCode,
}: {
  editableLines?: readonly number[];
  solution: string;
  starterCode?: string;
}): string[] {
  if (!editableLines || starterCode === undefined) {
    return [normalize(solution)].filter(Boolean);
  }

  const starter = starterCode.split("\n");
  const lines = solution.split("\n");

  return editableLines
    .map((line) => ({
      fixed: normalize(lines[line - 1] ?? ""),
      given: normalize(starter[line - 1] ?? ""),
    }))
    .filter(({ fixed, given }) => fixed !== "" && fixed !== given)
    .map(({ fixed }) => fixed);
}

/** A hint that writes a fixed line or the finished query whole gives the answer away. */
export function hintLeaksSolution({ hint, lines }: { hint: string; lines: readonly string[] }) {
  const text = normalize(hint);
  return lines.some((line) => text.includes(line));
}
