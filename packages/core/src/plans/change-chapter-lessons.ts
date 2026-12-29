import "server-only";
import { type TransactionClient, eq, foundRow, sameAs, sql, tables } from "@zoonk/db";
import { trackPlanEdited } from "../analytics/track-plan-edited";
import { oweGoalLessons } from "../follow-ups/owe-goal-lessons";
import { libraryRowsVisibleTo } from "../library/_utils/library-visibility";
import { findReleaseChapter } from "../library/products/learner-releases";
import { chapterSelection } from "./_utils/chapter-selection";
import { findLessonFinishes } from "./_utils/lesson-finishes";
import { findOwnedPlan } from "./_utils/owned-plan";
import { type PlanContext } from "./_utils/plan-context";
import { writePlanMetadata } from "./_utils/plan-metadata-write";
import { revalidatePlanTags } from "./_utils/replan";
import { readPathItem } from "./path/build-path";
import { pathInputsKey } from "./path/compute-path";
import { type LessonSubject, subjectsBySkill } from "./path/lesson-subject";
import { type PathItem } from "./path/path-item";
import { getLessonKey } from "./path/plan-units";
import { savePathItems } from "./path/save-path-items";
import { listStageGroups, listStageRows, listStages } from "./path/stages";
import { unlessPlanConflict } from "./plan-conflict";
import { refreshGoalPath } from "./refresh-goal-path";

function insertLessons({
  chapterId,
  finishes,
  items,
  lessons,
  subject,
}: {
  chapterId: string;
  finishes: ReadonlyMap<string, Date>;
  items: PathItem[];
  lessons: readonly { id: string; title: string }[];
  subject: LessonSubject | undefined;
}) {
  const own = items.findLastIndex((item) => item.chapterId === chapterId && item.kind === "lesson");

  const index =
    own === -1
      ? items.findLastIndex((item) => item.kind === "lesson" || item.kind === "chapter")
      : own;

  // Added lessons are in no stage until the path is cut again, so what the learner started keeps
  // only the lessons it held, and the new ones follow it in stages of their own.
  const group = listStageGroups(listStages(items)).find(({ stages }) =>
    stages.some(
      (stage) => stage.id !== null && stage.lessons.some((item) => item === items[index]),
    ),
  );

  const last = group?.stages.flatMap((stage) => listStageRows(stage)).at(-1);
  const end = last ? items.indexOf(last) : index;

  const additions = lessons.map((lesson): PathItem => ({
    chapterId,
    completedAt: finishes.get(lesson.id) ?? null,
    facts: subject ? { subject } : null,
    id: null,
    key: getLessonKey(lesson.id),
    kind: "lesson",
    lessonId: lesson.id,
    lessons: null,
    skillId: null,
    stageId: null,
    status: finishes.has(lesson.id) ? "done" : "todo",
    title: lesson.title,
  }));

  return items.toSpliced(end + 1, 0, ...additions);
}

async function editLessons({
  chapterId,
  context,
  quote,
  tx,
}: {
  chapterId: string;
  context: PlanContext;
  quote: string;
  tx: TransactionClient;
}) {
  const { goal, plan } = context;
  const visible = libraryRowsVisibleTo(goal.userId);

  const chapter = await tx.query.chapters.findFirst({
    columns: {},
    where: {
      ...visible,
      id: chapterId,
      ...(goal.kind === "language" && {
        language: goal.language,
        targetLanguage: sameAs(goal.targetLanguage),
      }),
    },
    with: {
      lessons: {
        columns: {},
        orderBy: { position: "asc" },
        where: { lesson: visible },
        with: { lesson: { columns: { id: true, setAsideAt: true, title: true } } },
      },
    },
  });

  if (!chapter) {
    return "notFound";
  }

  const lessons = chapter.lessons.map((row) => row.lesson);

  const { graph } = context.state;

  const release =
    goal.kind !== "language" && !context.items.some((item) => item.chapterId === chapterId)
      ? await findReleaseChapter({ chapterId, db: tx, goal, graph })
      : null;

  const selection = chapterSelection({
    chapterId,
    goal,
    includeNewChapter: goal.kind === "language" || Boolean(release),
    lessons,
    plan: { ...plan, items: context.items, settings: context.state.settings },
  });

  if (!selection || selection.change.quote !== quote) {
    return "conflict";
  }

  const selected = new Set(selection.lessonIds);

  const path = context.items.flatMap((item) => readPathItem(item) ?? []);
  const undo = selection.change.kind === "undo";

  const courseSkill = release
    ? (graph.skills.find((skill) => skill.courseIds?.includes(release.courseId)) ??
      graph.skills.findLast((skill) => !skill.extra))
    : null;

  const items = undo
    ? path.filter((item) => !item.lessonId || !selected.has(item.lessonId))
    : insertLessons({
        chapterId,
        finishes: await findLessonFinishes({ lessonIds: selection.lessonIds, planId: plan.id, tx }),
        items: path,
        lessons: lessons.filter((lesson) => selected.has(lesson.id)),
        subject: courseSkill ? subjectsBySkill(graph).get(courseSkill.skillId) : undefined,
      });

  const settings = {
    ...context.state.settings,
    chapterLessons: [
      ...(context.state.settings.chapterLessons ?? []).filter(
        (choice) => choice.chapterId !== chapterId,
      ),
      { chapterId, included: !undo, lessonIds: selection.lessonIds },
    ],
  };

  foundRow(
    await tx
      .update(tables.plans)
      .set({
        inputVersion: sql`${tables.plans.inputVersion} + 1`,
        inputsKey: pathInputsKey({ goal, items, state: { ...context.state, settings } }),
        settings,
        version: sql`${tables.plans.version} + 1`,
      })
      .where(eq(tables.plans.id, plan.id))
      .returning({ id: tables.plans.id }),
  );

  await savePathItems({ context, items, tx });
  await oweGoalLessons({ db: tx, goalId: goal.id, userId: goal.userId });

  return selection.change.kind;
}

export async function changeChapterLessons({
  chapterId,
  goalId,
  quote,
}: {
  chapterId: string;
  goalId: string;
  quote: string;
}): Promise<{ status: "applied" | "conflict" | "notFound" | "unauthorized" }> {
  const owned = await findOwnedPlan({ goalId });

  if (owned.status !== "ready") {
    return owned;
  }

  const { context } = owned;

  const result = await unlessPlanConflict(() =>
    writePlanMetadata({ context, write: (tx) => editLessons({ chapterId, context, quote, tx }) }),
  );

  if (result === "add" || result === "undo") {
    // Cuts the stages again around the lessons that came or went.
    await refreshGoalPath({ goalId, keepsOpenUndo: true, onConflict: "yield" });
  }

  revalidatePlanTags(context.goal.userId);

  if (result === "notFound") {
    return { status: "notFound" };
  }

  if (!result || result === "conflict") {
    return { status: "conflict" };
  }

  trackPlanEdited({
    changeKind: result === "add" ? "addChapterLessons" : "undoChapterLessons",
    goalId,
    userId: context.goal.userId,
  });

  return { status: "applied" };
}
