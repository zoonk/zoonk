import "server-only";
import { type Goal, type Plan, type PlanItem, type TransactionClient, db } from "@zoonk/db";
import { loadConfirmedSkills } from "../../learner/_utils/load-skill-claims";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import { loadCourseStartFacts } from "../../plans/_utils/course-starts";
import { loadPlanScope } from "../../plans/_utils/plan-scope";
import { getWorkProgress, isWorkFinished } from "../../plans/_utils/work-progress";
import { LEARN_KINDS, isStandIn } from "../../plans/path/plan-item-rules";
import { readStageIds } from "../../plans/path/saved-stage-ids";
import { listPlayedLessons } from "../../playing/_utils/list-played-lessons";
import {
  type CertifiableItem,
  type CertificateUnit,
  listCertificateUnits,
} from "./certificate-units";
import { loadSkillCourseLevels } from "./skill-course-levels";

export type UnitGoal = Pick<
  Goal,
  | "examBlueprintId"
  | "id"
  | "kind"
  | "language"
  | "primaryCourseId"
  | "targetDate"
  | "timezone"
  | "userId"
>;

export const UNIT_PLAN_SELECT = {
  columns: { createdAt: true, graph: true, inputsKey: true, lastStage: true, settings: true },
  with: {
    items: {
      columns: {
        chapterId: true,
        completedAt: true,
        facts: true,
        id: true,
        kind: true,
        lessonId: true,
        lessons: true,
        minutes: true,
        skillId: true,
        stage: true,
        stageId: true,
        status: true,
      },
      orderBy: { position: "asc" },
    },
  },
} as const;

type UnitPlanRow = Pick<Plan, keyof typeof UNIT_PLAN_SELECT.columns> & {
  items: Pick<PlanItem, keyof typeof UNIT_PLAN_SELECT.with.items.columns>[];
};

export type UnitPlan = Pick<Plan, "createdAt" | "graph" | "settings"> & {
  items: readonly Omit<UnitPlanRow["items"][number], "stage">[];
};

/** A plan selected with `UNIT_PLAN_SELECT`, its lessons in the stages they're in. */
export function toUnitPlan<Row extends UnitPlanRow>(plan: Row) {
  return { ...plan, items: readStageIds(plan) };
}

/** A level counts only the chapters this learner can see, so another learner's private chapter in a shared level never blocks it. */
async function loadPrimaryCourse(client: TransactionClient, goal: UnitGoal) {
  if (!goal.primaryCourseId) {
    return null;
  }

  const course = await client.query.courses.findFirst({
    columns: { audience: true, format: true, title: true, visibility: true },
    where: { id: goal.primaryCourseId },
    with: {
      courseChapters: {
        columns: { chapterId: true, createdAt: true, level: true },
        where: { chapter: libraryRowsVisibleTo(goal.userId) },
      },
    },
  });

  return course ?? null;
}

type UnitCourse = NonNullable<Awaited<ReturnType<typeof loadPrimaryCourse>>>;

async function loadHomeChapters(client: TransactionClient, plan: UnitPlan) {
  const lessonIds = plan.items.flatMap((item) =>
    LEARN_KINDS.has(item.kind) && !item.chapterId && item.lessonId ? item.lessonId : [],
  );

  if (lessonIds.length === 0) {
    return new Map<string, string | null>();
  }

  const lessons = await client.query.lessons.findMany({
    columns: { homeChapterId: true, id: true },
    where: { id: { in: [...lessonIds] } },
  });

  return new Map(lessons.map((lesson) => [lesson.id, lesson.homeChapterId]));
}

/**
 * Of the chapters a level of the plan had when it began and the plan holds no item in, the ones
 * whose lessons teach only skills the plan's finished lessons taught. Not the plan's graph: an area
 * the learner skipped leaves its skills there. A chapter without lessons yet teaches nothing the
 * plan could miss.
 */
