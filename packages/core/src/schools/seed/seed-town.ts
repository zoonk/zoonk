import "server-only";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { db as library, tables } from "@zoonk/db";
import { addIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { normalizeString } from "@zoonk/utils/string";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { workInSchool } from "../access/work-in-school";
import { oweAllTallies, tallyResults } from "../results/tally-results";
import { FIRST_VERSION, type GivenQuestion } from "../work/assignment-content";
import { makeVersion } from "../work/make-version";
import { toJson } from "../work/to-json";
import { linkToCodes } from "./link-codes";
import { answerPractice } from "./seed-class-work";
import {
  type SeededClass,
  type SeededName,
  seededClassId,
  seededId,
  seededPersonId,
  seededSubjectId,
} from "./seeded-ids";
import { type SeededSchool } from "./write-school";

const FILE = resolve(import.meta.dirname, "../../../fixtures/school-units/town-tests.json");
const HAND_WRITTEN = { model: "zoonk/hand-written", promptVersion: "seed-v2", runId: "seed-v2" };
const SUBJECTS = ["math", "portuguese", "science"] as const;
const GRADES = ["5", "6", "7"] as const;

const questionsSchema = z.array(
  z.strictObject({
    /** What the official curriculum calls the skill. */
    code: z.string(),
    question: z.string(),
    right: z.string(),
    skill: z.string(),
    subject: z.enum(SUBJECTS),
    wrong: z.array(z.string()).length(2),
  }),
);

type Written = z.output<typeof questionsSchema>[number];

const toId = (...parts: string[]) => seededId("town-tests", ...parts);

const GIVEN =
  "Alice Bento Caio Dalva Enzo Flora Gael Heitor Iara Joana Kauã Lia Mateus Noemi Olívia Pietro Raí Selma Téo Yasmin".split(
    " ",
  );

const FAMILY = "Amorim Brandão Cardoso Duarte Esteves Farias Guedes Horta Leal Macedo Nobre".split(
  " ",
);

/** One class for each grade, each of another size. */
export function listTownClasses(key: string, sizes: readonly number[]): SeededClass[] {
  return GRADES.flatMap((grade, place) => {
    const size = sizes[place] ?? 0;
    const start = place * GIVEN.length + key.length;

    const students = Array.from({ length: size }, (_, index): SeededName => [
      GIVEN[(start + index) % GIVEN.length] ?? "",
      FAMILY[(start + index * 2 + place) % FAMILY.length] ?? "",
    ]);

    return size > 0 ? [{ grade, name: `${grade}º A`, students, subjects: SUBJECTS }] : [];
  });
}

async function writeSkills(written: readonly Written[]): Promise<void> {
  const skills = [...new Set(written.map(({ skill }) => skill))];

  await library
    .insert(tables.skills)
    .values(
      skills.map((name) => ({
        ...HAND_WRITTEN,
        description: name,
        generatedAt: new Date(),
        id: toId("skill", name),
        identityKey: toId("skill", name),
        language: "pt",
        level: "beginner" as const,
        name,
        normalizedName: normalizeString(name),
      })),
    )
    .onConflictDoNothing();

  await linkToCodes(written.map(({ code, skill }) => ({ code, skillId: toId("skill", skill) })));
}

/** A round's own copy of each, which carries the id of the first one that asked it. */
function toQuestions({
  grade,
  round,
  subject,
  written,
}: {
  grade: string;
  round: string;
  subject: string;
  written: readonly Written[];
}): GivenQuestion[] {
  return written
    .filter((one) => one.subject === subject)
    .map(({ question, right, skill, wrong }, index) => ({
      citation: null,
      content: {
        context: null,
        fixedOrder: false,
        image: null,
        // The right one isn't always the first.
        options: wrong
          .toSpliced(index % (wrong.length + 1), 0, right)
          .map((text) => ({ isCorrect: text === right, misconception: null, reason: "", text })),
        question,
        select: 1,
        visual: null,
      },
      format: "multipleChoice" as const,
      id: toId(round, grade, subject, question),
      itemId: null,
      language: "pt",
      originalId: toId(EARLIER.key, grade, subject, question),
      picture: null,
      points: 1,
      set: null,
      skillId: toId("skill", skill),
    }));
}

const EARLIER = { daysAgo: 160, key: "earlier", title: "Prova do 1º semestre" };
const LATEST = { daysAgo: 12, key: "latest", title: "Prova do 2º semestre" };
/** Ordinary work, in the last months and in the ones before. */
const EVERY_DAY = [
  { daysAgo: 25, key: "lately" },
  { daysAgo: 115, key: "before" },
];

const DAYS_OPEN = 9;

/** The last day of a round and its first, as days of the town's own clock. */
function toWindow({ daysAgo }: { daysAgo: number }, timeZone: string) {
  const now = new Date(Date.now() - daysAgo * MS_PER_DAY);
  const lastDay = getIsoDay({ now, timeZone });
  return { firstDay: addIsoDays({ day: lastDay, days: -DAYS_OPEN }), lastDay };
}

function toContent(assignmentId: string, questions: readonly GivenQuestion[]) {
  const letter = FIRST_VERSION;
  const versions = { [letter]: makeVersion({ assignmentId, letter, questions }) };
  return toJson({ questions, versions });
}

async function writeRounds(town: SeededSchool, written: readonly Written[]): Promise<void> {
  await workInSchool(seededId(town.key, "school"), async ({ db, school: { timeZone } }) => {
    for (const round of [EARLIER, LATEST]) {
      const { firstDay, lastDay } = toWindow(round, timeZone);
      const roundId = toId("round", round.key);

      // oxlint-disable-next-line no-await-in-loop -- The later one names the earlier.
      await db
        .insert(tables.testRounds)
        .values({
          beforeId: round === LATEST ? toId("round", EARLIER.key) : null,
          firstDay: new Date(firstDay),
          givenAt: new Date(firstDay),
          id: roundId,
          lastDay: new Date(lastDay),
          title: round.title,
        })
        .onConflictDoNothing();

      const tests = GRADES.flatMap((grade) =>
        SUBJECTS.map((subject) => {
          const id = toId("test", round.key, grade, subject);
          const questions = toQuestions({ grade, round: round.key, subject, written });
          const content = toContent(id, questions);
          return { content, gradeKey: grade, id, roundId, subjectKey: subject };
        }),
      );

      // oxlint-disable-next-line no-await-in-loop -- As above.
      await db.insert(tables.roundTests).values(tests).onConflictDoNothing();
    }
  });
}

const PERCENT = 100;
const MIDDLE = 58;
const SPREAD = 34;

/** A number from 0 to 99 that's always the same for the same words. */
const pick = (...parts: string[]) => Number.parseInt(seededId(...parts).slice(0, 6), 16) % PERCENT;

/** Each school, grade and skill has its own share of right answers, and most know a little more than before. */
function knows({
  daysAgo,
  kind,
  question,
  student,
  where,
}: {
  daysAgo: number;
  kind: "practice" | "test";
  question: GivenQuestion;
  student: number;
  where: readonly [school: string, grade: string, subject: string];
}): boolean {
  const [school, grade, subject] = where;
  const ofSchool = pick(school, grade, subject) / PERCENT;
  const ofSkill = pick(grade, question.skillId ?? "") / PERCENT;
  const moved = (pick(school, question.skillId ?? "", "moved") - 35) / 4;

  const share =
    MIDDLE + ((ofSchool + ofSkill) / 2 - 0.4) * 2 * SPREAD + (daysAgo < 100 ? moved : 0);

  return pick(school, grade, String(student), kind, question.originalId ?? "") < share;
}

type Giving = {
  className: string;
  db: SchoolsDb;
  grade: string;
  key: string;
  subject: string;
  students: readonly SeededName[];
  teacher: SeededName;
  timeZone: string;
};

async function giveOne(
  { className, db, grade, key, students, subject, teacher, timeZone }: Giving,
  {
    daysAgo,
    questions,
    round,
    title,
    what,
  }: {
    daysAgo: number;
    questions: readonly GivenQuestion[];
    round: typeof EARLIER | null;
    title: string;
    what: string;
  },
): Promise<void> {
  const assignmentId = seededId(key, "town", className, subject, what);
  const classId = seededClassId(key, className);
  const givenAt = new Date(Date.now() - daysAgo * MS_PER_DAY);
  const teacherId = seededPersonId(key, teacher);
  const kind = round ? "test" : "practice";

  await db
    .insert(tables.assignments)
    .values({
      classId,
      classSubjectId: seededSubjectId(key, { name: className, subject }),
      content: toContent(assignmentId, questions),
      createdAt: givenAt,
      givenById: teacherId,
      id: assignmentId,
      kind,
      ...(round && {
        roundRevision: 0,
        roundTestId: toId("test", round.key, grade, subject),
        rules: { way: "paper", window: toWindow(round, timeZone) },
      }),
      title,
    })
    .onConflictDoNothing();

  await answerPractice({
    answeredAt: givenAt,
    assignmentId,
    classId,
    db,
    isRight: ({ question, student }) => {
      const asked = questions[question];

      return asked
        ? knows({ daysAgo, kind, question: asked, student, where: [key, grade, subject] })
        : false;
    },
    key,
    students,
    teacherId,
  });
}

async function giveToSchool(
  { classes, key, staff }: SeededSchool,
  written: readonly Written[],
): Promise<void> {
  const teacher = staff[0]?.name ?? ["", ""];

  await workInSchool(
    seededId(key, "school"),
    async ({ db, school: { timeZone } }) => {
      for (const { grade, name: className, students, subjects } of classes) {
        for (const subject of subjects) {
          const giving = { className, db, grade, key, students, subject, teacher, timeZone };
          const ask = (round: string) => toQuestions({ grade, round, subject, written });

          for (const round of [EARLIER, LATEST]) {
            // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
            await giveOne(giving, {
              daysAgo: round.daysAgo,
              questions: ask(round.key),
              round,
              title: round.title,
              what: round.key,
            });
          }

          const skills = written.filter((one) => one.subject === subject).map(({ skill }) => skill);

          for (const [index, { daysAgo, key: when }] of EVERY_DAY.entries()) {
            // oxlint-disable-next-line no-await-in-loop -- As above.
            await giveOne(giving, {
              daysAgo,
              questions: ask(when),
              round: null,
              title: skills[index] ?? "",
              what: when,
            });
          }
        }
      }
    },
    { timeout: A_WHOLE_SCHOOL_MS },
  );
}

const A_WHOLE_SCHOOL_MS = 60_000;

/** Everything these schools did, counted as the nightly sweep counts it. */
export async function tallySeeded(schools: readonly SeededSchool[]): Promise<void> {
  const schoolIds = schools.map(({ key }) => seededId(key, "school"));
  await oweAllTallies({ now: new Date(), schoolIds });

  await Promise.all(
    schoolIds.map(async (schoolId) => {
      const owed = await workInSchool(schoolId, ({ db }) =>
        db.query.schoolDues.findMany({ columns: { rowId: true }, where: { kind: "tallyResults" } }),
      );

      await tallyResults({ rowIds: (owed ?? []).map(({ rowId }) => rowId), schoolId });
    }),
  );
}

/** A town that gave the same test twice in the year, and what its schools did with it and with ordinary work. */
export async function seedTown({
  schools,
  town,
}: {
  schools: readonly SeededSchool[];
  town: SeededSchool;
}): Promise<void> {
  const written = questionsSchema.parse(JSON.parse(await readFile(FILE, "utf8")));
  await writeSkills(written);
  await writeRounds(town, written);
  await Promise.all(schools.map((school) => giveToSchool(school, written)));
}
