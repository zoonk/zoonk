import { type PlanPathFields } from "../plan-path-view-contract";
import { type PlanUnitCallView } from "../plan-view-contract";
import { type PathItem } from "./path-item";
import { findNextItem, isPathLesson } from "./path-stages";
import {
  type NumberedStage,
  listNumberedStages,
  listStageRows,
  listStages,
  toPathStage,
} from "./stages";

type PlanStage = PlanPathFields["stages"][number];
type PlanChapter = PlanStage["chapters"][number];

type ChapterContext = {
  chapterTitles: ReadonlyMap<string, string>;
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

/** The one chapter a stage teaches. A set to play or a fight that comes next is a place of its own. */
function toChapter({
  context: { chapterTitles, isExam, next, unitCalls },
  stage,
}: {
  context: ChapterContext;
  stage: NumberedStage<PathItem>;
}): PlanChapter[] {
  const lessons = stage.lessons.filter((item) => isPathLesson(item));
  const [first] = lessons;

  if (!first) {
    return [];
  }

  const { closer, lessonsDone, lessonsKnown, lessonsTotal } = stage;
  const call = closer?.kind === "checkpoint" ? closer : null;
  const current = [...lessons, call].some((item) => item !== null && item === next);
  const writing = lessons.some((item) => !item.lessonId && item.status === "todo");
  const far = writing && !current;
  const over = lessonsDone === lessonsTotal ? "done" : "upcoming";

  return [
    {
      cells: current ? toCells({ lessons, next }) : null,
      chapterId: first.chapterId,
      closers: [],
      far,
      key: `${stage.id}:${first.key}`,
      lessonsDone,
      ...(lessonsKnown > 0 && { lessonsKnown }),
      lessonsTotal,
      skillId: far ? first.skillId : null,
      skills: !first.chapterId && lessonsKnown === lessonsTotal ? [first.title] : [],
      state: current ? "current" : over,
      subject: isExam ? first.facts?.subject?.area || null : null,
      title: getTitle({ chapterTitles, item: first }),
      unitCall: toUnitCall(call ? unitCalls.get(call.key) : undefined),
      writing,
    },
  ];
}

export function toPlanStages({
  items,
  ...context
}: Omit<ChapterContext, "next"> & { items: readonly PathItem[] }): PlanStage[] {
  const next = findNextItem(items);

  return listNumberedStages(listStages(items)).flatMap((stage): PlanStage[] => {
    const view = toPathStage(stage);

    if (!view) {
      return [];
    }

    const rows = listStageRows(stage);
    const open = rows.some((item) => item === next) ? "current" : "upcoming";

    return [
      {
        ...view,
        chapters: toChapter({ context: { ...context, next }, stage }),
        ...(stage.lessonsKnown > 0 && { lessonsKnown: stage.lessonsKnown }),
        state: rows.every((item) => item.status !== "todo") ? "done" : open,
      },
    ];
  });
}
