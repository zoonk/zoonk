import { loadExamGraphReconcile } from "@zoonk/core/library/curriculum/exam-graph-repair";
import { listMissingNoticeSubjects } from "@zoonk/core/library/curriculum/notice-graph-sections";
import { buildPlanSkillGraph } from "@zoonk/core/library/curriculum/plan-skill-graph";
import { parsePlanGraph } from "@zoonk/core/plans/path/plan-state";
import { type Course, type Skill, db, eq, foundRow, tables } from "@zoonk/db";
import { z } from "zod";

type Staff = <Result>(input: { args: string[]; schema: z.ZodType<Result> }) => Result;
type Prerequisite = { prerequisiteId: string; skillId: string };
type ExamSkillGraph = typeof tables.examSkillGraphs.$inferSelect;

const PAGE = 100;
const PREREQUISITE_PAGE = 10;

/** One page of rows; a full one fails, since a quiet cut would copy a graph missing some of them. */
function listAll<Row>({ staff, where }: { staff: Staff; where: string[] }): Row[] {
  const { hasMore, records } = staff({
    args: [...where, "--limit", String(PAGE)],
    schema: z.object({ hasMore: z.boolean(), records: z.array(z.custom<Row>()) }),
  });

  if (hasMore) {
    throw new Error(`More than ${PAGE} rows for: ${where.join(" ")}`);
  }

  return records;
}

/** An id matches one row, but a skill can have several prerequisites, so those come a few skills at a time. */
function listByIds<Row>({
  field,
  ids,
  model,
  size = PAGE,
  staff,
}: {
  field: string;
  ids: readonly string[];
  model: string;
  size?: number;
  staff: Staff;
}): Row[] {
  return Array.from({ length: Math.ceil(ids.length / size) }, (_, index) =>
    ids.slice(index * size, (index + 1) * size),
  ).flatMap((page) =>
    listAll<Row>({
      staff,
      where: ["staff", "list", model, "--where", `${field} in ${page.join(",")}`],
    }),
  );
}

/** The exam's shared graphs and the skills, prerequisites and courses they name, as production stores them. */
export function readProductionGraphs({
  examBlueprintId,
  staff,
}: {
  examBlueprintId: string;
  staff: Staff;
}) {
  const graphs = listAll<ExamSkillGraph>({
    staff,
    where: ["staff", "list", "ExamSkillGraph", "--where", `examBlueprintId eq ${examBlueprintId}`],
  });

  const planned = graphs.map(({ graph }) => parsePlanGraph(graph));

  const all = planned.flatMap((graph) => [
    ...graph.skills,
    ...(graph.extraSkills ?? []),
    ...(graph.optionSkills ?? []),
  ]);

  const graphSkills = listByIds<Skill>({
    field: "id",
    ids: [...new Set(all.map(({ skillId }) => skillId))],
    model: "Skill",
    staff,
  });

  const known = new Set(graphSkills.map(({ id }) => id));

  const survivorIds = [
    ...new Set(graphSkills.flatMap(({ mergedIntoId }) => mergedIntoId ?? [])),
  ].filter((id) => !known.has(id));

  const skills = [
    ...graphSkills,
    ...listByIds<Skill>({ field: "id", ids: survivorIds, model: "Skill", staff }),
  ];

  const skillIds = skills.map(({ id }) => id);

  const courseIds = [
    ...new Set([
      ...all.flatMap((skill) => skill.courseIds ?? []),
      ...graphs.flatMap(({ primaryCourseId }) => primaryCourseId ?? []),
    ]),
  ];

  return {
    courses: listByIds<Course>({ field: "id", ids: courseIds, model: "Course", staff }),
    graphs,
    prerequisites: listByIds<Prerequisite>({
      field: "skillId",
      ids: skillIds,
      model: "SkillPrerequisite",
      size: PREREQUISITE_PAGE,
      staff,
    }).filter(({ prerequisiteId }) => skillIds.includes(prerequisiteId)),
    skills,
  };
}

export type ProductionGraphs = ReturnType<typeof readProductionGraphs>;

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
      .values(graphs.map((row) => ({ ...row, graph: row.graph ?? {}, primaryCourseId: null })));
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
