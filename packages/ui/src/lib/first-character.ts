const CHARACTERS = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** The letter or emoji a mark shows for a name, whole: `"😀 Ana"[0]` is half of its emoji, which draws as "�". */
export function firstCharacter(text: string): string {
  const [first] = CHARACTERS.segment(text.trim());
  return first?.segment ?? "";
}
