import "server-only";
import { getLocaleExampleSet } from "@/lib/public/examples/locale-example-sets";
import { cutLevel } from "@zoonk/core/plans/path/cut-path-stages";
import { type PlanPathView } from "@zoonk/core/plans/plan-path-view-contract";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";

type PathStage = PlanPathView["stages"][number];
type PathChapter = PathStage["chapters"][number];

/** A plan's path as the Plan draws it, with the goal's name on its flag. */
export type DemoPlanPathStory = { goal: string; plan: PlanPathView };

/** The learner finished the first stage and the first block of the second. */
const CURRENT_STAGE = 1;
const BLOCKS_DONE_IN_CURRENT = 1;

/**
 * Lessons in each of the example's chapters: the first is the one a short test found the learner
 * already knows, in the "Skipped" fold; the rest make the path.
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

type Block = { chapterId: string; lessons: number; title: string };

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

function chapterState({ current, unfinished }: { current: boolean; unfinished: boolean }) {
  if (!unfinished) {
    return "done";
  }

  return current ? "current" : "upcoming";
}

/**
 * One stage's chapters in path order, each with its part of the stage and the practices that close
 * its blocks; the stage's last block closes with its fight, which is the stage's end.
 */
function toChapters({
  blocks,
  doneBlocks,
  stageNumber,
  state,
}: {
  blocks: readonly Block[];
  doneBlocks: number;
  stageNumber: number;
  state: PathStage["state"];
}): PathChapter[] {
  const chapters: PathChapter[] = [];

  blocks.forEach((block, index) => {
    const done = state === "done" || index < doneBlocks;
    const last = chapters.at(-1);
    // The stage's last block closes with its fight, the stage's end; every other with a practice.
    const closer =
      index < blocks.length - 1
        ? [
            {
              kind: "practice" as const,
              planItemId: null,
              state: done ? ("done" as const) : ("todo" as const),
              stopKey: `practice:${stageNumber}:${index}`,
            },
          ]
        : [];

    if (last?.chapterId === block.chapterId) {
      last.closers.push(...closer);
      last.lessonsDone += done ? block.lessons : 0;
      last.lessonsTotal += block.lessons;
      return;
    }

    chapters.push({
      cells: null,
      chapterId: block.chapterId,
      closers: closer,
      far: false,
      key: `${block.chapterId}:${stageNumber}`,
      lessonsDone: done ? block.lessons : 0,
      lessonsTotal: block.lessons,
      skillId: null,
      skills: [],
      state: "upcoming",
      subject: null,
      title: block.title,
      unitCall: null,
      writing: false,
    });
  });

  const current = state === "current" ? chapters.findIndex((chapter) => isUnfinished(chapter)) : -1;

  return chapters.map((chapter, index) => ({
    ...chapter,
    cells: index === current ? lessonCells(chapter.lessonsDone, chapter.lessonsTotal) : null,
    state: chapterState({ current: index === current, unfinished: isUnfinished(chapter) }),
  }));
}

function isUnfinished(chapter: Pick<PathChapter, "lessonsDone" | "lessonsTotal">): boolean {
  return chapter.lessonsDone < chapter.lessonsTotal;
}

/**
 * The plan about light on the Plan, cut into blocks and stages as core cuts a course's lessons: the
 * first stage done, the second open on its chapters and its fight, the rest ahead, and the chapter a
 * test found known in the "Skipped" fold.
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

  const cut = cutLevel(
    chapters.map((chapter) => ({
      chapterId: chapter.id,
      key: `skill:${chapter.id}`,
      lessons: chapter.lessons,
      round: 1,
      skillId: null,
      status: "todo" as const,
    })),
  );

  const stages = cut.map((stage, index): PathStage => {
    const number = index + 1;
    const state = stageState(index);
    const doneBlocks = state === "current" ? BLOCKS_DONE_IN_CURRENT : 0;

    const blocks = stage.blocks.map(({ items }) => ({
      chapterId: items[0]?.chapterId ?? "",
      lessons: items.reduce((sum, item) => sum + (item.lessons ?? 1), 0),
      title: titles.get(items[0]?.chapterId ?? "") ?? "",
    }));

    const stageChapters = toChapters({ blocks, doneBlocks, stageNumber: number, state });

    return {
      chapters: stageChapters,
      end: {
        kind: "trickster",
        planItemId: null,
        state: state === "done" ? "done" : "todo",
        stopKey: `boss:${number}`,
      },
      lessonsDone: stageChapters.reduce((sum, chapter) => sum + chapter.lessonsDone, 0),
      lessonsTotal: stageChapters.reduce((sum, chapter) => sum + chapter.lessonsTotal, 0),
      number,
      state,
    };
  });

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
