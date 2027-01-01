import "server-only";
import { randomUUID } from "node:crypto";
import { type Work, eq, foundRow, tables } from "@zoonk/db";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { mayUseAi } from "../ai/may-use-ai";
import { toInstant } from "../day/school-time";
import { localizedSchema } from "../places/place-schema";
import { oweTallies } from "../results/owe-tallies";
import { type AssignmentContent, readAssignmentContent } from "../work/assignment-content";
import { toSchoolDay } from "../work/given-rows";
import { holdWork } from "../work/hold-work";
import { openTry } from "../work/open-try";
import { findSelfInClass } from "../work/student-in-class";
import { toJson } from "../work/to-json";
import { findLatestTry, isWorkDone } from "../work/work-decision";
import { listTextWords } from "./follow-reading";
import { readPlace, readReading, readSentMs, scoreReading, startPlace } from "./reading-place";

const STUDENT = ["student"] as const;
/** Beginning again is free, up to a few times the longest any of these texts could take in one day. */
const MOST_MINUTES_A_DAY = 20;
/** Bars on a phone, one a month. */
const MOST_MONTHS = 6;
const MONTH_LENGTH = "2026-12".length;
const MOST_HARD_WORDS = 6;

const readingSchema = z.object({
  author: z.string().nullable(),
  /** Off when the school or the family said so, and then they read it to their teacher. */
  canListen: z.boolean(),
  isDone: z.boolean(),
  isYearOpen: z.boolean(),
  language: z.string(),
  languages: z.array(z.string()),
  /** Their own readings, the last of each month. Never anybody else's. */
  months: z.array(z.object({ month: z.string(), pace: z.int() })),
  /** What came of the last one. Without a pace when it couldn't be heard well enough to say. */
  result: z.object({ hardWords: z.array(z.string()), pace: z.int().nullable() }).nullable(),
  subjectName: localizedSchema,
  text: z.string(),
  /** By the school's calendar, such as 2026-12. */
  thisMonth: z.string(),
  title: z.string(),
});

export type ReadAloud = z.output<typeof readingSchema>;

/** The words to say again, each once, as they're written but for what stands around them. */
export function listHardWords({ missed, text }: { missed: readonly number[]; text: string }) {
  const words = listTextWords(text);

  const hard = missed.flatMap(
    (index) => words[index]?.text.replaceAll(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "") ?? [],
  );

  return [...new Map(hard.map((word) => [word.toLowerCase(), word])).values()];
}

function toMonth(date: Date, timeZone: string): string {
  return toSchoolDay(date, timeZone).slice(0, MONTH_LENGTH);
}

function listMonths({ timeZone, works }: { timeZone: string; works: readonly Work[] }) {
  const byMonth = new Map(
    works.flatMap((work) => {
      const reading = readReading(work);

      return reading?.isSure && work.finishedAt
        ? [[toMonth(work.finishedAt, timeZone), reading.pace] as const]
        : [];
    }),
  );

  return [...byMonth].map(([month, pace]) => ({ month, pace })).slice(-MOST_MONTHS);
}

async function readText(db: SchoolsDb, assignmentId: string) {
  const { classSubject, content, kind } = foundRow(
    await db.query.assignments.findFirst({
      where: { id: assignmentId },
      with: { classSubject: { columns: { subjectKey: true } } },
    }),
  );

  return kind === "readAloud"
    ? { ...readAssignmentContent({ content, kind }), subjectKey: classSubject.subjectKey }
    : null;
}

