import "server-only";
import { getLocaleExampleSet } from "@/lib/public/examples/locale-example-sets";
import { type PathStage as CutStage, cutPathStages } from "@zoonk/core/plans/path/cut-path-stages";
import { type PlanPathView } from "@zoonk/core/plans/plan-path-view-contract";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";

type PathStage = PlanPathView["stages"][number];
type PathChapter = PathStage["chapters"][number];
type ChapterLesson = Parameters<typeof cutPathStages>[0]["items"][number];

/** A plan's path as All stages draws it, with the goal's name on its flag. */
export type DemoPlanPathStory = { goal: string; plan: PlanPathView };

/** The learner won the first fight and finished one lesson of the stage after it. */
const CURRENT_STAGE = 3;
const LESSONS_DONE_IN_CURRENT = 1;

/**
 * Lessons in each of the example's chapters: the first is the one a short test found the learner
 * already knows, in the skipped lessons; the rest make the path.
 */
const CHAPTER_SIZES: readonly { lessons: number }[] = [
  { lessons: 6 },
  { lessons: 9 },
  { lessons: 6 },
  { lessons: 8 },
  { lessons: 6 },
];

function exampleId(kind: number, index: number): string {
  return `00000000-0000-4000-8000-${String(kind * 1000 + index).padStart(12, "0")}`;
}

function lessonCell(index: number, done: number): "done" | "next" | "todo" {
  if (index < done) {
    return "done";
  }

  return index === done ? "next" : "todo";
}

function lessonCells(done: number, total: number): PathChapter["cells"] {
  return Array.from({ length: total }, (_, index) => lessonCell(index, done));
}

function stageState(index: number): PathStage["state"] {
  if (index < CURRENT_STAGE) {
    return "done";
  }

  return index === CURRENT_STAGE ? "current" : "upcoming";
}

function toStage({
  index,
  stage: { closer, id, items },
  title,
}: {
  index: number;
  stage: CutStage<ChapterLesson>;
  title: string;
}): PathStage {
  const state = stageState(index);
  const lessonsTotal = items.reduce((sum, item) => sum + (item.lessons ?? 1), 0);
  const current = state === "current";
  const doing = current ? LESSONS_DONE_IN_CURRENT : 0;
  const lessonsDone = state === "done" ? lessonsTotal : doing;
  const chapterId = items[0]?.chapterId ?? null;

  const chapter: PathChapter = {
    cells: current ? lessonCells(lessonsDone, lessonsTotal) : null,
    chapterId,
    closers: [],
    far: false,
    key: `${chapterId}:${id}`,
    lessonsDone,
    lessonsTotal,
    skillId: null,
    skills: [],
    state,
    subject: null,
    title,
    unitCall: null,
    writing: false,
  };

  return {
    chapters: [chapter],
    end: closer && {
      kind: "trickster",
      planItemId: null,
      state: state === "done" ? "done" : "todo",
      stopKey: closer.key,
    },
    lessonsDone,
    lessonsTotal,
    number: index + 1,
    state,
  };
}

/**
 * The plan about light on All stages, cut into stages as core cuts a course's lessons: the first
 * group done with its fight won, the stage after it under way, the rest ahead, and the chapter a
 * test found known in the skipped lessons.
 */
export async function getPlanPathStory(): Promise<DemoPlanPathStory> {
  const { topic } = getLocaleExampleSet(await getAppLocale());

  const [known, ...chapters] = topic.chapters.map((title, index) => ({
    id: exampleId(1, index),
    lessons: CHAPTER_SIZES[index]?.lessons ?? 0,
    title,
  }));

  const skippedLessons = known?.lessons ?? 0;
  const titles = new Map(chapters.map((chapter) => [chapter.id, chapter.title]));

  const cut = cutPathStages<ChapterLesson>({
    items: chapters.map((chapter) => ({
      chapterId: chapter.id,
      key: `skill:${chapter.id}`,
      lessons: chapter.lessons,
      round: 1,
      skillId: null,
      status: "todo",
    })),
    order: { kind: "learn" },
    prerequisites: new Map(),
    saved: [],
  });

  const stages = cut.stages.map((stage, index) =>
    toStage({ index, stage, title: titles.get(stage.items[0]?.chapterId ?? "") ?? "" }),
  );

  const total = stages.reduce((sum, stage) => sum + stage.lessonsTotal, 0);
  const studied = stages.reduce((sum, stage) => sum + stage.lessonsDone, 0);
  const goalId = exampleId(2, 0);

  const plan: PlanPathView = {
    access: { mocksRequirePlus: false },
    areas: [],
    bases: null,
    changes: [],
    course: null,
    examChoices: [],
    examDate: null,
    examDocument: "notice",
    focusTest: null,
    goalId,
    keepsStudying: false,
    languageAim: null,
    next: null,
    notice: null,
    numbers: { known: skippedLessons, studied, total: total + skippedLessons },
    ownLevel: null,
    pendingRedos: [],
    planId: exampleId(2, 1),
    ready: true,
    skipped: {
      lessons: skippedLessons,
      rows: known
        ? [
            {
              items: [],
              key: `chapter:${known.id}`,
              kind: "chapter",
              lessons: skippedLessons,
              number: null,
              title: known.title,
            },
          ]
        : [],
    },
    stages,
    state: null,
    steering: {
      difficultyBias: "standard",
      lessonsStudied: studied,
      mocks: null,
      practice: { amount: "usual", until: null },
      review: { off: false, until: null },
      skippedActivities: [],
    },
    writtenPractice: null,
  };

  return { goal: topic.name, plan };
}
