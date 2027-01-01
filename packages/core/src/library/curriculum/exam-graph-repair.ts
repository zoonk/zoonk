import "server-only";
import { isDeepStrictEqual } from "node:util";
import { findUncoveredTopics } from "@zoonk/ai/tasks/curriculum/exam-outline";
import { type TransactionClient, db, eq, foundRow, tables } from "@zoonk/db";
import { lockSourceBlueprint } from "../../plans/_utils/plan-source-publication";
import { joinOptionSkills } from "../../plans/path/option-skills";
import { type PlanGraph, parsePlanGraph } from "../../plans/path/plan-state";
import { toGoalCandidateExams } from "../exams/candidate-exams";
import { WITH_EXAM, toExamReading } from "../exams/exam-reading";
import { MissingExamWordsError } from "../exams/words/exam-words";
import {
  type LearnerExamBlueprint,
  readLearnerExamStructure,
  toLearnerBlueprint,
} from "../exams/words/learner-exam";
import { type CurriculumScope } from "./curriculum-scope";
import { toExamOutline } from "./exam-curriculum-outline";
import { findExamSkillGraph, listExamGraphLanguages } from "./exam-skill-graph";
import { listMissingNoticeSubjects } from "./notice-graph-sections";
import { buildPlanSkillGraph } from "./plan-skill-graph";
import { noticeSubjects } from "./prune-notice-skills";
import { prunePlanNoticeGraph } from "./prune-plan-notice-graph";
import { toExamIdentity } from "./shared-graph-prompt";

type GraphKey = { examBlueprintId: string; language: string };

function toExamScope({
  blueprint,
  language,
}: {
  blueprint: LearnerExamBlueprint;
  language: string;
}): CurriculumScope {
  const exams = toGoalCandidateExams({ blueprint, kind: "exam" });

  return {
    country: blueprint.country,
    exams,
    generalGoal: toExamIdentity({ details: {}, exams }) ?? blueprint.name,
    language,
    ownerId: null,
    targetLanguage: null,
    teamId: null,
  };
}

/** What the reconcile adds is saved, so it reads the notice only once its wording is whole. */
export async function loadExamGraphReconcile({ examBlueprintId, language }: GraphKey) {
  const [stored, official] = await Promise.all([
    findExamSkillGraph({ examBlueprintId, language }),
    db.query.examBlueprints.findFirst({ where: { id: examBlueprintId }, with: WITH_EXAM }),
  ]);

  if (!stored || !official || official.ownerId) {
    return null;
  }

  const blueprint = await toLearnerBlueprint({
    blueprint: toExamReading(official),
    language,
    wording: "store",
  });

  const curriculum = await buildPlanSkillGraph({
    graph: stored.graph,
    plannedAt: stored.generatedAt,
    provenance: {
      generatedAt: stored.generatedAt.toISOString(),
      model: stored.model,
      promptVersion: stored.promptVersion,
      runId: stored.runId,
    },
  });

  if (!curriculum) {
    return null;
  }

  const outline = toExamOutline(blueprint);
  const uncovered = findUncoveredTopics({ outline, skills: curriculum.graph.skills });
  const absent = listMissingNoticeSubjects({ graph: curriculum.graph, outline });

  return uncovered.length > 0 || absent.length > 0
    ? {
        curriculum,
        outline,
        scope: toExamScope({ blueprint, language }),
        storedGraph: stored.graph,
        structure: official.structure,
      }
    : null;
}

type ExamGraphReconcile = NonNullable<Awaited<ReturnType<typeof loadExamGraphReconcile>>>;