/** A text to read aloud, and how they read before. */
export const seeReadAloud = defineSchoolRead({
  area: "learning",
  audiences: STUDENT,
  input: z.strictObject({ assignmentId: uuidSchema() }),
  isOnPhone: true,
  name: "seeReadAloud",
  needsLessons: true,
  output: readingSchema.nullable(),
  run: async (given, { assignmentId }) => {
    const { actor, db, now, school } = given;
    const { personId } = actor;
    const found = await findSelfInClass(given);
    const read = await readText(db, assignmentId);

    if (!found || !read) {
      return null;
    }

    const { rules, student } = found;
    const { subjectKey, ...text } = read;

    const works = await db.query.works.findMany({
      orderBy: { finishedAt: "asc" },
      where: { assignment: { kind: "readAloud" }, finishedAt: { isNotNull: true }, personId },
    });

    const tries = works.filter((work) => work.assignmentId === assignmentId);
    const latest = findLatestTry(tries);
    const reading = latest && readReading(latest);

    return {
      ...text,
      canListen: await mayUseAi({ db, enrollmentId: student.id, now, school, tool: "readAloud" }),
      isDone: isWorkDone(tries),
      isYearOpen: found.isYearOpen,
      languages: rules.languages,
      months: listMonths({ timeZone: school.timeZone, works }),
      result: reading && {
        hardWords: listHardWords({ missed: reading.missed, text: text.text }).slice(
          0,
          MOST_HARD_WORDS,
        ),
        pace: reading.isSure ? reading.pace : null,
      },
      subjectName: rules.subjects.find(({ key }) => key === subjectKey)?.name ?? { en: subjectKey },
      thisMonth: toMonth(now, school.timeZone),
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});

/** One beginning of a reading: its work, and an id no other beginning has. */
const ownReading = z.object({ attemptId: uuidSchema(), workId: uuidSchema() });

/** Begins, or begins again from the first word. */
export const startReading = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  input: z.strictObject({ assignmentId: uuidSchema() }),
  isOnPhone: true,
  isOwnWork: true,
  name: "startReading",
  needsLessons: true,
  output: ownReading,
  run: async (given, { assignmentId }) => {
    const { actor, db, now, school } = given;
    const { personId } = actor;
    const found = await findSelfInClass(given);

    if (!found || !(await readText(db, assignmentId))) {
      return refuse("notForYou");
    }

    if (!found.isYearOpen) {
      return refuse("yearClosed");
    }

    const id = await openTry({ assignmentId, db, now, student: found.student });
    const held = await holdWork(db, id);
    const today = toSchoolDay(now, school.timeZone);

    const readToday = await db.query.works.findMany({
      columns: { firstRead: true, place: true },
      where: {
        assignment: { kind: "readAloud" },
        personId,
        updatedAt: { gte: toInstant({ day: today, time: "00:00", timeZone: school.timeZone }) },
      },
    });

    const heardMs = readToday.reduce((sum, work) => sum + readSentMs(work), 0);

    // It refuses the next start and never cuts one short.
    if (heardMs > MOST_MINUTES_A_DAY * MS_PER_MINUTE) {
      return refuse("enoughForToday");
    }

    const sentMs = held ? readSentMs(held.work) : 0;
    const attemptId = randomUUID();

    foundRow(
      await db
        .update(tables.works)
        .set({ firstRead: null, place: toJson(startPlace({ attemptId, sentMs })) })
        .where(eq(tables.works.id, id))
        .returning({ id: tables.works.id }),
    );

    return { after: {}, before: null, output: { attemptId, workId: id } };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});

/** What the listening needs, once it's known whose reading this is. */
export const seeReadingPlace = defineSchoolRead({
  area: "learning",
  audiences: STUDENT,
  input: z.strictObject({ workId: uuidSchema() }),
  name: "seeReadingPlace",
  needsLessons: true,
  output: z.object({ language: z.string(), schoolId: uuidSchema(), text: z.string() }).nullable(),
  run: async ({ db, school }, { workId }) => {
    const work = foundRow(await db.query.works.findFirst({ where: { id: workId } }));
    const place = work.state === "started" ? readPlace(work) : null;
    const given = await readText(db, work.assignmentId);

    return place && given && { language: given.language, schoolId: school.id, text: given.text };
  },
  target: ({ workId }) => ({ work: workId }),
});

/** The text is over, or they stopped. What's kept is the numbers and which words to say again. */
export const finishReading = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  input: z.strictObject(ownReading.shape),
  isOnPhone: true,
  isOwnWork: true,
  name: "finishReading",
  needsLessons: true,
  output: z.object({ hardWords: z.array(z.string()), pace: z.int().nullable() }),
  run: async ({ db, now }, { attemptId, workId }) => {
    const held = await holdWork(db, workId);

    const given: AssignmentContent<"readAloud"> | null =
      held && (await readText(db, held.assignment.id));

    if (!held || !given) {
      return refuse("notForYou");
    }

    const { work } = held;
    const place = readPlace(work);
    const saved = work.state === "started" ? null : readReading(work);
    const reading = saved ?? (place?.attemptId === attemptId ? scoreReading(place) : null);

    if (!reading) {
      return refuse("notStarted");
    }

    if (!saved) {
      foundRow(
        await db
          .update(tables.works)
          .set({ finishedAt: now, firstRead: toJson(reading), place: null, state: "finished" })
          .where(eq(tables.works.id, workId))
          .returning({ id: tables.works.id }),
      );

      await oweTallies(db, { assignmentIds: [held.assignment.id] });
    }

    const { missed } = reading;

    return {
      after: {},
      before: null,
      output: {
        hardWords: listHardWords({ missed, text: given.text }).slice(0, MOST_HARD_WORDS),
        pace: reading.isSure ? reading.pace : null,
      },
    };
  },
  target: ({ workId }) => ({ work: workId }),
});
