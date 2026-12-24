import "server-only";
import { issueEarnedCertificates } from "@zoonk/auth/certificate-issuance";
import { type PlanItem, type TransactionClient, and, listOf, related } from "@zoonk/db";
import { type CefrLevel } from "@zoonk/utils/cefr";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { type PlanLevel, getUnitLevels, listPlanLevels } from "../../language/levels/plan-levels";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { loadPlanScope } from "../../plans/_utils/plan-scope";
import { countLessons } from "../../plans/_utils/stand-in-lessons";
import { type LanguageLevelCertificateDetails } from "../certificate-contract";
import { getLastFinishedAt, sumStudiedMinutes } from "./award-course-certificate";
import { createCertificateCode } from "./certificate-code";

/**
 * Goals built from a learner's own material have a private course and earn no language levels.
 * Each read is its own query, so none overlaps another on the transaction's connection.
 */
async function loadLanguagePlans(tx: TransactionClient, planIds: readonly string[]) {
  const plans = await tx.orm.public.Plan.where((row) =>
    and(
      row.goal.some((entry) =>
        and(
          entry.kind.eq("language"),
          entry.primaryCourse.some((primaryCourse) => primaryCourse.visibility.eq("public")),
        ),
      ),
      row.id.in([...planIds]),
    ),
  )
    .select("graph", "id", "settings")
    .include("goal", (goal) =>
      goal.select(
        "examBlueprintId",
        "id",
        "kind",
        "language",
        "primaryCourseId",
        "targetLanguage",
        "timezone",
        "userId",
      ),
    )
    .all();

  if (plans.length === 0) {
    return [];
  }

  const items = await tx.orm.public.PlanItem.where((row) =>
    and(row.kind.eq("lesson"), row.planId.in(plans.map((plan) => plan.id))),
  )
    .orderBy((row) => row.position.asc())
    .select(
      "chapterId",
      "completedAt",
      "id",
      "kind",
      "lessonId",
      "lessons",
      "minutes",
      "planId",
      "skillId",
      "status",
    )
    .all();

  const byPlan = Map.groupBy(items, (item) => item.planId);

  return plans.map((plan) => ({
    ...plan,
    goal: related(plan.goal),
    items: byPlan.get(plan.id) ?? [],
  }));
}

type LanguagePlan = Awaited<ReturnType<typeof loadLanguagePlans>>[number];

function getLevelKey({ language, level }: { language: string; level: CefrLevel }): string {
  return `${language}:${level}`;
}

async function loadPlanLevels(tx: TransactionClient, plan: LanguagePlan): Promise<PlanLevel[]> {
  const scope = await loadPlanScope(tx, { goal: plan.goal, plan });

  const skillIds = new Set([
    ...scope.graphSkillIds,
    ...plan.items.flatMap((item) => item.skillId ?? []),
  ]);

  const skills = await tx.orm.public.Skill.where((row) => row.id.in([...skillIds]))
    .select("cefrLevel", "id", "level")
    .all();

  return listPlanLevels({
    items: plan.items,
    scope,
    skills: new Map(skills.map((skill) => [skill.id, skill])),
  });
}

async function loadCanDos(
  tx: TransactionClient,
  {
    due,
    levels,
    plan,
  }: { due: readonly PlanLevel[]; levels: readonly PlanLevel[]; plan: LanguagePlan },
): Promise<Map<CefrLevel, string[]>> {
  const unitLevels = getUnitLevels(levels);
  const dueLevels = new Set(due.map((entry) => entry.level));
  const unitIds = [...unitLevels].flatMap(([id, level]) => (dueLevels.has(level) ? id : []));

  const chapters = await tx.orm.public.Chapter.where((row) => row.id.in(unitIds))
    .select("id", "objectives")
    .all();

  const objectives = new Map(chapters.map((chapter) => [chapter.id, listOf(chapter.objectives)]));
  const ordered = [...new Set(plan.items.flatMap((item) => item.chapterId ?? []))];

  return new Map(
    due.map((entry) => [
      entry.level,
      ordered.flatMap((id) =>
        unitLevels.get(id) === entry.level ? (objectives.get(id) ?? []) : [],
      ),
    ]),
  );
}

function buildDetails({
  canDo,
  entry,
}: {
  canDo: string[];
  entry: PlanLevel;
}): LanguageLevelCertificateDetails {
  const studied = entry.items.filter((item) => item.status === "done");
  return { canDo, lessonsStudied: countLessons(studied), minutes: sumStudiedMinutes(studied) };
}

async function awardPlanLevels(
  tx: TransactionClient,
  plan: LanguagePlan,
  attributable: ReadonlySet<string>,
): Promise<string[]> {
  const { goal } = plan;

  if (!goal.targetLanguage) {
    return [];
  }

  const language = goal.targetLanguage;
  const levels = await loadPlanLevels(tx, plan);
  const earned = levels.filter((entry) => entry.earned);

  if (earned.length === 0) {
    return [];
  }

  const held = await tx.orm.public.Certificate.where((row) =>
    and(
      row.key.in(earned.map(({ level }) => getLevelKey({ language, level }))),
      row.kind.eq("languageLevel"),
      row.userId.eq(goal.userId),
    ),
  )
    .select("key")
    .all();

  const heldKeys = new Set(held.map((row) => row.key));
  const due = earned.filter(({ level }) => !heldKeys.has(getLevelKey({ language, level })));

  if (due.length === 0) {
    return [];
  }

  const canDos = await loadCanDos(tx, { due, levels, plan });
  const timeZone = getAnswerTimeZone({ goal });

  const rows = due.map((entry) => ({
    code: createCertificateCode(),
    completedOn: getDateInTimeZone({
      date: getLastFinishedAt(
        levels.slice(0, levels.indexOf(entry) + 1).flatMap((below) => below.items),
      ),
      timeZone,
    }),
    details: buildDetails({ canDo: canDos.get(entry.level) ?? [], entry }),
    goalId: goal.id,
    key: getLevelKey({ language, level: entry.level }),
    kind: "languageLevel" as const,
    language: goal.language,
    level: entry.level,
    targetLanguage: language,
    userId: goal.userId,
  }));

  await tx.orm.public.Certificate.createAndCount(rows);

  await issueEarnedCertificates(tx, { now: new Date(), plus: "check", userId: goal.userId });
  const changed = plan.items.filter(({ id }) => attributable.has(id));

  return rows.flatMap(({ code }, index) =>
    changed.some((item) => due[index]?.items.includes(item)) ? [code] : [],
  );
}

/**
 * Awards each CEFR level a language plan with just-finished lessons has earned, once per language
 * and level, never revoked. It reads the whole plan rather than what just finished, so a level
 * finished before is awarded with the next lesson. Callers hold the learner's lock.
 */
export async function awardLanguageLevelCertificates(
  tx: TransactionClient,
  {
    attributableIds = [],
    finished,
  }: {
    attributableIds?: readonly string[];
    finished: readonly Pick<PlanItem, "kind" | "planId">[];
  },
): Promise<string[]> {
  const planIds = [
    ...new Set(finished.flatMap((item) => (item.kind === "lesson" ? item.planId : []))),
  ];

  if (planIds.length === 0) {
    return [];
  }

  const plans = await loadLanguagePlans(tx, planIds);

  const attributable = new Set(attributableIds);
  const codes: string[] = [];

  for (const plan of plans) {
    // oxlint-disable-next-line no-await-in-loop -- An interactive transaction uses one Postgres connection.
    codes.push(...(await awardPlanLevels(tx, plan, attributable)));
  }

  return codes;
}
