import { loadExamGraphReconcile } from "@zoonk/core/library/curriculum/exam-graph-repair";
import { listMissingNoticeSubjects } from "@zoonk/core/library/curriculum/notice-graph-sections";
import { buildPlanSkillGraph } from "@zoonk/core/library/curriculum/plan-skill-graph";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { type Production } from "./read-production";

type ProductionGraphs = Production["graphs"];

/** Run after the blueprint is created: its graphs reference it. */
export async function copyGraphs({ courses, graphs, prerequisites, skills }: ProductionGraphs) {
  if (courses.length > 0) {
    await db
      .insert(tables.courses)
      .values(
        courses.map((course) => ({
          ...course,
          familyId: null,
          landingPage: course.landingPage ?? undefined,
          listedAsId: null,
          organizationId: null,
          productId: null,
          productReleaseId: null,
          userId: null,
        })),
      )
      .onConflictDoNothing();
  }

  if (skills.length > 0) {
    await db
      .insert(tables.skills)
      .values(skills.map((skill) => ({ ...skill, mergedIntoId: null, ownerId: null })))
      .onConflictDoNothing();
  }

  await Promise.all(
    skills.flatMap(({ id, mergedIntoId }) =>
      mergedIntoId
        ? [
            db
              .update(tables.skills)
              .set({ mergedIntoId })
              .where(eq(tables.skills.id, id))
              .returning()
              .then(foundRow),
          ]
        : [],
    ),
  );

  if (prerequisites.length > 0) {
    await db.insert(tables.skillPrerequisites).values(prerequisites).onConflictDoNothing();
  }

  if (graphs.length > 0) {
    await db
      .insert(tables.examSkillGraphs)
      .values(graphs.map((row) => ({ ...row, graph: row.graph ?? {} })));
  }
}

const PROVENANCE = { generatedAt: "", model: "", promptVersion: "", runId: "" };

async function readAreas(graph: unknown) {
  const built = await buildPlanSkillGraph({ graph, plannedAt: null, provenance: PROVENANCE });
  const skills = built?.graph.skills ?? [];

  const counts = Map.groupBy(
    new Map(skills.map((skill) => [skill.key.split(":")[0], skill])).values(),
    ({ area }) => area,
  );

  return { counts: new Map([...counts].map(([area, list]) => [area, list.length])), skills };
}

/**
 * Per language, the areas whose skill count the re-read's graph update changed, and the subjects the
 * notice asks that the updated graph still doesn't teach, by production's own check.
 */
export async function compareGraphs({
  examBlueprintId,
  graphs,
}: {
  examBlueprintId: string;
  graphs: ProductionGraphs["graphs"];
}): Promise<string[]> {
  const saved = await db.query.examSkillGraphs.findMany({ where: { examBlueprintId } });

  const lines = await Promise.all(
    saved.map(async ({ graph, language }) => {
      const before = await readAreas(graphs.find((row) => row.language === language)?.graph);
      const after = await readAreas(graph);

      const moved = [...new Set([...before.counts.keys(), ...after.counts.keys()])].flatMap(
        (area) => {
          const [from, to] = [before.counts.get(area) ?? 0, after.counts.get(area) ?? 0];
          return from === to ? [] : [`  graph ${language} ${area}: ${from} → ${to} skills`];
        },
      );

      const pending = await loadExamGraphReconcile({ examBlueprintId, language });

      const missing = pending
        ? listMissingNoticeSubjects({
            graph: pending.curriculum.graph,
            outline: pending.outline,
          }).map((id) => pending.outline.subjects[Number(id.slice(1)) - 1]?.name ?? id)
        : [];

      return [
        ...moved,
        ...(missing.length > 0 ? [`  graph ${language} untaught: ${missing.join(", ")}`] : []),
        ...(pending && missing.length === 0 ? [`  graph ${language} has untaught topics`] : []),
      ];
    }),
  );

  return lines.flat();
}
