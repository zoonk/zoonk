import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { listExpectedStudents } from "../attendance/expected-students";
import { toDate } from "../day/day-date";
import { toInstant } from "../day/school-time";
import { whySchema } from "../marks/close-again";
import { isInClosedTerm } from "../marks/settle-test";
import { fitsCard } from "../room/room-set";
import { assignmentContentSchemas } from "../work/assignment-content";
import { readClassToGive } from "../work/given-to";
import { makeVersion } from "../work/make-version";
import { toJson } from "../work/to-json";
import { oweTries } from "./count-try";
import { type TestContent, holdDraftTest } from "./hold-test";
import { pickShort } from "./pick-test";
import { MOST_WITH_CARDS, SHORT_VERSION, type TestRules, dealSheets, picksItself } from "./test-rules";

const LETTERS = ["A", "B", "C", "D"] as const;
const DAY_STARTS = "00:00";
const DAY_ENDS = "23:59";

const timeSchema = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/u);

const whenSchema = z
  .strictObject({ day: z.iso.date(), ends: timeSchema.nullable(), starts: timeSchema.nullable() })
  .refine(({ ends, starts }) => !ends || !starts || starts < ends, "It ends after it starts");

/** Every version this test needs, saved with its questions: a printed sheet reads the same letters for good. */
function makeVersions({
  assignmentId,
  questions,
  rules: { fit, versions },
}: {
  assignmentId: string;
  questions: TestContent["questions"];
  rules: TestRules;
}): TestContent["versions"] {
  const letters: string[] = LETTERS.slice(0, versions);
  const hasShort = Object.values(fit).some(({ isShort }) => isShort);

  return Object.fromEntries<TestContent["versions"][string]>(
    [...letters, ...(hasShort ? [SHORT_VERSION] : [])].map((letter) => [
      letter,
      makeVersion({
        assignmentId,
        letter,
        questions: letter === SHORT_VERSION ? pickShort(questions) : questions,
      }),
    ]),
  );
}

/** A card has four sides, and a room is asked only so many questions at once. */
function isForCards(questions: TestContent["questions"]): boolean {
  return questions.length <= MOST_WITH_CARDS && questions.every((question) => fitsCard(question));
}

async function listWhoGets({
  classId,
  day,
  db,
  school,
}: {
  classId: string;
  day: string;
  db: SchoolsDb;
  school: Parameters<typeof listExpectedStudents>[0]["school"];
}) {
  const students = await listExpectedStudents({
    classId,
    day: toDate(day),
    db,
    expected: null,
    school,
  });

  return students.map(({ enrollmentId }) => enrollmentId);
}

/**
 * Gives a test to its class. From here on its questions, its versions and whose sheet is whose never change,
 * so what's printed today reads the same next month.
 */
