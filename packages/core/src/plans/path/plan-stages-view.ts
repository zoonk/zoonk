import { countLessonProgress } from "../_utils/work-progress";
import { type PlanPathFields } from "../plan-path-view-contract";
import { type PlanUnitCallView } from "../plan-view-contract";
import { chapterKey } from "./chapter-turns";
import { runsOf } from "./lesson-blocks";
import { type PathItem, isCloser } from "./path-item";
import {
  type PathBlock,
  type PathStageRows,
  findNextItem,
  getCloserKind,
  isPathLesson,
  listPathStages,
  toCloserView,
  toPathStage,
} from "./path-stages";

type PlanStage = PlanPathFields["stages"][number];
type PlanChapter = PlanStage["chapters"][number];

type ChapterContext = {
  calls: boolean;
  chapterTitles: ReadonlyMap<string, string>;
  /** The block practices the learner's practice choice leaves out today. */
  hidden: ReadonlySet<string>;
  isExam: boolean;
  next: PathItem | undefined;
  unitCalls: ReadonlyMap<string, PlanUnitCallView>;
};

function toUnitCall(view: PlanUnitCallView | undefined): PlanChapter["unitCall"] {
  return view
    ? {
        block: view.block ?? null,
        characterName: view.characterName ?? null,
        minutes: view.minutes,
        planItemId: view.planItemId,
        scenarioTitle: view.scenarioTitle ?? null,
        state: view.state,
      }
    : null;
}

function toCells({
  lessons,
  next,
}: {
  lessons: readonly PathItem[];
  next: PathItem | undefined;
}): NonNullable<PlanChapter["cells"]> {
  return lessons.flatMap((item) =>
    Array.from({ length: item.lessons ?? 1 }, (_, index) => {
      if (item.status === "testedOut") {
        return "known" as const;
      }

      if (item.status === "done") {
        return "done" as const;
      }

      if (!item.lessonId) {
        return "writing" as const;
      }

      return item === next && index === 0 ? ("next" as const) : ("todo" as const);
    }),
  );
}

function getTitle({
  chapterTitles,
  item,
}: Pick<ChapterContext, "chapterTitles"> & { item: PathItem }): string {
  return chapterTitles.get(item.chapterId ?? "") ?? item.title;
}

function toChapter({
  blocks,
  context: { calls, chapterTitles, hidden, isExam, next, unitCalls },
  stage,
}: {
  blocks: readonly PathBlock<PathItem>[];
  context: ChapterContext;
  stage: PathStageRows<PathItem>;
}): PlanChapter[] {
  const lessons = blocks.flatMap((block) => block.lessons.filter((item) => isPathLesson(item)));

  const closers = blocks.flatMap(({ closer }) =>
    closer && isCloser(closer) && !hidden.has(closer.key) ? [closer] : [],
  );

  const [first] = lessons;

  if (!first) {
    return [];
  }

  const { known, studied, total } = countLessonProgress(lessons);

  // What ends the stage is a place of its own, except a call, which its unit's row holds.
  const endsStage =
    next !== undefined &&
    next === stage.end &&
    isCloser(next) &&
    getCloserKind({ calls, kind: next.kind }) !== "call";

  const current = !endsStage && [...lessons, ...closers].some((item) => item === next);
  const writing = lessons.some((item) => !item.lessonId && item.status === "todo");
  const far = writing && !current;
  const over = known + studied === total ? "done" : "upcoming";

  return [
    {
      cells: current ? toCells({ lessons, next }) : null,
      chapterId: first.chapterId,
      closers: closers
        .filter((item) => item !== stage.end && item.status !== "testedOut")
        .map((item) => toCloserView({ calls, item })),
      far,
      key: `${stage.id}:${first.key}`,
      lessonsDone: known + studied,
      ...(known > 0 && { lessonsKnown: known }),
      lessonsTotal: total,
      skillId: far ? first.skillId : null,
      skills: !first.chapterId && known === total ? [first.title] : [],
      state: current ? "current" : over,
      subject: isExam ? first.facts?.subject?.area || null : null,
      title: getTitle({ chapterTitles, item: first }),
      unitCall: toUnitCall(closers.map((item) => unitCalls.get(item.key)).find(Boolean)),
      writing,
    },
  ];
}

export function toPlanStages({
  items,
  ...context
}: Omit<ChapterContext, "next"> & { items: readonly PathItem[] }): PlanStage[] {
  const next = findNextItem(items);

  return listPathStages(items).flatMap((stage): PlanStage[] => {
    const view = toPathStage({ calls: context.calls, stage });

    if (!view) {
      return [];
    }

    const taught = stage.blocks.flatMap((block) => {
      const first = block.lessons.find((item) => isPathLesson(item));
      return first ? [{ block, key: chapterKey(first) }] : [];
    });

    const visits = runsOf(taught, ({ key }) => key);

    const open = stage.items.some((item) => item === next) ? "current" : "upcoming";

    return [
      {
        ...view,
        chapters: visits.flatMap((parts) =>
          toChapter({
            blocks: parts.map(({ block }) => block),
            context: { ...context, next },
            stage,
          }),
        ),
        ...(stage.lessonsKnown > 0 && { lessonsKnown: stage.lessonsKnown }),
        state: stage.complete ? "done" : open,
      },
    ];
  });
}
