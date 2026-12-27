import "server-only";
import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { type WriteLessonDraftParams } from "@zoonk/ai/tasks/lesson-writer/lesson-writer";
import { type StepKind, db } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { libraryRowsFor } from "../../_utils/library-visibility";
import { type PrivateTo } from "../../private-to";
import { readLessonMapSentences } from "../lesson-map";
import { CURRENT_STEPS } from "../lesson-versions";
import { parseStoredLessonSpec } from "./stored-lesson-spec";

export type ChapterLesson = NonNullable<WriteLessonDraftParams["chapterLessons"]>[number];

const MAX_EXAMPLES = 6;

const EXAMPLE_FIELDS: Partial<Record<StepKind, readonly string[]>> = {
  check: ["context", "question"],
  hook: ["question", "text"],
  typedAnswer: ["context", "question"],
  workedExample: ["problem"],
};

const SHOWN_CASE_FIELDS = ["title", "text"] as const;

const EXAMPLE_SCREENS: ReadonlySet<LessonSpec["screens"][number]["kind"]> = new Set([
  "application",
  "check",
  "guess",
  "hook",
  "workedExample",
]);

const WRITTEN_SCREENS = {
  columns: { content: true, kind: true },
  orderBy: { position: "asc" },
  where: CURRENT_STEPS,
} as const;

type StoredStep = { content: unknown; kind: StepKind };

/** A lesson's cases on its drawing or its tool are screens that explain, and what each shows is in its text. */
function isShownCase({ drawn }: Record<string, unknown>): boolean {
  return isJsonObject(drawn) && (drawn.kind === "watch" || drawn.kind === "tool");
}

function describeStep({ content, kind }: StoredStep): string | null {
  if (!isJsonObject(content)) {
    return null;
  }

  const fields = isShownCase(content) ? SHOWN_CASE_FIELDS : (EXAMPLE_FIELDS[kind] ?? []);

  const text = fields
    .map((field) => content[field])
    .filter((value): value is string => typeof value === "string")
    .join(" ")
    .replaceAll(/\s+/gu, " ")
    .trim();

  return text.length > 0 ? text : null;
}

function getPlannedExamples(spec: LessonSpec | null): string[] {
  if (!spec) {
    return [];
  }

  return [
    ...spec.skills.map((skill) => skill.example),
    ...spec.screens
      .filter((screen) => EXAMPLE_SCREENS.has(screen.kind))
      .map((screen) => screen.brief),
  ];
}

function describeLesson({
  spec,
  steps,
  summary,
}: {
  spec: unknown;
  steps: readonly StoredStep[];
  summary: unknown;
}): Pick<ChapterLesson, "examples" | "ideas"> {
  const planned = parseStoredLessonSpec(spec);
  const summaryIdeas = readLessonMapSentences(summary);
  const written = steps.flatMap((step) => describeStep(step) ?? []);

  return {
    examples: (written.length > 0 ? written : getPlannedExamples(planned)).slice(0, MAX_EXAMPLES),
    ideas:
      summaryIdeas.length > 0
        ? summaryIdeas
        : (planned?.skills.map((skill) => skill.description) ?? []),
  };
}

/** The cases, numbers and questions one lesson uses, planned or written. */
export async function loadLessonExamples(lessonId: string): Promise<string[]> {
  const lesson = await db.query.lessons.findFirst({
    columns: { spec: true, summary: true },
    where: { id: lessonId },
    with: { steps: WRITTEN_SCREENS },
  });

  return lesson ? (describeLesson(lesson).examples ?? []) : [];
}

export async function loadChapterLessons({
  chapterId,
  lessonId,
  readers,
}: {
  chapterId: string | null;
  lessonId: string;
  readers: PrivateTo;
}): Promise<ChapterLesson[]> {
  if (!chapterId) {
    return [];
  }

  const placements = await db.query.chapterLessons.findMany({
    orderBy: { position: "asc" },
    where: { chapterId, lesson: libraryRowsFor(readers) },
    with: {
      lesson: {
        columns: { canDo: true, spec: true, summary: true, title: true },
        with: { steps: WRITTEN_SCREENS },
      },
    },
  });

  const ownPosition = placements.find((placement) => placement.lessonId === lessonId)?.position;

  return placements
    .filter((placement) => placement.lessonId !== lessonId)
    .map(({ lesson, position }) => ({
      canDo: lesson.canDo ?? undefined,
      order: ownPosition !== undefined && position < ownPosition ? "before" : "after",
      title: lesson.title,
      ...describeLesson(lesson),
    }));
}
