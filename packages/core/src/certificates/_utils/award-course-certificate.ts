import "server-only";
import { issueEarnedCertificates } from "@zoonk/auth/certificate-issuance";
import { type PlanItem, type TransactionClient, sql } from "@zoonk/db";
import { CourseLevel as COURSE_LEVELS } from "@zoonk/db/enums";
import { isValidCategory } from "@zoonk/utils/categories";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { createRandomCode } from "../../_utils/random-code";
import { SAVED_SUBJECTS } from "../../courses/_utils/saved-subjects";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { countLessons } from "../../plans/_utils/stand-in-lessons";
import { getWorkProgress, isWorkFinished } from "../../plans/_utils/work-progress";
import { getAreasOf } from "../../plans/path/graph-areas";
import { LEARN_KINDS } from "../../plans/path/plan-item-rules";
import { parsePlanGraph } from "../../plans/path/plan-state";
import { CERTIFICATE_CODE_LENGTH, type CourseCertificateDetails } from "../certificate-contract";
import { COURSE_GOALS, type CertificateUnit } from "./certificate-units";
import { completeCertificates } from "./complete-certificates";
import {
  UNIT_PLAN_SELECT,
  type UnitGoal,
  type UnitPlan,
  loadCertificateUnits,
  toUnitPlan,
} from "./load-certificate-units";

const GOAL_SELECT = {
  columns: {
    examBlueprintId: true,
    id: true,
    kind: true,
    language: true,
    primaryCourseId: true,
    targetDate: true,
    timezone: true,
    userId: true,
  },
} as const;

/** Unknown when any studied lesson has no estimate (legacy items), rather than undercounted. */
export function sumStudiedMinutes(studied: readonly Pick<PlanItem, "minutes">[]): number | null {
  const minutes = studied.map((item) => item.minutes);

  if (minutes.includes(null)) {
    return null;
  }

  return Math.round(minutes.reduce((sum: number, value) => sum + (value ?? 0), 0));
}

/** The unit's last finished work dates it, so a later claim keeps that day. */
export function getLastFinishedAt(
  items: readonly Pick<PlanItem, "completedAt" | "status">[],
): Date {
  const times = items.flatMap((item) =>
    isWorkFinished(item.status) && item.completedAt ? item.completedAt.getTime() : [],
  );

  return times.length > 0 ? new Date(Math.max(...times)) : new Date();
}

export function completionDate(completedAt: Date, timeZone: string) {
  return { completedAt, completedOn: getDateInTimeZone({ date: completedAt, timeZone }) };
}

async function loadChapters(tx: TransactionClient, units: readonly CertificateUnit[]) {
  const chapters = await tx.query.chapters.findMany({
    columns: { id: true, title: true },
    where: { id: { in: [...new Set(units.flatMap((unit) => unit.chapterIds))] } },
  });

  return new Map(chapters.map((chapter) => [chapter.id, chapter]));
}

type UnitChapters = Awaited<ReturnType<typeof loadChapters>>;

function listTopics({
  chapters,
  plan,
  unit,
}: {
  chapters: UnitChapters;
  plan: UnitPlan;
  unit: CertificateUnit;
}): string[] {
  if (unit.chapterIds.length > 0) {
    return unit.chapterIds.flatMap((id) => chapters.get(id)?.title ?? []);
  }

  const skillIds = new Set(unit.items.flatMap((item) => item.skillId ?? []));
  return [...getAreasOf({ graph: parsePlanGraph(plan.graph), skillIds })].filter(Boolean);
}

function buildDetails({
  audience,
  category,
  topics,
  unit,
}: {
  audience: CourseCertificateDetails["audience"];
  category: string | null;
  topics: string[];
  unit: CertificateUnit;
}): CourseCertificateDetails {
  const lessons = unit.items.filter((item) => item.kind === "lesson");
  const studied = lessons.filter((item) => getWorkProgress(item.status) === "studied");

  return {
    audience,
    category: isValidCategory(category) ? category : null,
    lessonsStudied: countLessons(studied),
    lessonsTestedOut: countLessons(
      lessons.filter((item) => getWorkProgress(item.status) === "testedOut"),
    ),
    minutes: sumStudiedMinutes(studied),
    topics,
  };
}

/**
 * Writes a certificate for each of the plan's finished units the learner doesn't hold yet, and
 * returns every unit with the learner's certificate keys. Callers hold the learner's lock, so two
 * finishes of one unit write it once; the unique key backs that up.
 */
export async function writeFinishedUnits(
  tx: TransactionClient,
  { goal, plan }: { goal: UnitGoal; plan: UnitPlan },
) {
  const loaded = await loadCertificateUnits({ goal, plan }, tx);
  const { due } = loaded;

  if (due.length === 0) {
    return { ...loaded, certificateCodes: [], written: 0 };
  }

  const [chapters, category] = await Promise.all([
    loadChapters(tx, due),
    goal.primaryCourseId
      ? tx.query.courseCategories.findFirst({
          ...SAVED_SUBJECTS,
          where: { courseId: goal.primaryCourseId },
        })
      : null,
  ]);

  const timeZone = getAnswerTimeZone({ goal });

  const rows = due.map((unit) => ({
    code: createRandomCode(CERTIFICATE_CODE_LENGTH),
    ...completionDate(getLastFinishedAt(unit.items), timeZone),
    courseId: goal.primaryCourseId,
    courseLevel: unit.courseLevel,
    details: buildDetails({
      audience: unit.audience,
      category: category?.category ?? null,
      topics: listTopics({ chapters, plan, unit }),
      unit,
    }),
    goalId: goal.id,
    key: unit.key,
    kind: "course" as const,
    language: goal.language,
    title: unit.title,
    userId: goal.userId,
  }));

  if (rows.length > 0) {
    await completeCertificates(tx, rows);
  }

  await issueEarnedCertificates(tx, { now: new Date(), plus: "check", userId: goal.userId });

  return {
    ...loaded,
    certificateCodes: rows.map(({ code }, index) => ({ code, items: due[index]?.items ?? [] })),
    written: rows.length,
  };
}

