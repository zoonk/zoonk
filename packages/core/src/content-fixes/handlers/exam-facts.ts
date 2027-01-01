import { type TransactionClient, eq, foundRow, matching, tables } from "@zoonk/db";
import { webUrlSchema } from "@zoonk/utils/web-url";
import { z } from "zod";
import { refreshBlueprintWritingSkills } from "../../learner/writing-skills";
import {
  examEditionSchema,
  examStructureSchema,
  topicFrequencySchema,
} from "../../library/exams/blueprint-contract";
import { buildRoleKey, findExamReading } from "../../library/exams/exam-identity";
import { toDateColumns } from "../../library/exams/save-exam-blueprint";
import { toExamText } from "../../library/exams/words/learner-exam";
import { renamePublishedSubjects } from "../../library/exams/words/rename-published-subjects";
import { courseWeightSubjectsSchema } from "../../plans/path/course-weights";
import { privateProblem } from "../_utils/fix-scope";
import { toJson } from "../_utils/resolved-change";
import { idSchema } from "./fix-handler";
import { changesField, sharedRowHandler } from "./shared-row";

const text = z.string().trim().min(1);

const blueprintFields = {
  board: text.nullable(),
  edition: examEditionSchema.nullable(),
  name: text,
  role: text.nullable(),
  structure: examStructureSchema,
  topicFrequency: topicFrequencySchema.nullable(),
};

/** The exam's other blueprint in the same language, when `role` would make the two the same one. */
async function findRoleTwin(
  db: TransactionClient,
  { id, role }: { id: string; role: unknown },
): Promise<string | null> {
  const { examId, language } = foundRow(
    await db.query.examBlueprints.findFirst({
      columns: { examId: true, language: true },
      where: { id },
    }),
  );

  const twin = await findExamReading({ examId, language, role: text.nullable().parse(role) }, db);

  return twin && twin.id !== id ? twin.id : null;
}

export const blueprintSet = sharedRowHandler({
  fields: blueprintFields,
  load: async (db, id, scope) => {
    const row = await db.query.examBlueprints.findFirst({
      where: { id },
      with: { exam: { columns: { name: true }, with: { readings: { columns: { id: true } } } } },
    });

    return (
      row && {
        problem: privateProblem(scope, row),
        roots: { blueprintIds: row.exam.readings.map((reading) => reading.id) },
        row: {
          board: row.board,
          edition: toJson(row.edition),
          name: row.exam.name,
          role: row.role,
          structure: toJson(row.structure),
          topicFrequency: toJson(row.topicFrequency),
        },
        unit: { id, kind: "examBlueprint" },
      }
    );
  },
  model: "ExamBlueprint",
  rules:
    "Public blueprints with no owner. `name` is the exam's, shared by every blueprint of it; `role` is the job, phase or paper as the notice names it, one blueprint each. Canonical blueprint schemas apply. Existing mock exams keep their scoring snapshot; future planning reads corrected facts.",
  table: "exam_blueprints",
  validate: async (row, next, { db, id }) => {
    if (changesField({ next, row }, "role") && (await findRoleTwin(db, { id, role: next.role }))) {
      return "Another blueprint of the exam has that role. Merge the two instead.";
    }

    const scoring = examStructureSchema.parse(next.structure).mock?.scoring;

    if (
      scoring?.scale &&
      (scoring.scale.min >= scoring.scale.max ||
        (scoring.scale.passScore !== null &&
          (scoring.scale.passScore < scoring.scale.min ||
            scoring.scale.passScore > scoring.scale.max)))
    ) {
      return "The scoring scale must increase and contain its pass score.";
    }

    const ids = new Set<string>();

    function collect(value: unknown): void {
      if (Array.isArray(value)) {
        value.forEach((child) => collect(child));
        return;
      }

      if (value && typeof value === "object") {
        for (const [key, child] of Object.entries(value)) {
          if (key === "sourceId" && typeof child === "string") {
            ids.add(child);
          } else if (key === "sourceIds" && Array.isArray(child)) {
            child.forEach((sourceId) => {
              if (typeof sourceId === "string") {
                ids.add(sourceId);
              }
            });
          } else {
            collect(child);
          }
        }
      }
    }

    collect(next);

    if ([...ids].some((sourceId) => !idSchema.safeParse(sourceId).success)) {
      return "Blueprint source ids must be UUIDs.";
    }

    if (ids.size > 0) {
      const found = await db.$count(
        tables.sources,
        matching.sources({ id: { in: [...ids] }, ownerId: { isNull: true }, visibility: "public" }),
      );

      if (found !== ids.size) {
        return "Every blueprint citation must name an existing public source with no owner.";
      }
    }

    return null;
  },
  write: async (tx, id, values) => {
    const before = foundRow(await tx.query.examBlueprints.findFirst({ where: { id } }));

    const { name, ...facts } = z
      .object({ board: text.nullable(), name: text, role: text.nullable() })
      .partial()
      .parse(values);

    if (name !== undefined) {
      foundRow(
        await tx
          .update(tables.exams)
          .set({ name })
          .where(eq(tables.exams.id, before.examId))
          .returning({ id: tables.exams.id }),
      );
    }

    const updated = foundRow(
      await tx
        .update(tables.examBlueprints)
        .set({
          ...facts,
          ...(facts.role !== undefined && { roleKey: buildRoleKey(facts.role) }),
          updatedAt: new Date(),
          ...(values.edition === undefined
            ? {}
            : {
                edition: values.edition === null ? null : examEditionSchema.parse(values.edition),
                ...toDateColumns({
                  edition:
                    values.edition === null
                      ? {
                          check: null,
                          citations: [],
                          dates: [],
                          noticeUrl: null,
                          questionCount: null,
                          sourceHash: null,
                          timeZone: null,
                          year: null,
                        }
                      : examEditionSchema.parse(values.edition),
                }),
              }),
          ...(values.topicFrequency === undefined
            ? {}
            : {
                topicFrequency:
                  values.topicFrequency === null
                    ? null
                    : topicFrequencySchema.parse(values.topicFrequency),
              }),
          ...(values.structure === undefined
            ? {}
            : { structure: examStructureSchema.parse(values.structure) }),
        })
        .where(eq(tables.examBlueprints.id, id))
        .returning(),
    );

    if (values.structure !== undefined) {
      await renamePublishedSubjects(tx, {
        after: toExamText(updated),
        before: toExamText(before),
        examBlueprintId: id,
        language: updated.language,
      });

      await refreshBlueprintWritingSkills({ blueprint: updated, tx });
    }

    return updated;
  },
});

