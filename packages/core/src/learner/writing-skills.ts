import {
  type ExamBlueprint,
  type Sql,
  type TransactionClient,
  and,
  executeSql,
  prisma,
  queryRows,
  related,
  sql,
} from "@zoonk/db";
import "server-only";
import { normalizeString } from "@zoonk/utils/string";
import { z } from "zod";
import { type ExamStructure } from "../library/exams/blueprint-contract";
import {
  readLearnerExamStructure,
  toLearnerBlueprint,
  toLearnerExamGoal,
} from "../library/exams/words/learner-exam";
import { getPaperName, getSectionName } from "../library/exams/written-tasks";
import { getSkillArea, getWrittenTestAreas } from "../plans/path/graph-areas";
import { type PlanGraph, parsePlanGraph, parsePlanSettings } from "../plans/path/plan-state";
import { loadSkillSurvivors } from "./_utils/update-learner-skill";

export function getWritingSkillIds({
  graph,
  section,
  structure,
}: {
  graph: PlanGraph;
  section?: string;
  structure: ExamStructure | null;
}): Set<string> {
  if (!structure) {
    return new Set();
  }

  const essayFormats = structure.formats.filter(({ kind }) => kind === "essay");

  const names = new Set([
    ...(structure.mock?.sections ?? [])
      .filter(({ kind }) => kind === "written")
      .flatMap((written) => [written.name, getSectionName(written)])
      .map((name) => normalizeString(name)),
    ...essayFormats.flatMap(({ sections }) =>
      (sections ?? []).map((name) => normalizeString(name)),
    ),
  ]);

  if (names.size === 0 && essayFormats.length === 0) {
    return new Set();
  }

  const writtenSubjects = structure.subjects
    .filter(({ group }) => group && names.has(normalizeString(group)))
    .map(({ name }) => normalizeString(name));

  const writtenAreas = new Set([...names, ...writtenSubjects]);

  const bySection = new Set(
    section
      ? [section, getPaperName({ part: section, structure })].map((name) => normalizeString(name))
      : [],
  );

  const sectionNames = new Set([
    ...bySection,
    ...structure.subjects.flatMap(({ group, name }) =>
      group && bySection.has(normalizeString(group)) ? [normalizeString(name)] : [],
    ),
  ]);

  const outcomes = getWrittenTestAreas(graph);

  const matches = graph.skills.filter((skill) => {
    const area = getSkillArea(skill);

    return !skill.extra && (writtenAreas.has(normalizeString(area)) || outcomes.has(area));
  });

  const inSection = section
    ? matches.filter((skill) => sectionNames.has(normalizeString(getSkillArea(skill))))
    : [];

  return new Set((inSection.length > 0 ? inSection : matches).map((skill) => skill.skillId));
}

type WritingFact = {
  examBlueprintId: string | null;
  planId: string | null;
  skillIds: string[] | null;
};

async function queryWritingFacts(query: Sql, tx: TransactionClient): Promise<WritingFact[]> {
  const rows = await queryRows(
    query,
    {
      examBlueprintId: { codecId: "pg/text@1", nullable: true },
      planId: { codecId: "pg/text@1", nullable: true },
      skillIds: { codecId: "pg/jsonb@1", nullable: true },
    },
    tx,
  );

  return rows.map((row) => ({
    ...row,
    skillIds: z.array(z.string()).safeParse(row.skillIds).data ?? null,
  }));
}

async function readLegacySkills(planIds: string[], tx: TransactionClient) {
  if (planIds.length === 0) {
    return new Map<string, Set<string>>();
  }

  const plans = await tx.orm.public.Plan.where((row) => row.id.in(planIds))
    .select("graph", "id")
    .include("goal", (goal) => goal.select("language").include("examBlueprint"))
    .all();

  const entries = await Promise.all(
    plans.map(async ({ goal, graph, id }) => {
      const { examBlueprint } = await toLearnerExamGoal(related(goal), tx);

      return [
        id,
        getWritingSkillIds({
          graph: parsePlanGraph(graph),
          structure: readLearnerExamStructure(examBlueprint),
        }),
      ] as const;
    }),
  );

  return new Map(entries);
}

