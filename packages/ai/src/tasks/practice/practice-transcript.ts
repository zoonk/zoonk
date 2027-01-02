export type PracticeSaid = { side: "other" | "person"; words: string };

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
