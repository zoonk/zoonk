/** One entry of an official curriculum, as it's published. */
export type OfficialItem = {
  /** What the curriculum calls it, or its own number in the list when it has no codes. */
  code: string;
  /** Word for word, never retyped or shortened. */
  text: string;
  /** What the same document says it means, when it does. */
  explanation: string | null;
  examples: string | null;
};

/** A piece of an item's text, quoted, that one lesson or class answers. */
export type CurriculumPart = {
  asks: string;
  code: string;
  /** The words of it that are only the official text's own example. Missing on a plan saved before. */
  example?: string | null;
};

/** What the official curriculum expects of a lesson. */
export type LessonCurriculum = { items: OfficialItem[]; parts: CurriculumPart[] };

/** A reader's answer on whether someone who does the lesson or the class learns to do a part. */
export type PartVerdict = { isTaught: boolean; model: string; part: number };

/** What a lesson owes, with the answers of whoever read it before it was published. */
export type TaughtCurriculum = LessonCurriculum & { verdicts?: PartVerdict[] };

function formatItem({ code, examples, explanation, text }: OfficialItem): string {
  return [
    `- ${code}: ${text}`,
    explanation && `  Its own explanation: ${explanation}`,
    examples && `  Its own examples: ${examples}`,
  ]
    .filter(Boolean)
    .join("\n");
}

export function formatOfficialItems(items: readonly OfficialItem[]): string {
  return `OFFICIAL:\n${items.map((item) => formatItem(item)).join("\n")}`;
}

/** With its line breaks, so a lesson that answers no curriculum adds nothing to its prompt. */
export function formatLessonCurriculum(curriculum: LessonCurriculum | undefined): string {
  if (!curriculum) {
    return "";
  }

  const parts = curriculum.parts.map(({ asks, code, example }, index) => {
    const shown = example ? `\n   Its official example, never used as a case: "${example}"` : "";
    return `${index + 1}. ${code}: "${asks}"${shown}`;
  });

  return `${formatOfficialItems(curriculum.items)}\nTEACH_THIS:\n${parts.join("\n")}\n`;
}