async function findChaptersTaughtInPlan(
  client: TransactionClient,
  {
    course,
    goal,
    items,
    plan,
  }: UnitInput & { course: UnitCourse | null; items: readonly CertifiableItem[] },
): Promise<Set<string>> {
  const held = new Set(items.flatMap((item) => item.chapterId ?? []));
  const levels = new Set(items.flatMap((item) => item.level ?? []));

  const missing =
    course?.courseChapters.flatMap((entry) =>
      held.has(entry.chapterId) || !levels.has(entry.level) || entry.createdAt > plan.createdAt
        ? []
        : entry.chapterId,
    ) ?? [];

  if (missing.length === 0) {
    return new Set();
  }

  const visible = libraryRowsVisibleTo(goal.userId);
  const skills = { columns: { skillId: true }, where: { skill: visible } } as const;

  const finished = items.filter(
    (item) => LEARN_KINDS.has(item.kind) && isWorkFinished(item.status),
  );

  const [chapters, finishedSkills] = await Promise.all([
    client.query.chapters.findMany({
      columns: { id: true },
      where: { id: { in: [...missing] } },
      with: {
        lessons: {
          columns: {},
          where: { lesson: { ...visible, setAsideAt: { isNull: true } } },
          with: { lesson: { columns: {}, with: { skills } } },
        },
      },
    }),
    client.query.lessonSkills.findMany({
      columns: { skillId: true },
      where: { lessonId: { in: finished.flatMap((item) => item.lessonId ?? []) } },
    }),
  ]);

  const taught = new Set([
    ...finishedSkills.map((row) => row.skillId),
    ...finished.flatMap((item) => (isStandIn(item) && item.skillId ? item.skillId : [])),
  ]);

  return new Set(
    chapters.flatMap((chapter) =>
      chapter.lessons.every(({ lesson }) =>
        lesson.skills.every((skill) => taught.has(skill.skillId)),
      )
        ? chapter.id
        : [],
    ),
  );
}

export function loadHeldCertificates(client: TransactionClient, goal: UnitGoal) {
  return client.query.certificates.findMany({
    columns: { code: true, issuedAt: true, key: true },
    where: {
      OR: [
        { key: goal.id },
        ...(goal.primaryCourseId ? [{ key: { like: `${goal.primaryCourseId}:%` } }] : []),
      ],
      completedOn: { isNotNull: true },
      kind: "course",
      userId: goal.userId,
    },
  });
}

type UnitInput = { goal: UnitGoal; plan: UnitPlan };

function isFinishedLesson({ kind, status }: UnitPlan["items"][number]): boolean {
  return kind === "lesson" && getWorkProgress(status) === "studied";
}

/** A lesson finished with nothing played taught nothing, so an instrument's certificate leaves it out. */
async function leaveOutUnplayed(client: TransactionClient, { goal, plan }: UnitInput) {
  const played = await listPlayedLessons(client, {
    lessonIds: plan.items.flatMap((item) => (isFinishedLesson(item) && item.lessonId) || []),
    userId: goal.userId,
  });

  return plan.items.filter((item) => !isFinishedLesson(item) || played.has(item.lessonId ?? ""));
}

/**
 * Named by a course, never by the goal's title, which the learner can rename: the primary course,
 * or for a plan without one, the course its first chapter was written for. A unit nothing names
 * earns no certificate.
 */
async function nameUnits(
  client: TransactionClient,
  { course, units }: { course: UnitCourse | null; units: readonly CertificateUnit[] },
) {
  if (course) {
    return units.map((unit) => ({ ...unit, audience: course.audience, title: course.title }));
  }

  const chapterIds = [...new Set(units.flatMap((unit) => unit.chapterIds))];

  const chapters =
    chapterIds.length > 0
      ? await client.query.chapters.findMany({
          columns: { id: true },
          where: { homeCourseId: { isNotNull: true }, id: { in: [...chapterIds] } },
          with: { homeCourse: { columns: { audience: true, title: true } } },
        })
      : [];

  const courses = new Map(chapters.map((chapter) => [chapter.id, chapter.homeCourse]));

  return units.flatMap((unit) => {
    const home = unit.chapterIds.map((id) => courses.get(id)).find((entry) => entry?.title);
    return home ? { ...unit, audience: home.audience, title: home.title } : [];
  });
}

/**
 * The plan's level and plan certificates, finished or not, with the ones the learner holds and the
 * finished ones they're owed.
 */
