import { spawnSync } from "node:child_process";
import { readBlueprintContent } from "@zoonk/core/library/exams/save-exam-blueprint";
import { parsePlanGraph } from "@zoonk/core/plans/path/plan-state";
import {
  type Course,
  type Exam,
  type ExamBlueprint,
  type Skill,
  type Source,
  type tables,
} from "@zoonk/db";
import { z } from "zod";

type BlueprintWords = typeof tables.examBlueprintWords.$inferSelect;
type Prerequisite = { prerequisiteId: string; skillId: string };
type ExamSkillGraph = typeof tables.examSkillGraphs.$inferSelect;

const REPO_ROOT = new URL("../../../../", import.meta.url).pathname;
const STAFF_OUTPUT_MIB = 256;
const STAFF_OUTPUT_BYTES = STAFF_OUTPUT_MIB * 1024 * 1024;
const WORDS_ROWS = 100;
const PAGE = 100;
const PREREQUISITE_PAGE = 10;

/** Reads production through this machine's staff login, as `pnpm zoonk staff …` does. */
function staff<Result>({ args, schema }: { args: string[]; schema: z.ZodType<Result> }): Result {
  const { status, stdout } = spawnSync(process.execPath, ["apps/cli/src/main.ts", ...args], {
    cwd: REPO_ROOT,
    encoding: "utf8",
    maxBuffer: STAFF_OUTPUT_BYTES,
    stdio: ["ignore", "pipe", "inherit"],
  });

  if (status !== 0) {
    throw new Error(`The staff CLI failed (exit ${status}). Run \`pnpm zoonk whoami\`.`);
  }

  return schema.parse(JSON.parse(stdout));
}

/** One page of rows; a full one fails, since a quiet cut would copy a graph missing some of them. */
function listAll<Row>(where: string[]): Row[] {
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
}: {
  field: string;
  ids: readonly string[];
  model: string;
  size?: number;
}): Row[] {
  return Array.from({ length: Math.ceil(ids.length / size) }, (_, index) =>
    ids.slice(index * size, (index + 1) * size),
  ).flatMap((page) =>
    listAll<Row>(["staff", "list", model, "--where", `${field} in ${page.join(",")}`]),
  );
}

/** The exam's shared graphs and the skills, prerequisites and courses they name, as production stores them. */
function readGraphs(examBlueprintId: string) {
  const graphs = listAll<ExamSkillGraph>([
    "staff",
    "list",
    "ExamSkillGraph",
    "--where",
    `examBlueprintId eq ${examBlueprintId}`,
  ]);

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
  });

  const known = new Set(graphSkills.map(({ id }) => id));

  const survivorIds = [
    ...new Set(graphSkills.flatMap(({ mergedIntoId }) => mergedIntoId ?? [])),
  ].filter((id) => !known.has(id));

  const skills = [
    ...graphSkills,
    ...listByIds<Skill>({ field: "id", ids: survivorIds, model: "Skill" }),
  ];

  const skillIds = skills.map(({ id }) => id);

  const courseIds = [...new Set(all.flatMap((skill) => skill.courseIds ?? []))];

  return {
    courses: listByIds<Course>({ field: "id", ids: courseIds, model: "Course" }),
    graphs,
    prerequisites: listByIds<Prerequisite>({
      field: "skillId",
      ids: skillIds,
      model: "SkillPrerequisite",
      size: PREREQUISITE_PAGE,
    }).filter(({ prerequisiteId }) => skillIds.includes(prerequisiteId)),
    skills,
  };
}

/**
 * What production stores for a shared exam, in JSON, as the staff CLI answers it.
 *
 * @public `run.mts` calls it, and Knip's production pass doesn't follow that file.
 */
export function readProduction(examBlueprintId: string) {
  const { record: blueprint } = staff({
    args: ["staff", "get", "ExamBlueprint", examBlueprintId],
    schema: z.object({ record: z.custom<ExamBlueprint | null>() }),
  });

  if (blueprint?.visibility !== "public" || blueprint.ownerId) {
    throw new Error("Only a shared exam's notice is read again.");
  }

  const { record: exam } = staff({
    args: ["staff", "get", "Exam", blueprint.examId],
    schema: z.object({ record: z.custom<Exam>() }),
  });

  const content = readBlueprintContent(blueprint);

  const ids = [...new Set([blueprint.sourceId, ...(content.edition.sourceIds ?? [])])].filter(
    (id): id is string => Boolean(id),
  );

  const sources = ids.map(
    (id) =>
      staff({
        args: ["staff", "get", "Source", id],
        schema: z.object({ record: z.custom<Source>() }),
      }).record,
  );

  if (sources.some((source) => source.visibility !== "public")) {
    throw new Error("The exam's notice cites a private source.");
  }

  const { records: words } = staff({
    args: [
      "staff",
      "list",
      "ExamBlueprintWords",
      "--where",
      `examBlueprintId eq ${examBlueprintId}`,
      "--limit",
      String(WORDS_ROWS),
    ],
    schema: z.object({ records: z.array(z.custom<BlueprintWords>()) }),
  });

  return { blueprint, content, exam, graphs: readGraphs(examBlueprintId), sources, words };
}

export type Production = ReturnType<typeof readProduction>;
