import "server-only";
import { eq, foundRow, tables } from "@zoonk/db";
import { addIsoDays, parseIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { workInSchool } from "../access/work-in-school";
import { matchRound } from "../rounds/follow-round";
import { type RoundRules } from "../rounds/round-rules";
import { toDraftContent } from "../tests/hold-test";
import { FIRST_VERSION, type GivenQuestion } from "../work/assignment-content";
import { makeVersion } from "../work/make-version";
import { copyBankQuestions } from "../work/practice-questions";
import { toJson } from "../work/to-json";
import { readYear } from "../years/saved-year";
import { answerPractice } from "./seed-class-work";
import { type SeededName, seededClassId, seededId, seededPersonId } from "./seeded-ids";
import { type SeededSchool } from "./write-school";

/** Classes have it since a few days ago, and for a week more. */
const DAYS_SINCE = 4;
const DAYS_LEFT = 8;
const NOON = 12;

type RoundSchool = {
  /** Classes that sat it, by name. */
  done: readonly string[];
  /** Whoever gave it there. */
  givenBy: SeededName;
  school: SeededSchool;
};

export type SeededRound = {
  /** The one it started from, which asked the same. */
  before?: string;
  /** A day in the middle of it. Today, or the last weeks of a year that ended, when it's left out. */
  day?: string;
  gradeKeys: readonly string[];
  name: string;
  /** The town's, or the school's own. */
  office: SeededSchool;
  schools: readonly RoundSchool[];
  title: string;
};

async function findDay({ day, schools }: Pick<SeededRound, "day" | "schools">): Promise<string> {
  const today = day ?? toIsoDay(new Date());
  const [first] = schools;
  const key = first?.school.key ?? "";

  const ends = await workInSchool(seededId(key, "school"), async ({ db }) => {
    const { rules } = await readYear(db, seededId(key, "year"));
    return addIsoDays({ day: rules.ends, days: -DAYS_LEFT });
  });

  return ends && ends < today ? ends : today;
}

async function giveCopies(
  { done, givenBy, school: { classes, key } }: RoundSchool,
  { now, roundId }: { now: Date; roundId: string },
) {
  const schoolId = seededId(key, "school");
  await matchRound({ now, rowId: roundId, schoolId });

  await workInSchool(schoolId, async ({ db, school: { timeZone } }) => {
    for (const className of done) {
      const classId = seededClassId(key, className);

      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      const copy = await db.query.assignments.findFirst({
        where: { classId, givenById: { isNull: true }, roundTestId: { isNotNull: true } },
      });

      if (copy) {
        const { questions } = copy.content as { questions: GivenQuestion[] };
        const about = { assignmentId: copy.id, letter: FIRST_VERSION, questions };

        // oxlint-disable-next-line no-await-in-loop -- The same.
        await db
          .update(tables.assignments)
          .set({
            content: toJson({ questions, versions: { [FIRST_VERSION]: makeVersion(about) } }),
            dueAt: now,
            givenById: seededPersonId(key, givenBy),
            opensAt: now,
          })
          .where(eq(tables.assignments.id, copy.id))
          .returning({ id: tables.assignments.id })
          .then(foundRow);

        // oxlint-disable-next-line no-await-in-loop -- The same.
        await answerPractice({
          assignmentId: copy.id,
          classId,
          db,
          key,
          students: classes.find(({ name }) => name === className)?.students ?? [],
          teacherId: seededPersonId(key, givenBy),
          timeZone,
        });
      }
    }
  });
}

/** One test many classes take, some of which sat it, and one that waits for its teacher to say how. */
export async function seedRound(
  { before, gradeKeys, name, office, schools, title, ...asked }: SeededRound,
  { itemIds }: { itemIds: readonly string[] },
): Promise<void> {
  const copied = await copyBankQuestions(itemIds);
  const day = await findDay({ schools, ...asked });
  const now = new Date(parseIsoDay(day).getTime() + NOON * MS_PER_HOUR);
  const roundId = seededId(office.key, "round", name);

  await workInSchool(seededId(office.key, "school"), async ({ db }) => {
    const beforeId = before ? seededId(office.key, "round", before) : null;

    // The same question keeps its id from one round to the next.
    const questions = copied.map(({ question }) => ({
      ...question,
      id: seededId(office.key, "round question", question.itemId ?? ""),
    }));

    await db
      .insert(tables.testRounds)
      .values({
        beforeId,
        createdAt: now,
        firstDay: parseIsoDay(addIsoDays({ day, days: -DAYS_SINCE })),
        givenAt: now,
        id: roundId,
        lastDay: parseIsoDay(addIsoDays({ day, days: DAYS_LEFT })),
        revision: 1,
        title,
      })
      .onConflictDoNothing();

    await db
      .insert(tables.roundTests)
      .values(
        gradeKeys.map((gradeKey) => ({
          content: toDraftContent(questions),
          gradeKey,
          id: seededId(roundId, gradeKey),
          roundId,
          rules: toJson({ fixed: [], minutes: 45 } satisfies RoundRules),
          subjectKey: "math",
        })),
      )
      .onConflictDoNothing();
  });

  for (const one of schools) {
    // oxlint-disable-next-line no-await-in-loop -- Each school's rows open in a transaction of their own.
    await giveCopies(one, { now, roundId });
  }
}