export async function loadCertificateUnits(
  { goal, plan }: UnitInput,
  client: TransactionClient = db,
) {
  const [course, homeChapters, held, scope, startFacts] = await Promise.all([
    loadPrimaryCourse(client, goal),
    loadHomeChapters(client, plan),
    loadHeldCertificates(client, goal),
    loadPlanScope(client, { goal, plan }),
    plan.items.some((item) => item.status === "testedOut")
      ? loadCourseStartFacts(goal.id, client)
      : null,
  ]);

  const levels = new Map(course?.courseChapters.map((entry) => [entry.chapterId, entry.level]));

  const chapterOf = (item: UnitPlan["items"][number]) =>
    item.chapterId ?? (item.lessonId ? homeChapters.get(item.lessonId) : null) ?? null;

  const skillLevels = await loadSkillCourseLevels(client, {
    chapterLevels: levels,
    goal,
    heldChapters: new Map(
      plan.items.flatMap((item) =>
        LEARN_KINDS.has(item.kind) && item.lessonId
          ? [[item.lessonId, chapterOf(item)] as const]
          : [],
      ),
    ),
    plan,
    scope,
  });

  const unproven = new Set(startFacts?.starts.keys());

  if (unproven.size > 0) {
    const confirmed = await loadConfirmedSkills({
      goalId: goal.id,
      skillIds: [...unproven],
      timeZone: goal.timezone ?? "UTC",
      tx: client,
      userId: goal.userId,
    });

    for (const skillId of confirmed) {
      unproven.delete(skillId);
    }
  }

  const pendingLessons =
    unproven.size > 0
      ? await client.query.lessonSkills.findMany({
          columns: { lessonId: true, skillId: true },
          where: {
            lessonId: {
              in: plan.items.flatMap((item) =>
                item.status === "testedOut" && item.lessonId ? [item.lessonId] : [],
              ),
            },
            skillId: { in: [...unproven] },
          },
        })
      : [];

  const pendingByLesson = Map.groupBy(pendingLessons, (row) => row.lessonId);

  const isInstrument = course?.format === "instrument";
  const counted = isInstrument ? await leaveOutUnplayed(client, { goal, plan }) : plan.items;

  const items = counted.map((item): CertifiableItem => {
    if (!LEARN_KINDS.has(item.kind)) {
      return { ...item, chapterId: null, level: null };
    }

    const chapterId = chapterOf(item);
    const standInLevel = isStandIn(item) ? skillLevels.get(item.skillId ?? "")?.at(0) : null;
    const level = chapterId ? (levels.get(chapterId) ?? null) : (standInLevel ?? null);

    const line = startFacts?.itemLines.get(item.id);

    const pending =
      line &&
      item.status === "testedOut" &&
      ((item.skillId && unproven.has(item.skillId)) ||
        (item.lessonId &&
          pendingByLesson.get(item.lessonId)?.some((row) => line.has(row.skillId))));

    return { ...item, chapterId, level, status: pending ? "todo" : item.status };
  });

  const taught = await findChaptersTaughtInPlan(client, { course, goal, items, plan });
  const heldKeys = new Set(held.map((row) => row.key));

  const units = listCertificateUnits({
    goal,
    hasFights: !isInstrument,
    heldKeys,
    items,
    levelChapters:
      course?.courseChapters.map((entry) => ({
        ...entry,
        taughtInPlan: taught.has(entry.chapterId),
      })) ?? [],
    levelCourseId:
      course?.visibility === "public" && course.format === "core" ? goal.primaryCourseId : null,
    planCreatedAt: plan.createdAt,
    scope,
    skillLevels: new Map(
      [...skillLevels].filter(([skillId]) =>
        scope.keptSkills.some((skill) => skill.skillId === skillId),
      ),
    ),
  });

  const unitKeys = new Set(units.map((unit) => unit.key));

  const due = await nameUnits(client, {
    course,
    units: units.filter((unit) => unit.finished && !heldKeys.has(unit.key)),
  });

  return { due, held: held.filter((row) => unitKeys.has(row.key)), units };
}
