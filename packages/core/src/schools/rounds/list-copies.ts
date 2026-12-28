import { type Assignment, sql, type tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { readTestRules } from "../tests/test-rules";

const wrongKeySchema = z.object({
  at: z.string(),
  questionId: z.string(),
  right: z.int().nullable(),
});

const copiesSchema = z.object({
  copies: z.array(
    z.object({
      assignmentId: z.string(),
      classId: z.string(),
      /** Its teacher picked how and when. */
      isGiven: z.boolean(),
      isIn: z.boolean(),
      roundTestId: z.string(),
      /** The questions its teacher says have a wrong key, with the choice they say is right. */
      saysWrong: z.array(wrongKeySchema),
      schoolId: z.string(),
    }),
  ),
});

export type RoundCopies = z.output<typeof copiesSchema>["copies"];

/** How many of a class's students are done with its copy, of how many it's for. Never who, or how they did. */
export const COPY_COUNTS = {
  done: ({ id }: Pick<typeof tables.assignments, "id">, { now }: { now: Date }) =>
    sql<number>`(SELECT count(DISTINCT work.enrollment_id)::int FROM works work
      WHERE work.assignment_id = ${id}
        AND (work.state <> 'started' OR work.ends_at < ${now}::timestamp))`,
  of: ({ classId, gradeKey }: Pick<typeof tables.assignments, "classId" | "gradeKey">) =>
    sql<number>`(SELECT count(*)::int FROM enrollments place
      WHERE place.class_id = ${classId} AND place.grade_key = ${gradeKey} AND place.ends_on IS NULL)`,
};

/** Most of a class's are in, as its own page says it. Whoever is away never holds a class back. */
export const isCopyIn = ({ done, of }: { done: number; of: number }) => done > 0 && done >= of / 2;

/** Where every class is with its copy of a test many classes take: started and finished, and nothing of a result. */
export const listRoundCopies = defineSchoolList({
  area: "rounds",
  from: () => "everySchool",
  input: z.strictObject({ roundId: uuidSchema() }),
  name: "listRoundCopies",
  output: copiesSchema,
  run: async ({ now, reach }, { roundId }) => {
    const rows = await reach.assignments.findMany({
      columns: {
        classId: true,
        givenById: true,
        id: true,
        roundTestId: true,
        rules: true,
        schoolId: true,
      },
      extras: { done: (row) => COPY_COUNTS.done(row, { now }), of: COPY_COUNTS.of },
      where: {
        RAW: ({ rules }) => sql`${rules} #>> '{round,roundId}' = ${roundId}::text`,
        roundTestId: { isNotNull: true },
      },
    });

    return {
      copies: rows.map((row: Pick<Assignment, "rules"> & (typeof rows)[number]) => ({
        assignmentId: row.id,
        classId: row.classId,
        isGiven: row.givenById !== null,
        isIn: isCopyIn(row),
        roundTestId: row.roundTestId ?? "",
        saysWrong: readTestRules(row.rules).round?.saysWrong ?? [],
        schoolId: row.schoolId,
      })),
    };
  },
});
