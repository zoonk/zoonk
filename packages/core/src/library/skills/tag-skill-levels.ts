import "server-only";
import { type ServiceTier } from "@zoonk/ai/provider-options";
import {
  type SkillLevel,
  type SkillMode,
  classifySkillLevels,
} from "@zoonk/ai/tasks/language/skill-levels";
import { type CourseLevel, prisma, sql } from "@zoonk/db";
import { chunk } from "@zoonk/utils/chunk";
import { BAND_LEVELS } from "../../language/levels/skill-level-rules";

type Analytics = Parameters<typeof classifySkillLevels>[0]["analytics"];

/** Every try claims one, a step's retries included, so two runs' tries end a failure no retry fixes. */
const MAX_TAG_ATTEMPTS = 8;

/** One call places a graph's skills side by side, so it can compare them. */
const SKILLS_PER_CALL = 40;

const OWED_SKILLS_PER_SWEEP = 2000;

/**
 * Only Library skills: a private skill comes from a learner's own material. One call tags a skill's
 * level and mode, so a skill owes it while either is empty.
 */
const owesTag = sql`
  (cefr_level IS NULL OR main_mode IS NULL)
  AND level IS NOT NULL
  AND target_language IS NOT NULL
  AND visibility = 'public'
  AND merged_into_id IS NULL
  AND cefr_attempts < ${MAX_TAG_ATTEMPTS}
`;

export type SkillLevelBatch = { skillIds: string[]; targetLanguage: string };

type ClaimedSkill = { description: string; id: string; level: CourseLevel; name: string };

/**
 * Internal workflow bridge: the skills among `skillIds` still owing a level or a mode, one call's
 * worth each.
 * Two graph keys can resolve to one skill, and one run's claims admit it in every batch it's in.
 */
export async function findSkillLevelBatches(
  skillIds: readonly string[],
): Promise<SkillLevelBatch[]> {
  const owed = await prisma.$queryRaw<{ id: string; targetLanguage: string }[]>`
    SELECT id, target_language AS "targetLanguage"
    FROM skills
    WHERE id = ANY(${[...skillIds]}::uuid[]) AND ${owesTag}
  `;

  const languageOf = new Map(owed.map((skill) => [skill.id, skill.targetLanguage]));
  const inOrder = [...new Set(skillIds)].filter((id) => languageOf.has(id));

  return [...Map.groupBy(inOrder, (id) => languageOf.get(id) ?? "")].flatMap(
    ([targetLanguage, ids]) =>
      chunk(ids, SKILLS_PER_CALL).map((batch) => ({ skillIds: batch, targetLanguage })),
  );
}

/**
 * Skips skills another run is tagging; the run holding one claims it again on a retry, and a claim
 * older than any call belongs to a run that stopped. Raw, so a try leaves `updatedAt` alone until a
 * level is written. Keeps the batch's order.
 */
async function claimAttempt({
  batch: { skillIds, targetLanguage },
  workflowRunId,
}: {
  batch: SkillLevelBatch;
  workflowRunId: string;
}): Promise<ClaimedSkill[]> {
  const now = new Date();

  const claimed = await prisma.$queryRaw<ClaimedSkill[]>`
    UPDATE skills
    SET
      cefr_attempts = cefr_attempts + 1,
      cefr_run_id = ${workflowRunId},
      cefr_claimed_at = ${now}::timestamp
    WHERE id = ANY(${skillIds}::uuid[])
      AND target_language = ${targetLanguage}
      AND ${owesTag}
      AND (
        cefr_claimed_at IS NULL
        OR cefr_run_id = ${workflowRunId}
        OR cefr_claimed_at < ${now}::timestamp - INTERVAL '10 minutes'
      )
    RETURNING id, name, description, level::text AS level
  `;

  return skillIds.flatMap((id) => claimed.find((skill) => skill.id === id) ?? []);
}