export function saveReconciledExamGraph({
  examBlueprintId,
  graph,
  language,
  storedGraph,
  structure,
}: Pick<ExamGraphReconcile, "storedGraph" | "structure"> &
  GraphKey & { graph: PlanGraph }): Promise<boolean> {
  return db.transaction(async (tx) => {
    await lockSourceBlueprint(tx, examBlueprintId);

    const [current, official] = await Promise.all([
      findExamSkillGraph({ examBlueprintId, language }, tx),
      tx.query.examBlueprints.findFirst({ where: { id: examBlueprintId }, with: WITH_EXAM }),
    ]);

    if (
      !current ||
      !official ||
      !isDeepStrictEqual(current.graph, storedGraph) ||
      !isDeepStrictEqual(official.structure, structure)
    ) {
      return false;
    }

    const blueprint = await toLearnerBlueprint(
      { blueprint: toExamReading(official), language, wording: "store" },
      tx,
    );

    const pruned = await prunePlanNoticeGraph({
      db: tx,
      graph,
      subjects: toExamOutline(blueprint).subjects,
    });

    if (!isDeepStrictEqual(parsePlanGraph(current.graph), pruned.graph)) {
      foundRow(
        await tx
          .update(tables.examSkillGraphs)
          .set({ graph: pruned.graph })
          .where(eq(tables.examSkillGraphs.id, current.id))
          .returning({ id: tables.examSkillGraphs.id }),
      );
    }

    return true;
  });
}

type NoticeSubjects = ReturnType<typeof noticeSubjects>;

function toNoticeRepair({ graph, subjects }: { graph: PlanGraph; subjects: NoticeSubjects }) {
  return { extraSkills: graph.extraSkills ?? [], skills: joinOptionSkills(graph).skills, subjects };
}

/** The notice's subjects as the graph in `language` names them; null when the exam is gone. */
export async function loadNoticeSubjects(
  { examBlueprintId, language }: GraphKey,
  client: TransactionClient = db,
): Promise<NoticeSubjects | null> {
  const official = await client.query.examBlueprints.findFirst({
    columns: { id: true, language: true, structure: true },
    where: { id: examBlueprintId },
  });

  if (!official) {
    return null;
  }

  try {
    const blueprint = await toLearnerBlueprint(
      { blueprint: official, language, wording: "store" },
      client,
    );

    return noticeSubjects(readLearnerExamStructure(blueprint));
  } catch (error) {
    if (error instanceof MissingExamWordsError) {
      return null;
    }

    throw error;
  }
}

/** Drops what the notice no longer asks from the shared graph in `language`, for a plan in it. */
export async function prepareNoticeGraphRepair(key: GraphKey) {
  const { examBlueprintId } = key;

  const [stored, subjects] = await Promise.all([findExamSkillGraph(key), loadNoticeSubjects(key)]);

  if (!subjects) {
    return null;
  }

  const graph = parsePlanGraph(stored?.graph);
  const { dropped } = await prunePlanNoticeGraph({ graph, subjects });

  if (dropped.length === 0) {
    return toNoticeRepair({ graph, subjects });
  }

  return db.transaction(async (tx) => {
    await lockSourceBlueprint(tx, examBlueprintId);

    const [current, currentSubjects] = await Promise.all([
      findExamSkillGraph(key, tx),
      loadNoticeSubjects(key, tx),
    ]);

    if (!currentSubjects) {
      return null;
    }

    const pruned = await prunePlanNoticeGraph({
      db: tx,
      graph: parsePlanGraph(current?.graph),
      subjects: currentSubjects,
    });

    if (current && pruned.dropped.length > 0) {
      foundRow(
        await tx
          .update(tables.examSkillGraphs)
          .set({ graph: pruned.graph })
          .where(eq(tables.examSkillGraphs.id, current.id))
          .returning({ id: tables.examSkillGraphs.id }),
      );
    }

    return toNoticeRepair({ graph: pruned.graph, subjects: currentSubjects });
  });
}

/** Repairs the exam's shared graph in every language it has one; false when the exam is gone. */
export async function prepareNoticeGraphRepairs(examBlueprintId: string): Promise<boolean> {
  const [blueprint, languages] = await Promise.all([
    db.query.examBlueprints.findFirst({ columns: { id: true }, where: { id: examBlueprintId } }),
    listExamGraphLanguages(examBlueprintId),
  ]);

  if (!blueprint) {
    return false;
  }

  await Promise.all(
    languages.map((language) => prepareNoticeGraphRepair({ examBlueprintId, language })),
  );

  return true;
}
