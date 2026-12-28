import "server-only";
import { db as database, eq, foundRow, tables } from "@zoonk/db";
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

/** Half of its days are gone, so whoever hasn't begun it is asked to. */
const DAYS_SINCE = 7;
const DAYS_LEFT = 6;
const NOON = 12;
const MOST_ASKED = 12;

type RoundSchool = {
  /** Classes that sat it, by name. */
  done: readonly string[];
  /** Whoever gave it there. */
  givenBy: SeededName;
  school: SeededSchool;
};

export type SeededRound = {
  gradeKeys: readonly string[];
  name: string;
  /** The town's, or the school's own. */
  office: SeededSchool;
  schools: readonly RoundSchool[];
  title: string;
};

/** Holidays take no test: after its schools' year ended there's nothing to give. */
async function isYearOn({ school: { key } }: RoundSchool, day: string): Promise<boolean> {
  const isOn = await workInSchool(seededId(key, "school"), async ({ db }) => {
    const { rules } = await readYear(db, seededId(key, "year"));
    return rules.starts <= day && day <= rules.ends;
  });

  return isOn ?? false;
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
        // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- What was made of it just now.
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

/** What the library asks this age in Portuguese, a question to each skill. */
async function listInPortuguese(): Promise<string[]> {
  const items = await database.query.items.findMany({
    columns: { id: true, skillId: true },
    orderBy: { id: "asc" },
    where: { format: "multipleChoice", language: "pt", stage: "youngTeens" },
  });

  return [...new Map(items.map(({ id, skillId }) => [skillId, id])).values()].slice(0, MOST_ASKED);
}

/** One test many classes take, some of which sat it, and one that waits for its teacher to say how. */
export async function seedRound(
  { gradeKeys, name, office, schools, title }: SeededRound,
  { itemIds: inEnglish }: { itemIds: readonly string[] },
): Promise<void> {
  const day = toIsoDay(new Date());
  const isOn = await Promise.all(schools.map((school) => isYearOn(school, day)));

  if (!isOn.every(Boolean)) {
    return;
  }

  const itemIds = office.place === "BR" ? await listInPortuguese() : inEnglish;
  const copied = await copyBankQuestions(itemIds);
  const now = new Date(parseIsoDay(day).getTime() + NOON * MS_PER_HOUR);
  const roundId = seededId(office.key, "round", name);

  await workInSchool(seededId(office.key, "school"), async ({ db }) => {
    const questions = copied.map(({ question }) => question);

    await db
      .insert(tables.testRounds)
      .values({
        createdAt: now,
        firstDay: parseIsoDay(addIsoDays({ day, days: -DAYS_SINCE })),
        givenAt: now,
        id: roundId,
        lastDay: parseIsoDay(addIsoDays({ day, days: DAYS_LEFT })),
        revision: 1,
        title,
      })
      .onConflictDoNothing();

    const [giver] = office.staff;

    if (giver) {
      await db
        .insert(tables.schoolHistories)
        .values({
          action: "change",
          actorId: seededPersonId(office.key, giver.name),
          actorName: giver.name.join(" "),
          actorRole: giver.role ?? "",
          after: toJson({ title }),
          area: "rounds",
          before: toJson({}),
          capability: "giveRound",
          createdAt: now,
          id: seededId(roundId, "history"),
          targetId: roundId,
        })
        .onConflictDoNothing();
    }

    await db
      .insert(tables.roundTests)
      .values(
        gradeKeys.map((gradeKey) => ({
          content: toDraftContent(questions),
          gradeKey,
          id: seededId(roundId, gradeKey),
          roundId,
          rules: toJson({ fixed: [], kept: [], minutes: 45 } satisfies RoundRules),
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
