/** `person` is whoever practices, `other` the one our rules move. */
export type PracticeSaid = { side: "other" | "person"; words: string };

/** Numbered over the whole conversation, so an answer can point at a line instead of quoting it. */
export function formatPracticeTranscript(lines: readonly PracticeSaid[]): string {
  if (lines.length === 0) {
    return "(nothing yet)";
  }

  return lines
    .map(
      ({ side, words }, index) =>
        `${index + 1}. ${side === "person" ? "PERSON" : "OTHER"}: ${words || "(silence)"}`,
    )
    .join("\n");
}

export function formatPracticeList(items: readonly string[]): string {
  return items.map((item, index) => `${index}. ${item}`).join("\n");
}