async function resolveWritingSkills(facts: WritingFact[], tx: TransactionClient) {
  const legacy = await readLegacySkills(
    facts.flatMap(({ planId, skillIds }) => (planId && skillIds === null ? [planId] : [])),
    tx,
  );

  const ids = new Set(
    facts.flatMap(
      ({ planId, skillIds }) => skillIds ?? (planId ? [...(legacy.get(planId) ?? [])] : []),
    ),
  );

  const survivorOf = await loadSkillSurvivors([...ids], tx);
  return new Set([...ids, ...[...ids].map((id) => survivorOf(id))]);
}

export async function loadGoalWritingFact(goalId: string, tx: TransactionClient = prisma) {
  const rows = await queryWritingFacts(
    sql`
    SELECT g.exam_blueprint_id AS "examBlueprintId", p.id AS "planId",
           p.settings -> 'writtenSkillIds' AS "skillIds"
    FROM goals g
    LEFT JOIN plans p ON p.goal_id = g.id
    WHERE g.id = ${goalId}::uuid AND g.kind = 'exam' AND g.exam_blueprint_id IS NOT NULL
  `,
    tx,
  );

  return {
    examBlueprintId: rows[0]?.examBlueprintId ?? null,
    skillIds: await resolveWritingSkills(rows, tx),
  };
}

export async function loadWritingSkillIds(goalId: string, tx: TransactionClient = prisma) {
  const fact = await loadGoalWritingFact(goalId, tx);
  return fact.skillIds;
}

export async function loadExamWritingSkillIdsForLearner({
  skillIds,
  tx,
  userId,
}: {
  skillIds: readonly string[];
  tx: TransactionClient;
  userId: string;
}): Promise<Set<string>> {
  if (skillIds.length === 0) {
    return new Set();
  }

  const rows = await queryWritingFacts(
    sql`
    SELECT g.exam_blueprint_id AS "examBlueprintId", p.id AS "planId",
           p.settings -> 'writtenSkillIds' AS "skillIds"
    FROM goals g
    JOIN plans p ON p.goal_id = g.id
    WHERE g.user_id = ${userId}::uuid AND g.kind = 'exam' AND g.exam_blueprint_id IS NOT NULL
      AND g.status <> 'archived'
  `,
    tx,
  );

  const written = await resolveWritingSkills(rows, tx);
  return new Set(skillIds.filter((id) => written.has(id)));
}

/** Runs with the dependent plans locked by the same blueprint write. */
export async function refreshBlueprintWritingSkills({
  blueprint,
  tx,
}: {
  blueprint: ExamBlueprint;
  tx: TransactionClient;
}) {
  const plans = await tx.orm.public.Plan.where((row) =>
    row.goal.some((entry) => and(entry.examBlueprintId.eq(blueprint.id), entry.kind.eq("exam"))),
  )
    .select("graph", "id", "settings")
    .include("goal", (goal) => goal.select("language"))
    .all();

  const languages = [...new Set(plans.map(({ goal }) => related(goal).language))];

  const structures = new Map(
    await Promise.all(
      languages.map(
        async (language) =>
          [
            language,
            readLearnerExamStructure(await toLearnerBlueprint({ blueprint, language }, tx)),
          ] as const,
      ),
    ),
  );

  const changed = plans.flatMap(({ goal, graph, id, settings }) => {
    const structure = structures.get(related(goal).language) ?? null;
    const saved = parsePlanSettings(settings).writtenSkillIds;
    const next = [...getWritingSkillIds({ graph: parsePlanGraph(graph), structure })];

    return saved &&
      saved.length === next.length &&
      saved.every((skillId, index) => skillId === next[index])
      ? []
      : [{ id, skill_ids: next }];
  });

  if (changed.length > 0) {
    await executeSql(
      sql`
      UPDATE plans p
      SET settings = jsonb_set(p.settings, '{writtenSkillIds}', next.skill_ids)
      FROM jsonb_to_recordset(${JSON.stringify(changed)}::jsonb) AS next(id uuid, skill_ids jsonb)
      WHERE p.id = next.id
    `,
      tx,
    );
  }
}
