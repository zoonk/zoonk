import {
  type Goal,
  type GoalKind,
  type Plan,
  type PlanChange,
  type PlanItem,
  countRows,
  found,
  prisma,
  related,
} from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { isJsonObject } from "@zoonk/utils/json";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { type FixtureAttrs, jsonAttrs } from "./_utils/fixture-attrs";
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

/** A goal past its setup with its plan seen, as every goal on Today and the Plan is; pass `answered` in `details` for one mid-setup and `planRevealedAt: null` for one whose reveal is ahead. */
export async function goalFixture({
  details,
  title = "Learn test subjects",
  ...attrs
}: FixtureAttrs<Goal, "details" | "livingPlanWindow" | "openingSkill" | "requestedMock"> &
  Pick<Goal, "userId">) {
  return prisma.orm.public.Goal.create({
    details: { answered: SETUP_ANSWERED, ...details },
    displayName: title,
    kind: "learn",
    language: "en",
    planRevealedAt: new Date(),
    prompt: "I want to learn test subjects",
    subjectIsDiscipline: false,
    title,
    ...jsonAttrs(attrs),
  });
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

  const linked = await prisma.orm.public.LessonSkill.where({ lessonId: item.lessonId }).first();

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
  const plan = await prisma.orm.public.Plan.create({
    // A fixture's items are the path as saved; a plan from before paths passes `inputsKey: null`.
    inputsKey: "stages:fixture",
    ...jsonAttrs(attrs),
  });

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
export async function planItemFixture(
  attrs: FixtureAttrs<PlanItem, "facts"> & Pick<PlanItem, "planId">,
) {
  const position =
    attrs.position ?? (await countRows(prisma.orm.public.PlanItem.where({ planId: attrs.planId })));

  return prisma.orm.public.PlanItem.create({
    kind: "lesson",
    stage: 1,
    titleSnapshot: "Test plan item",
    ...jsonAttrs(attrs),
    position,
  });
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
    prisma.orm.public.Plan.where({ goalId }).firstOrThrow(),
    libraryLessonsFixture(count),
  ]);

  // Positions are unique in a plan and start at 0, so the plan's items step aside, then move past
  // the studied lessons.
  await prisma.transaction(async (tx) => {
    const { last } = await tx.orm.public.PlanItem.where({ planId: plan.id }).aggregate((items) => ({
      last: items.max("position"),
    }));

    const aside = (last ?? 0) + 1;

    await tx.orm.public.PlanItem.where({ planId: plan.id }).updateAndCount((current, { fns }) => ({
      position: fns.subtract(current.position, aside),
    }));

    await tx.orm.public.PlanItem.where({ planId: plan.id }).updateAndCount((current, { fns }) => ({
      position: fns.add(current.position, aside + count),
    }));

    await tx.orm.public.PlanItem.createAndCount(
      lessons.map((lesson, position) => ({
        completedAt,
        kind: "lesson" as const,
        lessonId: lesson.id,
        planId: plan.id,
        position,
        stage: 0,
        status: "done" as const,
        titleSnapshot: lesson.title,
      })),
    );
  });
}

const LEARN_KINDS = new Set<string>(["chapter", "lesson"]);

export function plannedSkills(
  skills: readonly { id: string; lessons?: number; name: string; round?: number }[],
) {
  return skills.map((skill) => ({
    area: null,
    lessons: skill.lessons ?? 1,
    name: skill.name,
    round: skill.round ?? 0,
    skillId: skill.id,
    weight: null,
  }));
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
  const plan = await prisma.orm.public.Plan.where({ id: planId })
    .include("goal", (goal) => goal.select("kind"))
    .include("items", (items) => items.orderBy((item) => item.position.asc()).include("skill"))
    .firstOrThrow();

  const lessons = plan.items.filter(
    (item) => LEARN_KINDS.has(item.kind) && item.status !== "skipped",
  );

  const { closers, moved } = placeClosers({ goalKind: related(plan.goal).kind, items: plan.items });
  const graph = isJsonObject(plan.graph) ? plan.graph : {};

  // Positions are unique in a plan, so moved items step aside before taking their new place.
  const laidOut = await prisma.transaction(async (tx) => {
    await Promise.all(
      moved.map((item) =>
        found(
          tx.orm.public.PlanItem.where({ id: item.id }).updateAll({ position: -1 - item.position }),
        ),
      ),
    );

    await Promise.all(
      moved.map((item) =>
        found(tx.orm.public.PlanItem.where({ id: item.id }).updateAll({ position: item.position })),
      ),
    );

    return found(
      tx.orm.public.Plan.where({ id: planId }).updateAll({
        graph: graphFromItems({ graph, items: lessons }),
        lastStage: Math.max(0, ...plan.items.map((item) => item.stage ?? 0)),
      }),
    );
  });

  const added = await Promise.all(closers.map((closer) => planItemFixture({ ...closer, planId })));

  return { closers: added, plan: laidOut };
}

const UNDOABLE_KINDS = new Set(["edited", "testedOut"]);

function toIsoDay(date: Date | null): string | null {
  return date ? date.toISOString().slice(0, 10) : null;
}

async function snapshotPlan(planId: string) {
  const plan = await prisma.orm.public.Plan.where({ id: planId })
    .include("goal")
    .include("items", (items) => items.orderBy((item) => item.position.asc()))
    .firstOrThrow();

  return {
    inputsKey: plan.inputsKey,
    items: plan.items.map((item) => ({
      chapterId: item.chapterId,
      completedAt: item.completedAt?.toISOString() ?? null,
      facts: item.facts,
      id: item.id,
      kind: item.kind,
      lessonId: item.lessonId,
      lessons: item.lessons,
      minutes: item.minutes,
      skillId: item.skillId,
      stage: item.stage,
      status: item.status,
      titleSnapshot: item.titleSnapshot,
    })),
    sourceSkillIds: plan.sourceSkillIds,
    state: {
      goal: { targetDate: toIsoDay(plan.goal.targetDate) },
      graph: plan.graph,
      settings: plan.settings,
    },
    todaySession: null,
  };
}

export async function planChangeFixture(
  attrs: FixtureAttrs<PlanChange, "payload"> & Pick<PlanChange, "planId">,
) {
  const change = await prisma.orm.public.PlanChange.create({
    kind: "addLesson",
    reason: "Test reason for the change",
    ...jsonAttrs(attrs),
  });

  if (UNDOABLE_KINDS.has(change.kind) && change.status === "applied") {
    await prisma.orm.public.PlanChangeSnapshot.create({
      changeId: change.id,
      plan: await snapshotPlan(change.planId),
    });
  }

  return change;
}
