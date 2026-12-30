import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import {
  type PlanItemKind,
  type TransactionClient,
  eq,
  foundRow,
  matching,
  sql,
  tables,
} from "../../index";
import { daysFrom, localDayFrom } from "../_utils/dates";
import { localizeObject, localizeText } from "../_utils/localize";
import { SEED_PROVENANCE } from "../_utils/provenance";
import { seedId } from "../_utils/seed-id";
import { libraryIds } from "../library/library-ids";
import { type CourseLookup } from "./course-lookup";
import { buildPlanGraph, itemLessonKeys } from "./plan-graph";
import { type SeedGoal, type SeedLearner, type SeedPlanItem } from "./types";

const SUNDAY = 0;

/** Past any plan's length: items move here first, since positions are unique in a plan. */
const POSITION_OFFSET = 1_000_000;

export type LearnerScope = {
  learner: SeedLearner;
  lookup: CourseLookup;
  now: Date;
  db: TransactionClient;
  userId: string;
};

export function scopeDay(
  { learner, now }: Pick<LearnerScope, "learner" | "now">,
  day: number,
): Date {
  return localDayFrom({ date: now, days: day, timeZone: learner.timeZone });
}

export function planItemId(learner: SeedLearner, goal: SeedGoal, position: number): string {
  return seedId(`learner:${learner.key}:goal:${goal.key}:item:${position}`);
}

function learnerGoalId(learner: SeedLearner, goal: SeedGoal): string {
  return seedId(`learner:${learner.key}:goal:${goal.key}`);
}

type WrittenItem = { day: number; id: string; item: SeedPlanItem; lesson?: string };

/** Weeks run Monday to Sunday, as the planner's do. */
function getWeekEnd(scope: LearnerScope): number {
  const weekday = scopeDay(scope, 0).getUTCDay();
  return weekday === SUNDAY ? 0 : DAYS_PER_WEEK - weekday;
}

function isOnPlan(item: SeedPlanItem, weekEnd: number): boolean {
  if (item.status !== "todo") {
    return true;
  }

  if (item.day !== undefined && item.day < 0) {
    throw new Error("A seeded plan item still to do can't be due before today");
  }

  return item.day !== undefined && item.day <= weekEnd;
}

function listWrittenItems(scope: LearnerScope, goal: SeedGoal): WrittenItem[] {
  const weekEnd = getWeekEnd(scope);
  const prefix = `learner:${scope.learner.key}:goal:${goal.key}:item`;

  return goal.plan.items.flatMap((item, source): WrittenItem[] => {
    if (!isOnPlan(item, weekEnd)) {
      return [];
    }

    const day = item.day ?? 0;

    if (!item.chapter || item.lesson) {
      return [{ day, id: planItemId(scope.learner, goal, source), item, lesson: item.lesson }];
    }

    return itemLessonKeys(goal.course, item).map((lesson) => ({
      day,
      id: seedId(`${prefix}:lesson:${lesson}`),
      item,
      lesson,
    }));
  });
}

function writtenContent(scope: LearnerScope, { item, lesson }: WrittenItem) {
  if (!lesson) {
    return {
      chapterId: null,
      lessonId: null,
      titleSnapshot: localizeText(item.title ?? item.kind, scope.learner.language),
    };
  }

  const found = scope.lookup.lesson(lesson);
  return { chapterId: found.chapterId, lessonId: found.id, titleSnapshot: found.title };
}

type PlacedRow = { facts: { firstLessonKey: string } | null; stageId: number | null };

function isCloser({ kind }: { kind: PlanItemKind }): boolean {
  return kind === "boss" || kind === "checkpoint";
}

/**
 * A fight the persona already won, or a call it held, keeps the lessons it was about, a stage for
 * each chapter's. Core cuts the rest of the path.
 */
function placeClosers(
  rows: readonly { chapterId: string | null; kind: PlanItemKind; lessonId: string | null }[],
): PlacedRow[] {
  const lastCloser = rows.findLastIndex((row) => isCloser(row));
  const stage = { chapterId: "", firstLessonKey: "", id: 0 };

  return rows.map(({ chapterId, kind, lessonId }, index) => {
    if (index > lastCloser) {
      return { facts: null, stageId: null };
    }

    if (isCloser({ kind })) {
      stage.chapterId = "";
      return { facts: { firstLessonKey: stage.firstLessonKey }, stageId: stage.id };
    }

    if (chapterId !== stage.chapterId) {
      stage.chapterId = chapterId ?? "";
      stage.firstLessonKey = `lesson:${lessonId}`;
      stage.id += 1;
    }

    return { facts: null, stageId: stage.id };
  });
}

