import { type PlanPathFields } from "@zoonk/core/plans/plan-path-view-contract";

type StageChapter = PlanPathFields["stages"][number]["chapters"][number];

/** A chapter of the plan, whole: its lessons in every stage it's part of. */
export type PlanChapter = Pick<
  StageChapter,
  "chapterId" | "far" | "key" | "lessonsDone" | "lessonsTotal" | "skillId" | "skills" | "title"
> & { lessonsKnown: number; state: StageChapter["state"]; writing: boolean };

const KNOWN = "known";

/** Topics placement found known have no chapter to open, so they're one row, where the first is. */
function getChapterKey({ chapterId, key, skillId, skills }: StageChapter): string {
  return skills.length > 0 ? KNOWN : (chapterId ?? skillId ?? key);
}

function getState(parts: readonly StageChapter[]): StageChapter["state"] {
  if (parts.some(({ state }) => state === "current")) {
    return "current";
  }

  return parts.every(({ state }) => state === "done") ? "done" : "upcoming";
}

function sum(parts: readonly StageChapter[], count: (part: StageChapter) => number): number {
  return parts.reduce((total, part) => total + count(part), 0);
}

/** The plan's chapters in path order, each once. */
export function listPlanChapters(stages: PlanPathFields["stages"]): PlanChapter[] {
  const parts = Map.groupBy(
    stages.flatMap(({ chapters }) => chapters),
    (chapter) => getChapterKey(chapter),
  );

  return [...parts].flatMap(([key, own]) => {
    const [first] = own;

    return first
      ? [
          {
            chapterId: first.chapterId,
            far: first.far,
            key,
            lessonsDone: sum(own, ({ lessonsDone }) => lessonsDone),
            lessonsKnown: sum(own, ({ lessonsKnown = 0 }) => lessonsKnown),
            lessonsTotal: sum(own, ({ lessonsTotal }) => lessonsTotal),
            skillId: first.skillId,
            skills: own.flatMap(({ skills }) => skills),
            state: getState(own),
            title: first.title,
            writing: first.writing,
          },
        ]
      : [];
  });
}
