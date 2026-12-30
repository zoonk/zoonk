import {
  type Goal,
  type GoalKind,
  type Plan,
  type PlanItem,
  db,
  eq,
  foundRow,
  max,
  sql,
  tables,
} from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { isJsonObject } from "@zoonk/utils/json";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { type FixtureAttrs } from "./_utils/fixture-attrs";
import { lessonSkillFixture, libraryLessonsFixture } from "./library-lessons";
import { skillFixture } from "./skills";

const SETUP_ANSWERED = [
  "purpose",
  "role",
  "reason",
  "target",
  "targetDate",
  "followUps",
  "examChoice",
  "level",
  "placement",
  "schedule",
];

/** A goal past its setup with its plan seen, as every goal on Learn and All stages is; pass `answered` in `details` for one mid-setup and `planRevealedAt: null` for one whose reveal is ahead. */
export async function goalFixture({
  details,
  title = "Learn test subjects",
  ...attrs
}: FixtureAttrs<Goal, "details" | "livingPlanWindow" | "openingSkill" | "requestedMock"> &
  Pick<Goal, "userId">) {
  return db
    .insert(tables.goals)
    .values({
      details: { answered: SETUP_ANSWERED, ...details },
      displayName: title,
      kind: "learn",
      language: "en",
      planRevealedAt: new Date(),
      prompt: "I want to learn test subjects",
      subjectIsDiscipline: false,
      title,
      ...attrs,
    })
    .returning()
    .then(foundRow);
}

/**
 * A date column keeps an instant's UTC date, so `Date.now() + days` is a day off whenever the
 * learner's date and UTC's differ.
 */
export function daysAfterLearnerToday({ days, timeZone }: { days: number; timeZone: string }) {
  return new Date(getDateInTimeZone({ date: new Date(), timeZone }).getTime() + days * MS_PER_DAY);
}

type PlanAttrs = FixtureAttrs<Plan, "graph" | "settings"> & Pick<Plan, "goalId">;

type PlanItemAttrs = Omit<Parameters<typeof planItemFixture>[0], "planId">;

async function withLessonSkill(item: PlanItemAttrs): Promise<PlanItemAttrs> {
  if (item.skillId || !item.lessonId) {
    return item;
  }

  const linked = await db.query.lessonSkills.findFirst({ where: { lessonId: item.lessonId } });

  if (linked) {
    return { ...item, skillId: linked.skillId };
  }

  const skill = await skillFixture();
  await lessonSkillFixture({ lessonId: item.lessonId, skillId: skill.id });
  return { ...item, skillId: skill.id };
}

export async function planFixture(
  attrs: PlanAttrs & { items: PlanItemAttrs[] },
): Promise<Plan & { items: PlanItem[] }>;
export async function planFixture(attrs: PlanAttrs): Promise<Plan>;
export async function planFixture({ items, ...attrs }: PlanAttrs & { items?: PlanItemAttrs[] }) {
  const plan = foundRow(
    await db
      .insert(tables.plans)
      .values({ inputsKey: "stages:2:fixture", ...attrs })
      .returning(),
  );

  if (!items) {
    return plan;
  }

  const created = await Promise.all(
    items.map(async (item, position) =>
      planItemFixture({ position, ...(await withLessonSkill(item)), planId: plan.id }),
    ),
  );

  const laidOut = await layOutPlanFixture(plan.id);
  return { ...laidOut.plan, items: created };
}

/** Tests that add several items in parallel should pass positions. */
export async function planItemFixture({
  stage = 1,
  ...attrs
}: FixtureAttrs<PlanItem, "facts"> & Pick<PlanItem, "planId">) {
  const position =
    attrs.position ??
    (await db.$count(tables.planItems, eq(tables.planItems.planId, attrs.planId)));

  return db
    .insert(tables.planItems)
    .values({
      kind: "lesson",
      stage,
      stageId: stage,
      titleSnapshot: "Test plan item",
      ...attrs,
      position,
    })
    .returning()
    .then(foundRow);
}

/** Lessons the learner studied before the plan's own, as the path's first items. */
export async function studiedLessonsFixture({
  completedAt = new Date(),
  count,
  goalId,
}: {
  completedAt?: Date;
  count: number;
  goalId: string;
}) {
  const [plan, lessons] = await Promise.all([
    db.query.plans.findFirst({ where: { goalId } }).then(foundRow),
    libraryLessonsFixture(count),
  ]);

  // Positions are unique in a plan and start at 0, so the plan's items step aside, then move past
  // the studied lessons.
  await db.transaction(async (tx) => {
    const [last] = await tx
      .select({ position: max(tables.planItems.position) })
      .from(tables.planItems)
      .where(eq(tables.planItems.planId, plan.id));

    const aside = (last?.position ?? 0) + 1;

    await tx
      .update(tables.planItems)
      .set({ position: sql`${tables.planItems.position} - ${aside}` })
      .where(eq(tables.planItems.planId, plan.id));

    await tx
      .update(tables.planItems)
      .set({ position: sql`${tables.planItems.position} + ${aside + count}` })
      .where(eq(tables.planItems.planId, plan.id));

    if (lessons.length > 0) {
      await tx
        .insert(tables.planItems)
        .values(
          lessons.map((lesson, position) => ({
            completedAt,
            kind: "lesson" as const,
            lessonId: lesson.id,
            planId: plan.id,
            position,
            stage: 0,
            stageId: 0,
            status: "done" as const,
            titleSnapshot: lesson.title,
          })),
        );
    }
  });
}