function writeEmptyLevels(levels: readonly SkillLevel[]) {
  return [...Map.groupBy(levels, (skill) => skill.level)].map(([cefrLevel, skills]) =>
    prisma.skill.updateMany({
      data: { cefrLevel },
      where: { cefrLevel: null, id: { in: skills.map((skill) => skill.id) } },
    }),
  );
}

function writeEmptyModes(modes: readonly SkillMode[]) {
  return [...Map.groupBy(modes, (skill) => skill.mode)].map(([mainMode, skills]) =>
    prisma.skill.updateMany({
      data: { mainMode },
      where: { id: { in: skills.map((skill) => skill.id) }, mainMode: null },
    }),
  );
}

/**
 * Internal workflow bridge for one step: places a batch's skills in their bands, names each one's
 * main mode, and writes only the fields still empty, so a retry or another run never changes one.
 * Returns how many fields it wrote.
 */
export async function tagSkillLevels({
  analytics,
  batch,
  serviceTier,
  workflowRunId,
}: {
  analytics?: Analytics;
  batch: SkillLevelBatch;
  serviceTier?: ServiceTier;
  workflowRunId: string;
}): Promise<number> {
  const claimed = await claimAttempt({ batch, workflowRunId });

  if (claimed.length === 0) {
    return 0;
  }

  const { data } = await classifySkillLevels({
    analytics: { contentScope: "shared", ...analytics },
    serviceTier,
    skills: claimed.map((skill) => ({
      band: BAND_LEVELS[skill.level],
      description: skill.description,
      id: skill.id,
      name: skill.name,
    })),
    targetLanguage: batch.targetLanguage,
  });

  const written = await Promise.all([
    ...writeEmptyLevels(data.levels),
    ...writeEmptyModes(data.modes),
  ]);

  return written.reduce((sum, { count }) => sum + count, 0);
}

/**
 * Skills still owing a level or a mode that a language plan's items or saved graph use, through the
 * skill a merged one became; with `sharedGraphs`, also those in the graphs shared language goals
 * plan from, whether or not a plan uses them yet.
 */
async function listOwedSkills({
  limit,
  sharedGraphs,
}: {
  limit: number | null;
  sharedGraphs: boolean;
}): Promise<string[]> {
  const skills = await prisma.$queryRaw<{ id: string }[]>`
    WITH language_plans AS (
      SELECT plan.id, plan.graph
      FROM plans plan
      JOIN goals goal ON goal.id = plan.goal_id
      WHERE goal.kind = 'language'
    ),
    graphs AS (
      SELECT graph FROM language_plans
      UNION ALL
      SELECT graph FROM language_skill_graphs WHERE ${sharedGraphs}
    ),
    listed AS (
      SELECT item.skill_id AS id
      FROM plan_items item
      JOIN language_plans plan ON plan.id = item.plan_id
      UNION
      SELECT skill.id
      FROM graphs
      CROSS JOIN LATERAL jsonb_path_query(graphs.graph, '$.skills[*].skillId') AS graph_skill (id)
      JOIN skills skill ON skill.id::text = graph_skill.id #>> '{}'
    )
    SELECT id
    FROM skills
    WHERE id IN (
        SELECT COALESCE(skill.merged_into_id, skill.id)
        FROM listed
        JOIN skills skill ON skill.id = listed.id
      )
      AND ${owesTag}
    ORDER BY id DESC
    LIMIT ${limit}
  `;

  return skills.map((skill) => skill.id);
}

/** Internal bridge for the daily sweep: up to a day's worth of the skills language plans use. */
export function listOwedSkillLevels(): Promise<string[]> {
  return listOwedSkills({ limit: OWED_SKILLS_PER_SWEEP, sharedGraphs: false });
}

/**
 * Internal bridge for a staff pass: every skill still owing a tag that a language plan or a shared
 * language graph uses, so skills tagged before modes existed get theirs without waiting on sweeps.
 */
export function listAllOwedSkillTags(): Promise<string[]> {
  return listOwedSkills({ limit: null, sharedGraphs: true });
}
