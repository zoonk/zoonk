const LONGEST = 40;

const dropEnd = (words: string) => words.trim().replace(/[.!:;,…]+$/u, "");

/** What a teacher asks for, named by how it starts: its first sentence, or as many of its words as fit in a title. */
export function nameOwnWork({ locale, prompt }: { locale: string; prompt: string }): string {
  const [first] = new Intl.Segmenter(locale, { granularity: "sentence" }).segment(prompt.trim());
  const sentence = dropEnd(first?.segment ?? "");

  if (sentence.length <= LONGEST) {
    return sentence;
  }

  const start = sentence.slice(0, LONGEST);
  const lastSpace = start.lastIndexOf(" ");
  return `${start.slice(0, lastSpace > 0 ? lastSpace : LONGEST)}…`;
}

/** One short line is the whole of its name, and isn't said again under it. */
export function isAllInName({ name, prompt }: { name: string; prompt: string }): boolean {
  return dropEnd(prompt) === dropEnd(name);
}