const LEARN_KINDS = new Set<string>(["chapter", "lesson"]);

type PlannedSkill = {
  area?: string | null;
  courseIds?: string[];
  id: string;
  lessons?: number;
  name: string;
  round?: number;
  weight?: number | null;
};

/** The skills of a plan's graph, from the skills' own rows and what the plan says of each. */
export function plannedSkills(skills: readonly PlannedSkill[]) {
  return skills.map(
    ({ area = null, courseIds, id, lessons = 1, name, round = 0, weight = null }) => ({
      area,
      ...(courseIds && { courseIds }),
      lessons,
      name,
      round,
      skillId: id,
      weight,
    }),
  );
}

function graphFromItems({
  graph,
  items,
}: {
  graph: Record<string, unknown>;
  items: { skill: { id: string; name: string } | null; stage: number | null }[];
}) {
  const taught = Map.groupBy(
    items.flatMap((item) => (item.skill ? [{ ...item.skill, round: (item.stage ?? 1) - 1 }] : [])),
    (skill) => skill.id,
  );

  const stored = (Array.isArray(graph.skills) ? graph.skills : []).filter((skill) =>
    isJsonObject(skill),
  );

  const storedIds = new Set(stored.map((skill) => skill.skillId));

  const added = [...taught.values()].flatMap(([skill, ...rest]) =>
    skill && !storedIds.has(skill.id) ? [{ ...skill, lessons: rest.length + 1 }] : [],
  );

  const skills = stored.map((skill) => {
    const [item] = typeof skill.skillId === "string" ? (taught.get(skill.skillId) ?? []) : [];
    return item ? { ...skill, round: item.round } : skill;
  });

  return { ...graph, skills: [...skills, ...plannedSkills(added)] };
}

type LaidOutItem = Pick<
  PlanItem,
  "chapterId" | "facts" | "id" | "kind" | "lessonId" | "position" | "skillId" | "stage"
>;

const UNIT_CALL_MINUTES = 3;

function toCloser({ goalKind, lessons }: { goalKind: GoalKind; lessons: readonly LaidOutItem[] }) {
  const [first] = lessons;
  const firstLessonKey = first?.lessonId ? `lesson:${first.lessonId}` : `skill:${first?.skillId}#0`;

  return goalKind === "language"
    ? {
        chapterId: first?.chapterId ?? null,
        facts: { firstLessonKey, unitCall: { minutes: UNIT_CALL_MINUTES } },
        kind: "checkpoint" as const,
        titleSnapshot: "",
      }
    : { facts: { firstLessonKey }, kind: "boss" as const, titleSnapshot: "" };
}

function placeClosers({ goalKind, items }: { goalKind: GoalKind; items: readonly LaidOutItem[] }) {
  const stages = Map.groupBy(
    items.filter((item) => item.stage !== null),
    (item) => item.stage,
  );

  const closing = new Map(
    [...stages].flatMap(([stage, rows]) => {
      const last = rows.at(-1);
      const open = goalKind !== "explain" && rows.every((item) => LEARN_KINDS.has(item.kind));
      return open && last ? [[last.id, { ...toCloser({ goalKind, lessons: rows }), stage }]] : [];
    }),
  );

  const placed = items.map((item, index) => ({
    ...item,
    position:
      item.position + items.slice(0, index).filter((earlier) => closing.has(earlier.id)).length,
  }));

  return {
    closers: placed.flatMap((item) => {
      const closer = closing.get(item.id);
      return closer ? [{ ...closer, position: item.position + 1 }] : [];
    }),
    moved: placed.filter((item, index) => item.position !== items[index]?.position),
  };
}

/** Closes each stage that has nothing at its end, once the test's items are final. */
export async function layOutPlanFixture(planId: string) {
  const plan = foundRow(
    await db.query.plans.findFirst({
      where: { id: planId },
      with: {
        goal: { columns: { kind: true } },
        items: { orderBy: { position: "asc" }, with: { skill: true } },
      },
    }),
  );

  const lessons = plan.items.filter(
    (item) => LEARN_KINDS.has(item.kind) && item.status !== "skipped",
  );

  const { closers, moved } = placeClosers({ goalKind: plan.goal.kind, items: plan.items });
  const graph = isJsonObject(plan.graph) ? plan.graph : {};

  // Positions are unique in a plan, so moved items step aside before taking their new place.
  const laidOut = await db.transaction(async (tx) => {
    await Promise.all(
      moved.map((item) =>
        tx
          .update(tables.planItems)
          .set({ position: -1 - item.position })
          .where(eq(tables.planItems.id, item.id))
          .returning()
          .then(foundRow),
      ),
    );

    await Promise.all(
      moved.map((item) =>
        tx
          .update(tables.planItems)
          .set({ position: item.position })
          .where(eq(tables.planItems.id, item.id))
          .returning()
          .then(foundRow),
      ),
    );

    return tx
      .update(tables.plans)
      .set({
        graph: graphFromItems({ graph, items: lessons }),
        lastStage: Math.max(0, ...plan.items.map((item) => item.stage ?? 0)),
      })
      .where(eq(tables.plans.id, planId))
      .returning()
      .then(foundRow);
  });

  const added = await Promise.all(closers.map((closer) => planItemFixture({ ...closer, planId })));

  return { closers: added, plan: laidOut };
}
