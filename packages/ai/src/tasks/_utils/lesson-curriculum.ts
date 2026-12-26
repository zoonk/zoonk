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

/** Where the plan teaches and practices each part, by 0-based screen. */
type PartCoverage = { part: number; practicedOn: number[]; taughtOn: number[] };

/** A reviewer's answer on whether someone who does the lesson or the class learns to do a part. */
export type PartVerdict = { isTaught: boolean; model: string; part: number };

/** Something the lesson's pictures show again and again, with the one look it has in all of them. */
export type LessonThing = { look: string; name: string };

export type PlannedCurriculum = LessonCurriculum & {
  coverage: PartCoverage[];
  /** Missing on a plan saved before pictures shared their things. */
  things?: LessonThing[];
  /** Set on a published lesson, by the review it passed. */
  verdicts?: PartVerdict[];
};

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

/** With its line break, so a lesson without things adds nothing to its prompt. */
function formatThings(things: readonly LessonThing[] = []): string {
  return things.length > 0
    ? `THINGS:\n${things.map(({ look, name }) => `- ${name}: ${look}`).join("\n")}\n`
    : "";
}

function toScreenNumbers(screens: readonly number[]): string {
  return screens.map((screen) => screen + 1).join(", ");
}

/** With its line breaks, so a lesson that answers no curriculum adds nothing to its prompt. */
export function formatLessonCurriculum(
  curriculum: LessonCurriculum | PlannedCurriculum | undefined,
): string {
  if (!curriculum) {
    return "";
  }

  const parts = curriculum.parts.map(({ asks, code, example }, index) => {
    const planned =
      "coverage" in curriculum ? curriculum.coverage.find(({ part }) => part === index) : null;

    const screens = planned
      ? ` (taught on screens ${toScreenNumbers(planned.taughtOn)}; practiced on ${toScreenNumbers(planned.practicedOn)})`
      : "";

    const shown = example ? `\n   Its official example, never used as a case: "${example}"` : "";

    return `${index + 1}. ${code}: "${asks}"${screens}${shown}`;
  });

  const things = "things" in curriculum ? formatThings(curriculum.things) : "";
  return `${formatOfficialItems(curriculum.items)}\nTEACH_THIS:\n${parts.join("\n")}\n${things}`;
}