export function loadCertificatePlan(
  tx: TransactionClient,
  where: { goalId: string } | { id: string },
) {
  return tx.query.plans
    .findFirst({
      columns: { ...UNIT_PLAN_SELECT.columns },
      where,
      with: { ...UNIT_PLAN_SELECT.with, goal: { ...GOAL_SELECT } },
    })
    .then((row) => (row ? toUnitPlan(row) : null));
}

/**
 * Of these plans, the ones a certificate may be due in: every lesson of the plan, or of a course
 * level the learner doesn't hold yet, is studied or known. A tested-out skill without a chapter may
 * count in any level. The units decide whether one is due, so a plan where none can be is skipped
 * before its scope is read.
 */
async function listPlansWithUnitsOver(
  tx: TransactionClient,
  planIds: readonly string[],
): Promise<string[]> {
  const rows = (
    await tx.execute<{ planId: string }>(sql`
    WITH lessons AS (
      SELECT item.plan_id, goal.user_id, course.id AS course_id, at_level.level::text AS level,
        item.status IN ('done', 'tested_out') AS over,
        item.lesson_id IS NULL AND item.chapter_id IS NULL AS stand_in
      FROM plan_items item
      JOIN plans plan ON plan.id = item.plan_id
      JOIN goals goal ON goal.id = plan.goal_id
      LEFT JOIN courses course
        ON course.id = goal.primary_course_id
        AND course.format = 'core' AND course.visibility = 'public'
      LEFT JOIN library_lessons lesson ON lesson.id = item.lesson_id
      LEFT JOIN course_chapters at_level
        ON at_level.course_id = course.id
        AND at_level.chapter_id = COALESCE(item.chapter_id, lesson.home_chapter_id)
      WHERE item.plan_id = ANY(${sql.param([...planIds])}::uuid[])
        AND item.kind::text = ANY(${sql.param([...LEARN_KINDS])}::text[])
        AND goal.kind::text = ANY(${sql.param([...COURSE_GOALS])}::text[])
    )
    SELECT plan_id AS "planId" FROM lessons GROUP BY plan_id HAVING bool_and(over)
    UNION
    SELECT plan_id FROM lessons WHERE level IS NOT NULL
    GROUP BY plan_id, user_id, course_id, level
    HAVING bool_and(over) AND NOT EXISTS (
      SELECT 1 FROM certificates held
      WHERE held.user_id = lessons.user_id AND held.kind = 'course' AND held.completed_on IS NOT NULL
        AND held.key = lessons.course_id::text || ':' || lessons.level
    )
    UNION
    SELECT known.plan_id
    FROM lessons known
    CROSS JOIN unnest(${sql.param(Object.values(COURSE_LEVELS))}::text[]) AS levels(level)
    WHERE known.stand_in AND known.over AND known.course_id IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM lessons left_at
        WHERE left_at.plan_id = known.plan_id AND left_at.level = levels.level AND NOT left_at.over
      )
      AND NOT EXISTS (
        SELECT 1 FROM certificates held
        WHERE held.user_id = known.user_id AND held.kind = 'course' AND held.completed_on IS NOT NULL
          AND held.key = known.course_id::text || ':' || levels.level
      )`)
  ).rows;

  return rows.map((row) => row.planId);
}

export async function awardCourseCertificates(
  tx: TransactionClient,
  {
    attributableIds = [],
    finished,
  }: {
    finished: readonly Pick<PlanItem, "kind" | "planId">[];
    attributableIds?: readonly string[];
  },
): Promise<string[]> {
  const planIds = new Set(
    finished.flatMap((item) =>
      LEARN_KINDS.has(item.kind) || item.kind === "boss" ? [item.planId] : [],
    ),
  );

  if (planIds.size === 0) {
    return [];
  }

  const codes: string[] = [];
  const attributable = new Set(attributableIds);

  for (const planId of await listPlansWithUnitsOver(tx, [...planIds])) {
    // oxlint-disable-next-line no-await-in-loop -- An interactive transaction uses one Postgres connection.
    const plan = await loadCertificatePlan(tx, { id: planId });

    if (plan) {
      // oxlint-disable-next-line no-await-in-loop -- An interactive transaction uses one Postgres connection.
      const { certificateCodes } = await writeFinishedUnits(tx, { goal: plan.goal, plan });

      codes.push(
        ...certificateCodes.flatMap(({ code, items }) =>
          items.some(({ id }) => id !== undefined && attributable.has(id)) ? [code] : [],
        ),
      );
    }
  }

  return codes;
}