const cutoffFields = {
  edition: text.nullable(),
  maxScore: z.number().positive().nullable(),
  quota: text.nullable(),
  score: z.number().nonnegative().nullable(),
  sourceTitle: text.nullable(),
  sourceUrl: webUrlSchema.nullable(),
  status: z.enum(["found", "unknown"]),
};

export const cutoffSet = sharedRowHandler({
  fields: cutoffFields,
  load: async (db, id, scope) => {
    const row = await db.query.targetCutoffs.findFirst({
      where: { id },
      with: { examBlueprint: { columns: { ownerId: true, visibility: true } } },
    });

    return (
      row && {
        problem: privateProblem(scope, row.examBlueprint),
        row: {
          edition: row.edition,
          maxScore: row.maxScore,
          quota: row.quota,
          score: row.score,
          sourceTitle: row.sourceTitle,
          sourceUrl: row.sourceUrl,
          status: row.status,
        },
        unit: { id: row.examBlueprintId, kind: "examBlueprint" },
      }
    );
  },
  model: "TargetCutoff",
  rules:
    "Public blueprint with no owner. Found cutoffs need a score, scale and source; goal snapshots already saved keep their copy.",
  table: "target_cutoffs",
  validate: (_row, next) => {
    if (
      next.status === "found" &&
      (typeof next.score !== "number" ||
        typeof next.maxScore !== "number" ||
        next.score > next.maxScore ||
        !next.sourceUrl)
    ) {
      return "A found cutoff needs a score within its scale and a source URL.";
    }

    return next.status === "unknown" && (next.score !== null || next.maxScore !== null)
      ? "An unknown cutoff has no score or scale."
      : null;
  },
  write: (tx, id, values) =>
    tx
      .update(tables.targetCutoffs)
      .set(z.object(cutoffFields).partial().parse(values))
      .where(eq(tables.targetCutoffs.id, id))
      .returning()
      .then(foundRow),
});

const weightsFields = {
  edition: text.nullable(),
  sourceTitle: text.nullable(),
  sourceUrl: webUrlSchema.nullable(),
  status: z.enum(["found", "unknown"]),
  subjects: courseWeightSubjectsSchema,
};
export const weightsSet = sharedRowHandler({
  fields: weightsFields,
  load: async (db, id, scope) => {
    const row = await db.query.examCourseWeights.findFirst({
      where: { id },
      with: { examBlueprint: { columns: { ownerId: true, visibility: true } } },
    });

    return (
      row && {
        problem: privateProblem(scope, row.examBlueprint),
        row: {
          edition: row.edition,
          sourceTitle: row.sourceTitle,
          sourceUrl: row.sourceUrl,
          status: row.status,
          subjects: toJson(row.subjects),
        },
        unit: { id: row.examBlueprintId, kind: "examBlueprint" },
      }
    );
  },
  model: "ExamCourseWeights",
  rules:
    "Public blueprint with no owner. Positive subject weights with a source. Existing goals and plans keep their saved weights; future research reads the fix.",
  table: "exam_course_weights",
  validate: (_row, next) => {
    const subjects = courseWeightSubjectsSchema.parse(next.subjects);

    if (
      next.status === "found" &&
      (!next.sourceUrl ||
        subjects.length === 0 ||
        new Set(subjects.map((subject) => subject.name)).size !== subjects.length)
    ) {
      return "Found weights need distinct subjects and a source.";
    }

    return next.status === "unknown" && subjects.length > 0
      ? "Unknown weights have no subjects."
      : null;
  },
  write: (tx, id, values) =>
    tx
      .update(tables.examCourseWeights)
      .set(z.object(weightsFields).partial().parse(values))
      .where(eq(tables.examCourseWeights.id, id))
      .returning()
      .then(foundRow),
});