export const giveTest = defineSchoolChange({
  alsoChanges: ["learning"],
  area: "work",
  input: z.strictObject({
    assignmentId: uuidSchema(),
    /** Null for any day, such as paper a teacher hands out when it suits them. */
    when: whenSchema.nullable(),
  }),
  name: "giveTest",
  output: z.object({}),
  run: async ({ actor, db, now, school, target }, { assignmentId, when }) => {
    const { content, row, rules } = await holdDraftTest(db, assignmentId);
    const classId = target.classId ?? "";
    const { today } = await readClassToGive({ classId, db, now, school });

    if (when && when.day < today) {
      return refuse("dayPassed");
    }

    const { questions } = content;

    if (questions.length === 0) {
      return refuse("noQuestions");
    }

    if (rules.way === "cards" && !isForCards(questions)) {
      return refuse("notForCards");
    }

    const enrollmentIds = await listWhoGets({ classId, day: today, db, school });

    if (enrollmentIds.length === 0) {
      return refuse("nobody");
    }

    const inClass = new Set(enrollmentIds);
    const mayBeShort = !picksItself(rules);

    const fit = Object.fromEntries(
      Object.entries(rules.fit)
        .filter(([id]) => inClass.has(id))
        .map(([id, { isLarge, isShort }]) => [id, { isLarge, isShort: isShort && mayBeShort }]),
    );

    const versions = makeVersions({ assignmentId, questions, rules: { ...rules, fit } });
    const sheets = dealSheets({ enrollmentIds, fit, versions: Object.keys(versions) });
    const { timeZone } = school;

    await db.assignment.update({
      data: {
        content: toJson(assignmentContentSchemas.test.parse({ questions, versions })),
        dueAt: when && toInstant({ day: when.day, time: when.ends ?? DAY_ENDS, timeZone }),
        givenById: actor.personId,
        opensAt: when && toInstant({ day: when.day, time: when.starts ?? DAY_STARTS, timeZone }),
        rules: toJson({ ...rules, fit, sheets } satisfies TestRules),
      },
      where: { id: assignmentId },
    });

    return {
      after: { day: when?.day ?? null, questions: questions.length, title: row.title },
      before: null,
      output: {},
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});

/** Lets a class, or one student, go on for longer: a fire drill, a line that dropped, an arm in a cast. */
export const giveMoreTime = defineSchoolChange({
  alsoChanges: ["learning", "marks"],
  area: "work",
  input: z.strictObject({
    assignmentId: uuidSchema(),
    /** Null for everyone. */
    enrollmentId: uuidSchema().nullable(),
    minutes: z.int().min(1).max(60),
    /** Only for a test that's in a closed term, whose mark is worked out again once the time is over. */
    why: whySchema.optional(),
  }),
  name: "giveMoreTime",
  needsSecondStep: ({ why }) => why !== undefined,
  output: z.object({ works: z.int() }),
  run: async ({ db, may, now }, { assignmentId, enrollmentId, minutes, why }) => {
    await db.$queryRaw`SELECT id FROM assignments WHERE id = ${assignmentId}::uuid FOR UPDATE`;
    const isClosed = await isInClosedTerm(db, assignmentId);

    if (isClosed && !may("see", "results")) {
      return refuse("someoneAbove");
    }

    if (isClosed && !why) {
      return refuse("whyNeeded");
    }

    // Only their latest try, and from now for someone whose time already ran out. Whoever handed it in is done,
    // unless the teacher names them. Their page is as good as seen now, or the time since would be given back
    // on top.
    const works = await db.$queryRaw<{ endsAt: Date; id: string }[]>`
      UPDATE works SET state = 'started', finished_at = NULL,
        ends_at = GREATEST(ends_at, ${now}::timestamp) + make_interval(mins => ${minutes}::int),
        place = CASE WHEN ends_at < ${now}::timestamp
          THEN COALESCE(place, '{}'::jsonb) || jsonb_build_object('seenAt', ${now.toISOString()}::text)
          ELSE place END
      WHERE assignment_id = ${assignmentId}::uuid AND ends_at IS NOT NULL
        AND (enrollment_id = ${enrollmentId}::uuid OR (${enrollmentId}::uuid IS NULL
          AND (state = 'started' OR finished_at >= ends_at)))
        AND NOT EXISTS (SELECT 1 FROM works later WHERE later.assignment_id = works.assignment_id
          AND later.enrollment_id = works.enrollment_id AND later.try > works.try)
      RETURNING id, ends_at AS "endsAt"`;

    // One student's time is theirs alone. Everyone's moves when it closes, as far as they all got.
    if (enrollmentId === null) {
      await db.$executeRaw`
        UPDATE assignments SET due_at = GREATEST(due_at, LEAST(
          (SELECT max(ends_at) FROM works WHERE assignment_id = ${assignmentId}::uuid),
          GREATEST(due_at, ${now}::timestamp) + make_interval(mins => ${minutes}::int)))
        WHERE id = ${assignmentId}::uuid AND due_at IS NOT NULL`;
    }

    if (isClosed) {
      await oweTries(db, works);
    }

    return {
      after: { enrollmentId, minutes, ...(why && { why }) },
      before: why ? {} : null,
      output: { works: works.length },
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
