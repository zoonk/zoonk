import "server-only";
import { type Filter, desc, sql, type tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolList } from "../access/define-school-capability";
import { toSchoolDay } from "../work/given-rows";
import { parseTest } from "./hold-test";
import { readOwnQuestion } from "./own-question";
import { type TestAsk, testSetupSchema } from "./test-asks";
import { madeFromExamSchema } from "./test-rules";

/** More than a teacher gives in two years. */
const MOST_TESTS = 200;

/**
 * Tests this very account gave, in every school it's still in. Who else teaches the class, or leads the school,
 * never finds one here. The year's first test belongs to its class, whose name it has, and one that many classes
 * take to the office that made it.
 */
function givenBy(personIds: readonly string[]) {
  return {
    RAW: (row) => sql`(${row.rules} ->> 'isFirst') IS DISTINCT FROM 'true'`,
    givenById: { in: [...personIds] },
    kind: "test",
    roundTestId: { isNull: true },
  } satisfies Filter<"assignments">;
}

/** What it asks and how many, without reading every question of every test. */
const ASKED = {
  asks: ({ content }: Pick<typeof tables.assignments, "content">) =>
    sql<string>`md5(concat(jsonb_path_query_array(${content}, '$.questions[*].itemId'),
      jsonb_path_query_array(${content}, '$.questions[*].content.question')))`,
  questions: ({ content }: Pick<typeof tables.assignments, "content">) =>
    sql<number>`jsonb_array_length(${content} -> 'questions')`,
} as const;

const copiedAskSchema = z.object({
  ask: z.custom<TestAsk>(),
  /** The exam's own code it was picked for. */
  askId: z.string().nullable(),
  /** The bank's, or written by whoever is asking. A colleague's stays at its school. */
  isTheirs: z.boolean(),
});

const ownTestSchema = z
  .object({
    /** Each time it was given, the latest first. */
    assignmentIds: z.array(z.string()),
    /** Every class that got the same questions, the latest first. */
    classes: z.array(z.object({ classSubjectId: z.string(), name: z.string() })),
    /** The day the latest class took it, or was given it when it was for any day. */
    day: z.iso.date(),
    gradeKeys: z.array(z.string()),
    questions: z.int(),
    subjectKey: z.string(),
    title: z.string(),
    today: z.iso.date(),
  })
  .meta({ id: "OwnTest" });

export type OwnTest = z.output<typeof ownTestSchema>;

/** The tests somebody gave, each once however many classes had it, the latest first. */
export const listOwnTests = defineSchoolList({
  area: "work",
  from: () => "everySchool",
  input: z.strictObject({}),
  name: "listOwnTests",
  output: z.object({ tests: z.array(ownTestSchema) }),
  run: async ({ now, personIds, reach, schools }) => {
    const zoneOf = new Map(schools.map(({ id, timeZone }) => [id, timeZone]));

    const rows = await reach.assignments.findMany({
      columns: { createdAt: true, id: true, opensAt: true, schoolId: true, title: true },
      extras: ASKED,
      limit: MOST_TESTS,
      orderBy: (row) => [desc(row.createdAt), desc(row.id)],
      where: givenBy(personIds),
      with: {
        classSubject: {
          columns: { id: true, subjectKey: true },
          with: { schoolClass: { columns: { gradeKeys: true, name: true } } },
        },
      },
    });

    const same = Map.groupBy(
      rows,
      ({ asks, classSubject }) => `${classSubject.subjectKey}:${asks}`,
    );

    return {
      tests: [...same.values()].flatMap(([latest, ...before]) => {
        if (!latest) {
          return [];
        }

        const { classSubject, createdAt, opensAt, questions, schoolId, title } = latest;
        const timeZone = zoneOf.get(schoolId) ?? "UTC";

        const classes = new Map(
          [latest, ...before].map((row) => [
            row.classSubject.id,
            row.classSubject.schoolClass.name,
          ]),
        );

        return [
          {
            assignmentIds: [latest, ...before].map(({ id }) => id),
            classes: [...classes].map(([classSubjectId, name]) => ({ classSubjectId, name })),
            day: toSchoolDay(opensAt ?? createdAt, timeZone),
            gradeKeys: classSubject.schoolClass.gradeKeys,
            questions,
            subjectKey: classSubject.subjectKey,
            title: title ?? "",
            today: toSchoolDay(now, timeZone),
          },
        ];
      }),
    };
  },
});

/**
 * One of them to make another from: its questions and how it was answered. Nothing of who took it, how they did
 * or who needed it another way comes along.
 */
export const seeTestToCopy = defineSchoolList({
  area: "work",
  from: () => "everySchool",
  input: z.strictObject({ assignmentId: uuidSchema() }),
  name: "seeTestToCopy",
  output: z.object({
    test: z
      .object({
        asks: z.array(copiedAskSchema),
        exam: madeFromExamSchema.nullable(),
        schoolId: z.string(),
        setup: testSetupSchema,
        title: z.string(),
      })
      .nullable(),
  }),
  run: async ({ personIds, reach }, { assignmentId }) => {
    const row = await reach.assignments.findFirst({
      where: { ...givenBy(personIds), id: assignmentId },
    });

    if (!row) {
      return { test: null };
    }

    const { content, rules } = parseTest(row);
    const { exam, minutes, tries, versions, way } = rules;

    return {
      test: {
        asks: content.questions.flatMap((question): z.output<typeof copiedAskSchema>[] => {
          const { askId = null, byId, itemId, language, skillId } = question;

          if (itemId) {
            return [{ ask: { itemId }, askId, isTheirs: true }];
          }

          const own = readOwnQuestion(question);
          const isTheirs = byId !== undefined && personIds.includes(byId);

          return own
            ? [{ ask: { isTheirs, language, question: own, skillId }, askId, isTheirs }]
            : [];
        }),
        exam,
        schoolId: row.schoolId,
        setup: { minutes, tries, versions, way },
        title: row.title ?? "",
      },
    };
  },
});
