import { type TransactionClient, db, sql } from "@zoonk/db";
import "server-only";
import { isSameList } from "@zoonk/utils/same-list";
import { normalizeString } from "@zoonk/utils/string";
import { type ExamStructure } from "../library/exams/blueprint-contract";
import { type ExamReading, WITH_EXAM } from "../library/exams/exam-reading";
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

async function readLegacySkills(planIds: string[], tx: TransactionClient) {
  if (planIds.length === 0) {
    return new Map<string, Set<string>>();
  }

  const plans = await tx.query.plans.findMany({
    columns: { graph: true, id: true },
    where: { id: { in: [...planIds] } },
    with: { goal: { columns: { language: true }, with: { examBlueprint: { with: WITH_EXAM } } } },
  });

  const entries = await Promise.all(
    plans.map(async ({ goal, graph, id }) => {
      const { examBlueprint } = await toLearnerExamGoal(goal, tx);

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

export async function loadGoalWritingFact(goalId: string, tx: TransactionClient = db) {
  const { rows } = await tx.execute<WritingFact>(sql`
    SELECT g.exam_blueprint_id AS "examBlueprintId", p.id AS "planId",
           p.settings -> 'writtenSkillIds' AS "skillIds"
    FROM goals g
    LEFT JOIN plans p ON p.goal_id = g.id
    WHERE g.id = ${goalId}::uuid AND g.kind = 'exam' AND g.exam_blueprint_id IS NOT NULL
  `);

  return {
    examBlueprintId: rows[0]?.examBlueprintId ?? null,
    skillIds: await resolveWritingSkills(rows, tx),
  };
}

export async function loadWritingSkillIds(goalId: string, tx: TransactionClient = db) {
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

  const { rows } = await tx.execute<WritingFact>(sql`
    SELECT g.exam_blueprint_id AS "examBlueprintId", p.id AS "planId",
           p.settings -> 'writtenSkillIds' AS "skillIds"
    FROM goals g
    JOIN plans p ON p.goal_id = g.id
    WHERE g.user_id = ${userId}::uuid AND g.kind = 'exam' AND g.exam_blueprint_id IS NOT NULL
      AND g.status <> 'archived'
  `);

  const written = await resolveWritingSkills(rows, tx);
  return new Set(skillIds.filter((id) => written.has(id)));
}

/** Runs with the dependent plans locked by the same blueprint write. */
export async function refreshBlueprintWritingSkills({
  blueprint,
  tx,
}: {
  blueprint: Pick<ExamReading, "id" | "language" | "structure">;
  tx: TransactionClient;
}) {
  const plans = await tx.query.plans.findMany({
    columns: { graph: true, id: true, settings: true },
    where: { goal: { examBlueprintId: blueprint.id, kind: "exam" } },
    with: { goal: { columns: { language: true } } },
  });

  const languages = [...new Set(plans.map(({ goal }) => goal.language))];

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
    const structure = structures.get(goal.language) ?? null;
    const saved = parsePlanSettings(settings).writtenSkillIds;
    const next = [...getWritingSkillIds({ graph: parsePlanGraph(graph), structure })];

    return saved && isSameList(saved, next) ? [] : [{ id, skill_ids: next }];
  });

  if (changed.length > 0) {
    await tx.execute(sql`
      UPDATE plans p
      SET settings = jsonb_set(p.settings, '{writtenSkillIds}', next.skill_ids)
      FROM jsonb_to_recordset(${JSON.stringify(changed)}::jsonb) AS next(id uuid, skill_ids jsonb)
      WHERE p.id = next.id
    `);
  }
}
