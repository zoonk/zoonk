import { type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { z } from "zod";
import { toExamOutline } from "../../library/curriculum/exam-curriculum-outline";
import { prunePlanNoticeGraph } from "../../library/curriculum/prune-plan-notice-graph";
import { toLearnerBlueprint } from "../../library/exams/words/learner-exam";
import { type PlanGraph, planGraphSchema } from "../../plans/path/plan-state";
import { toStoredGraph } from "../../plans/path/stored-graph";
import { type Json, toJson } from "../_utils/resolved-change";
import { examGraphEffect, languageGraphEffect } from "../graph-effects";
import { collectionHandler } from "./collection-handler";
import { idSchema } from "./fix-handler";

const MAX_GRAPH_WEIGHT = 5;
// PlanItem.lessons is stored as PostgreSQL smallint.
const MAX_GRAPH_LESSONS = 32_767;

const graphSchema = z.strictObject({
  graph: planGraphSchema.strict().transform(toStoredGraph),
  primaryCourseId: idSchema.nullable().optional(),
});

async function graphProblem(
  db: TransactionClient,
  graph: PlanGraph,
  primaryCourseId: string | null,
  language: string | null,
  previous: Json,
): Promise<string | undefined> {
  const skills = [...graph.skills, ...(graph.optionSkills ?? []), ...(graph.extraSkills ?? [])];
  const ids = skills.map((skill) => skill.skillId);

  const invalidShape = graphShapeProblem(graph);

  if (invalidShape) {
    return invalidShape;
  }

  const courseIds = [
    ...new Set([
      ...(primaryCourseId ? [primaryCourseId] : []),
      ...skills.flatMap((skill) => skill.courseIds ?? []),
      ...(graph.courseOutline ? [graph.courseOutline.courseId] : []),
    ]),
  ];

  const referenceProblem = graphReferenceProblem(graph, [...ids, ...courseIds]);

  if (referenceProblem) {
    return referenceProblem;
  }

  const [rows, courses] = await Promise.all([
    db.query.skills.findMany({ where: { id: { in: [...ids] } } }),
    db.query.courses.findMany({ where: { id: { in: [...courseIds] } } }),
  ]);

  if (rows.length !== ids.length || courses.length !== courseIds.length) {
    return "Every graph skill and course must exist.";
  }

  const merged = rows.find((skill) => skill.mergedIntoId);

  if (merged) {
    return `Use surviving Skill ${merged.mergedIntoId}.`;
  }

  if (
    rows.some((row) => row.ownerId || row.visibility !== "public") ||
    courses.some((row) => row.userId || row.visibility !== "public")
  ) {
    return "Every graph skill and course must be public with no owner.";
  }

  if (
    primaryCourseId &&
    courses.some((course) => course.id === primaryCourseId && !course.isPublished)
  ) {
    return "The primary course must be published.";
  }

  if (await changedLanguage(db, previous, rows)) {
    return "A graph keeps its language and target language.";
  }

  const root = rows[0];

  if (
    !root ||
    (language && root.language !== language) ||
    rows.some(
      (row) => row.language !== root.language || row.targetLanguage !== root.targetLanguage,
    ) ||
    courses.some(
      (row) => row.language !== root.language || row.targetLanguage !== root.targetLanguage,
    )
  ) {
    return "Graph skills and courses must share language and target language.";
  }

  return outlineProblem(db, graph);
}

function graphShapeProblem(graph: PlanGraph): string | undefined {
  const skills = [...graph.skills, ...(graph.optionSkills ?? []), ...(graph.extraSkills ?? [])];
  const ids = skills.map((skill) => skill.skillId);

  if (
    graph.skills.length + (graph.optionSkills?.length ?? 0) === 0 ||
    new Set(ids).size !== ids.length
  ) {
    return "The graph needs unique skills and at least one skill.";
  }

  const rounds = new Set(skills.map((skill) => skill.round));

  if (
    skills.some(
      (skill) =>
        skill.lessons > MAX_GRAPH_LESSONS ||
        skill.round >= rounds.size ||
        (skill.weight !== null &&
          (!Number.isInteger(skill.weight) || skill.weight < 1 || skill.weight > MAX_GRAPH_WEIGHT)),
    )
  ) {
    return "A graph skill needs a usable lesson count, rounds that count up from the first with none left out, and weight null or 1–5.";
  }

  const plannedIds = new Set(
    [...graph.skills, ...(graph.optionSkills ?? [])].map((skill) => skill.skillId),
  );

  if (graph.optionSkills?.some((skill) => skill.after !== null && !plannedIds.has(skill.after))) {
    return "optionSkills.after must name a skill in the graph.";
  }

  return undefined;
}

function graphReferenceProblem(graph: PlanGraph, ids: readonly string[]): string | undefined {
  const chapterId = graph.courseOutline?.startChapterId;

  if ([...ids, ...(chapterId ? [chapterId] : [])].some((id) => !idSchema.safeParse(id).success)) {
    return "Every graph reference must be a valid UUID.";
  }

  const skills = [...graph.skills, ...(graph.optionSkills ?? []), ...(graph.extraSkills ?? [])];

  return skills.some((skill) => new Set(skill.courseIds).size !== (skill.courseIds ?? []).length)
    ? "A graph skill's course ids must be unique."
    : undefined;
}

async function changedLanguage(
  db: TransactionClient,
  previous: Json,
  rows: readonly { language: string; targetLanguage: string | null }[],
): Promise<boolean> {
  const old = planGraphSchema.safeParse(previous);
  const id = old.success ? old.data.skills[0]?.skillId : undefined;

  const skill =
    id && idSchema.safeParse(id).success
      ? await db.query.skills.findFirst({ where: { id } })
      : null;

  return Boolean(
    skill &&
    rows.some(
      (row) => row.language !== skill.language || row.targetLanguage !== skill.targetLanguage,
    ),
  );
}

async function outlineProblem(
  db: TransactionClient,
  graph: PlanGraph,
): Promise<string | undefined> {
  const outline = graph.courseOutline;

  if (outline && outline.startChapterId) {
    const placement = await db.query.courseChapters.findFirst({
      where: { chapterId: outline.startChapterId, courseId: outline.courseId },
    });

    if (!placement) {
      return "The graph's start chapter must belong to its outline course.";
    }
  }

  return undefined;
}

const GRAPH_RULES =
  "setGraph: { graph, primaryCourseId? }, the whole plan graph. Its skills and courses are public, unmerged and in its language; each skill's round, weights (1-5 or null) and option and extra skills are checked.";

export const examGraph = collectionHandler({
  load: async (db, id, value) => {
    const next = graphSchema.parse(value);

    const row = await db.query.examSkillGraphs.findFirst({
      where: { id },
      with: { examBlueprint: true },
    });

    if (!row) {
      return;
    }

    const primaryCourseId =
      next.primaryCourseId === undefined ? row.primaryCourseId : next.primaryCourseId;

    const { language } = row;
    const blueprint = await toLearnerBlueprint({ blueprint: row.examBlueprint, language }, db);
    const isShared = blueprint.ownerId === null && blueprint.visibility === "public";

    const problem = isShared
      ? await graphProblem(db, next.graph, primaryCourseId, language, toJson(row.graph))
      : "The exam blueprint must be public with no owner.";

    const pruned = problem
      ? null
      : await prunePlanNoticeGraph({
          db,
          graph: next.graph,
          subjects: toExamOutline(blueprint).subjects,
        });

    return {
      before: toJson({
        graph: row.graph,
        ...(next.primaryCourseId === undefined ? {} : { primaryCourseId: row.primaryCourseId }),
      }),
      effects: [{ kind: examGraphEffect.kind }],
      problem: pruned?.dropped.length
        ? "The graph includes skills outside the notice. Put exam strategy in extraSkills."
        : problem,
      roots: { blueprintIds: [row.examBlueprintId] },
      unit: { id, kind: "examSkillGraph" },
    };
  },
  model: "ExamSkillGraph",
  op: "setGraph",
  rules: `${GRAPH_RULES} ${examGraphEffect.text}`,
  schema: graphSchema,
  table: "localized_exam_skill_graphs",
  write: async (tx, id, value) => {
    const next = graphSchema.parse(value);

    foundRow(
      await tx
        .update(tables.examSkillGraphs)
        .set(next)
        .where(eq(tables.examSkillGraphs.id, id))
        .returning({ id: tables.examSkillGraphs.id }),
    );
  },
});

export const languageGraph = collectionHandler({
  load: async (db, id, value) => {
    const next = graphSchema.parse(value);
    const row = await db.query.languageSkillGraphs.findFirst({ where: { id } });

    if (!row) {
      return;
    }

    const primaryCourseId =
      next.primaryCourseId === undefined ? row.primaryCourseId : next.primaryCourseId;

    return {
      before: toJson({
        graph: row.graph,
        ...(next.primaryCourseId === undefined ? {} : { primaryCourseId: row.primaryCourseId }),
      }),
      effects: [{ kind: languageGraphEffect.kind }],
      problem: await graphProblem(db, next.graph, primaryCourseId, null, toJson(row.graph)),
      roots: {},
      unit: { id, kind: "languageSkillGraph" },
    };
  },
  model: "LanguageSkillGraph",
  op: "setGraph",
  rules: `${GRAPH_RULES} ${languageGraphEffect.text}`,
  schema: graphSchema,
  table: "language_skill_graphs",
  write: async (tx, id, value) => {
    foundRow(
      await tx
        .update(tables.languageSkillGraphs)
        .set(graphSchema.parse(value))
        .where(eq(tables.languageSkillGraphs.id, id))
        .returning({ id: tables.languageSkillGraphs.id }),
    );
  },
});