/** Every run plans the rest again, so the items it doesn't write go. */
async function writePlanItems(
  scope: LearnerScope,
  { goal, planId }: { goal: SeedGoal; planId: string },
): Promise<WrittenItem[]> {
  const { db } = scope;
  const written = listWrittenItems(scope, goal);
  const ids = written.map((entry) => entry.id);

  await db.delete(tables.planItems).where(matching.planItems({ id: { notIn: [...ids] }, planId }));

  await db
    .update(tables.planItems)
    .set({ position: sql`${tables.planItems.position} + ${POSITION_OFFSET}` })
    .where(eq(tables.planItems.planId, planId));

  const rows = written.map((entry) => ({
    ...writtenContent(scope, entry),
    kind: entry.lesson ? ("lesson" as const) : entry.item.kind,
  }));

  const placed = placeClosers(rows);

  await Promise.all(
    written.map((entry, position) => {
      const { day, id, item } = entry;
      const isDone = item.status === "done" || item.status === "testedOut";

      const data = {
        ...foundRow(rows[position]),
        ...foundRow(placed[position]),
        completedAt: isDone ? daysFrom(scope.now, day) : null,
        lessons: null,
        planId,
        position,
        skillId: null,
        stage: null,
        status: item.status,
      };

      return db
        .insert(tables.planItems)
        .values({ id, ...data })
        .onConflictDoUpdate({ set: data, target: tables.planItems.id })
        .returning()
        .then(foundRow);
    }),
  );

  return written;
}

async function writePlanChanges(
  scope: LearnerScope,
  { goal, planId, written }: { goal: SeedGoal; planId: string; written: readonly WrittenItem[] },
) {
  const testedOut = written
    .filter((entry) => entry.item.status === "testedOut")
    .map((entry) => entry.id);

  const changes = (goal.plan.changes ?? []).map((change, index) => ({
    change,
    id: seedId(`learner:${scope.learner.key}:goal:${goal.key}:change:${index}`),
  }));

  // The persona's plan is the seed's: changes the app made to it since the last run go with it,
  // or Learn keeps announcing them.
  await scope.db
    .delete(tables.planChanges)
    .where(matching.planChanges({ id: { notIn: changes.map((entry) => entry.id) }, planId }));

  await Promise.all(
    changes.map(({ change, id }) => {
      const { language } = scope.learner;
      const payload = localizeObject(change.payload, language);

      const data = {
        createdAt: daysFrom(scope.now, change.day),
        kind: change.kind,
        payload: change.kind === "testedOut" ? { ...payload, planItemIds: testedOut } : payload,
        planId,
        reason: localizeText(change.reason, language),
        status: change.status ?? "applied",
        ...SEED_PROVENANCE,
      };

      return scope.db
        .insert(tables.planChanges)
        .values({ id, ...data })
        .onConflictDoUpdate({ set: data, target: tables.planChanges.id });
    }),
  );
}

export async function writeGoal(scope: LearnerScope, goal: SeedGoal): Promise<string> {
  const { learner, lookup, now, db, userId } = scope;
  const goalId = learnerGoalId(learner, goal);
  const planId = seedId(`learner:${learner.key}:goal:${goal.key}:plan`);

  const title = localizeText(goal.title, learner.language);
  const wordsLanguage = learner.wordsLanguage ?? learner.language;

  const goalData = {
    createdAt: daysFrom(now, goal.createdDay),
    details: localizeObject(goal.details, wordsLanguage),
    displayName: title,
    examBlueprintId: goal.exam ? libraryIds.blueprint(goal.exam, learner.language) : null,
    kind: goal.kind,
    language: learner.language,
    planRevealedAt: daysFrom(now, goal.createdDay),
    primaryCourseId: lookup.courseId,
    prompt: localizeText(goal.prompt, wordsLanguage),
    status: goal.status ?? "active",
    targetDate: goal.kind === "exam" ? (goal.targetDate ?? null) : null,
    targetLanguage: goal.course.targetLanguage ?? null,
    timezone: learner.timeZone,
    title,
    userId,
  };

  const planData = {
    goalId,
    graph: buildPlanGraph(scope, goal),
    settings: {
      examChoices: (goal.plan.examChoices ?? []).map((choice) => ({
        group: choice.group.in(learner.language),
        subjects: choice.subjects.map((subject) => subject.in(learner.language)),
      })),
      focusAreas: (goal.plan.focusAreas ?? []).map((area) => localizeText(area, learner.language)),
    },
    ...SEED_PROVENANCE,
    generatedAt: daysFrom(now, goal.createdDay),
  };

  await db
    .insert(tables.goals)
    .values({ id: goalId, ...goalData, subjectIsDiscipline: false })
    .onConflictDoUpdate({
      set: goalData,
      setWhere: eq(tables.goals.userId, userId),
      target: tables.goals.id,
    });

  await db
    .insert(tables.plans)
    .values({ id: planId, ...planData })
    .onConflictDoUpdate({ set: planData, target: tables.plans.id });

  const written = await writePlanItems(scope, { goal, planId });
  await writePlanChanges(scope, { goal, planId, written });

  return goalId;
}
