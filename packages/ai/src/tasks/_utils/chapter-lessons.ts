export type ChapterLesson = {
  title: string;
  canDo?: string;
  /** `before`: the learner meets it before this lesson. `after`: it comes next. */
  order: "after" | "before";
  /** What it teaches: its summary card once written, its planned skills before that. */
  ideas?: string[];
  /** The cases, numbers and questions it uses: its screens once written, its plan before that. */
  examples?: string[];
  /** Its situation's role and stakes, which later lessons in the chapter keep. */
  situation?: string;
};

const ORDER_LABELS: Record<ChapterLesson["order"], string> = {
  after: "Taught next",
  before: "Already taught",
};

function formatItems(label: string, items: readonly string[] = []): string[] {
  return items.length === 0 ? [] : [`  ${label}:`, ...items.map((item) => `    - ${item}`)];
}

function formatLesson(lesson: ChapterLesson): string {
  return [
    `- ${ORDER_LABELS[lesson.order]}: ${lesson.title}`,
    lesson.canDo ? `  Can do: ${lesson.canDo}` : null,
    lesson.situation ? `  Situation: ${lesson.situation}` : null,
    ...formatItems("Ideas", lesson.ideas),
    ...formatItems("Examples", lesson.examples),
  ]
    .filter((line) => line !== null)
    .join("\n");
}

export function formatChapterLessons(lessons: readonly ChapterLesson[] = []): string {
  return lessons.length === 0
    ? "none"
    : `\n${lessons.map((lesson) => formatLesson(lesson)).join("\n")}`;
}
