import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { trackPlanEdited } from "../analytics/track-plan-edited";
import { oweGoalLessons } from "../follow-ups/owe-goal-lessons";
import { libraryRowsVisibleTo } from "../library/_utils/library-visibility";
import { findReleaseChapter } from "../library/products/learner-releases";
import { replacePreparedSet } from "../sets/_utils/open-set";
import { settleOpenSet } from "../sets/_utils/settle-stop";
import { chapterSelection } from "./_utils/chapter-selection";
import { findOwnedPlan } from "./_utils/owned-plan";
import { type PlanContext } from "./_utils/plan-context";
import { writePlanMetadata } from "./_utils/plan-metadata-write";
import { revalidatePlanTags } from "./_utils/replan";
import { type BuiltPathItem } from "./path/build-path";
import { pathInputsKey } from "./path/compute-path";
import { type LessonSubject, subjectsBySkill } from "./path/lesson-subject";
import { getItemKey } from "./path/path-item";
import { getLessonKey } from "./path/plan-units";
import { savePathItems } from "./path/save-path-items";
import { unlessPlanConflict } from "./plan-conflict";

function insertLessons({
  chapterId,
  items,
  lessons,
  subject,
}: {
  chapterId: string;
  items: BuiltPathItem[];
  lessons: readonly { id: string; title: string }[];
  subject: LessonSubject | undefined;
}) {
  const own = items.findLastIndex((item) => item.chapterId === chapterId && item.kind === "lesson");

  const index =
    own === -1
      ? items.findLastIndex((item) => item.kind === "lesson" || item.kind === "chapter")
      : own;

  const phase = items[index]?.phase ?? 0;

  const additions = lessons.map((lesson): BuiltPathItem => ({
    chapterId,
    completedAt: null,
    facts: subject ? { subject } : null,
    id: null,
    key: getLessonKey(lesson.id),
    kind: "lesson",
    lessonId: lesson.id,
    lessons: null,
    phase,
    skillId: null,
    status: "todo",
    title: lesson.title,
  }));

  return items.toSpliced(index + 1, 0, ...additions);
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

  const chapter = await tx.chapter.findFirst({
    select: {
      lessons: {
        orderBy: { position: "asc" },
        select: { lesson: { select: { id: true, setAsideAt: true, title: true } } },
        where: { lesson: visible },
      },
    },
    where: {
      ...visible,
      id: chapterId,
      ...(goal.kind === "language" && {
        language: goal.language,
        targetLanguage: goal.targetLanguage,
      }),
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

  const path = context.items.map((item): BuiltPathItem => ({
    chapterId: item.chapterId,
    completedAt: item.completedAt,
    facts: item.facts ?? null,
    id: item.id,
    key: getItemKey(item),
    kind: item.kind,
    lessonId: item.lessonId,
    lessons: item.lessons ?? null,
    phase: item.phase,
    skillId: item.skillId,
    status: item.status,
    title: item.titleSnapshot,
  }));

  const undo = selection.change.kind === "undo";

  const courseSkill = release
    ? (graph.skills.find((skill) => skill.courseIds?.includes(release.courseId)) ??
      graph.skills.findLast((skill) => !skill.extra))
    : null;

  const items = undo
    ? path.filter((item) => !item.lessonId || !selected.has(item.lessonId))
    : insertLessons({
        chapterId,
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

  await tx.plan.update({
    data: {
      inputVersion: { increment: 1 },
      inputsKey: pathInputsKey({ goal, items, state: { ...context.state, settings } }),
      settings,
      version: { increment: 1 },
    },
    where: { id: plan.id },
  });

  await savePathItems({ context, items, openKeys: [], tx });
  const now = new Date();
  const goalId = goal.id;

  if (!(await replacePreparedSet(tx, { goalId, now }))) {
    if (undo) {
      await tx.goalSetStop.updateMany({
        data: { finishedAt: now, status: "skipped" },
        where: {
          blockId: null,
          planItemId: {
            in: path.flatMap((item) =>
              item.id && item.lessonId && selected.has(item.lessonId) ? [item.id] : [],
            ),
          },
          set: { finishedAt: null, goalId },
          status: { in: ["todo", "known"] },
        },
      });

      await settleOpenSet(tx, { goalId, now });
    }

    await oweGoalLessons({ db: tx, goalId, userId: goal.userId });
  }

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
