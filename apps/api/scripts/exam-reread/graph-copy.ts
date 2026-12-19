import { type ExamOutline } from "@zoonk/ai/tasks/curriculum/exam-outline";
import { listMissingNoticeSubjects } from "@zoonk/core/library/curriculum/notice-graph-sections";
import { buildPlanSkillGraph } from "@zoonk/core/library/curriculum/plan-skill-graph";
import { type ExamStructure } from "@zoonk/core/library/exams/blueprint-contract";
import { parsePlanGraph } from "@zoonk/core/plans/path/plan-state";
import { type Course, type Skill, prisma } from "@zoonk/db";
import { z } from "zod";

type Staff = <Result>(input: { args: string[]; schema: z.ZodType<Result> }) => Result;
type Prerequisite = { prerequisiteId: string; skillId: string };
type ExamSkillGraph = Awaited<ReturnType<typeof prisma.examSkillGraph.findFirstOrThrow>>;

const PAGE = 100;

function chunk(ids: readonly string[]): string[][] {
  return Array.from({ length: Math.ceil(ids.length / PAGE) }, (_, index) =>
    ids.slice(index * PAGE, (index + 1) * PAGE),
  );
}

function listByIds<Row>({
  field,
  ids,
  model,
  staff,
}: {
  field: string;
  ids: readonly string[];
  model: string;
  staff: Staff;
}): Row[] {
  return chunk(ids).flatMap(
    (page) =>
      staff({
        args: [
          "staff",
          "list",
          model,
          "--where",
          `${field} in ${page.join(",")}`,
          "--limit",
          "100",
        ],
        schema: z.object({ records: z.array(z.custom<Row>()) }),
      }).records,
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
  const { records: graphs } = staff({
    args: ["staff", "list", "ExamSkillGraph", "--where", `examBlueprintId eq ${examBlueprintId}`],
    schema: z.object({ records: z.array(z.custom<ExamSkillGraph>()) }),
  });

  const planned = graphs.map(({ graph }) => parsePlanGraph(graph));

  const all = planned.flatMap((graph) => [
    ...graph.skills,
    ...(graph.extraSkills ?? []),
    ...(graph.optionSkills ?? []),
  ]);

  const skillIds = [...new Set(all.map(({ skillId }) => skillId))];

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
      staff,
    }).filter(({ prerequisiteId }) => skillIds.includes(prerequisiteId)),
    skills: listByIds<Skill>({ field: "id", ids: skillIds, model: "Skill", staff }),
  };
}

export type ProductionGraphs = ReturnType<typeof readProductionGraphs>;

/** Run after the blueprint is created: its graphs reference it. */
export async function copyGraphs({ courses, graphs, prerequisites, skills }: ProductionGraphs) {
  await prisma.course.createMany({
    data: courses.map((course) => ({
      ...course,
      familyId: null,
      landingPage: course.landingPage ?? undefined,
      organizationId: null,
      productId: null,
      productReleaseId: null,
      userId: null,
    })),
    skipDuplicates: true,
  });

  await prisma.skill.createMany({
    data: skills.map((skill) => ({ ...skill, mergedIntoId: null, ownerId: null })),
    skipDuplicates: true,
  });

  await prisma.skillPrerequisite.createMany({ data: prerequisites, skipDuplicates: true });

  await prisma.examSkillGraph.createMany({
    data: graphs.map((row) => ({ ...row, graph: row.graph ?? {}, primaryCourseId: null })),
  });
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

function toOutline(structure: ExamStructure): ExamOutline {
  return {
    name: "",
    notes: [],
    subjects: structure.subjects.map(
      ({ choiceGroup, group, name, onlyFor, questions, shortName, topics, weight }) => ({
        choiceGroup: choiceGroup ?? null,
        group: group ?? null,
        name,
        ...(onlyFor && { onlyFor }),
        questions,
        shortName: shortName ?? null,
        topics,
        weight,
      }),
    ),
    topicFrequency: [],
  };
}

/**
 * Per language, the areas whose skill count the re-read's graph update changed, and the subjects the
 * notice asks that the updated graph still doesn't teach, by production's own rule.
 */
export async function compareGraphs({
  examBlueprintId,
  graphs,
  structure,
}: {
  examBlueprintId: string;
  graphs: ProductionGraphs["graphs"];
  structure: ExamStructure;
}): Promise<string[]> {
  const saved = await prisma.examSkillGraph.findMany({ where: { examBlueprintId } });
  const outline = toOutline(structure);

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

      const missing = listMissingNoticeSubjects({
        graph: { courses: [], estimatedHours: 0, phases: [], skills: after.skills },
        outline,
      }).map((id) => outline.subjects[Number(id.slice(1)) - 1]?.name ?? id);

      return [
        ...moved,
        ...(missing.length > 0 ? [`  graph ${language} untaught: ${missing.join(", ")}`] : []),
      ];
    }),
  );

  return lines.flat();
}
