import "server-only";
import { foundRow, jsonAt, matching, sql, tables } from "@zoonk/db";
import { addIsoDays, parseIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { inClassOn } from "../attendance/expected-students";
import { yearRulesSchema } from "../places/year-schema";
import { tallyRoom } from "../room/tally-room";
import { getWeekStart, pickGoal, toShare } from "./goal-rules";

/** A test is about each student, so it never counts for the class. */
const COUNTED = ["lesson", "practice", "quickCheck"] as const;
const WEEKS_BEFORE = 4;
/** In a class of two, a meter that moved would say who moved it. */
const FEWEST = 5;

export const classGoalSchema = z
  .object({
    /** How far the class is this week, from 0 to 1, in steps. No number of anybody's leaves with it. */
    share: z.number().min(0).max(1),
  })
  .meta({ id: "ClassGoal" });

export type ClassGoal = z.output<typeof classGoalSchema>;

/** The right answers of each week from its start on, whoever gave them: in one pass, since Today asks for it. */
async function countAnswers({
  classId,
  db,
  starts,
}: {
  classId: string;
  db: SchoolsDb;
  /** Each week's first moment, the earliest first. */
  starts: readonly Date[];
}): Promise<number[]> {
  const moments = starts.map((start) => start.toISOString());

  const rows = (
    await db.execute<{ count: number; week: number }>(sql`
    SELECT width_bucket(answer.answered_at, ${sql.param(moments)}::timestamp[]) AS week, count(*)::int AS count
    FROM work_answers AS answer
    JOIN assignments AS given ON given.id = answer.assignment_id
    WHERE given.class_id = ${classId}::uuid
      AND given.kind::text = ANY(${sql.param([...COUNTED])})
      AND answer.verdict = 'right'
      AND answer.answered_at >= ${moments[0]}::timestamp
    GROUP BY 1`)
  ).rows;

  // PostgreSQL's first bucket is 1.
  return starts.map((_, index) => rows.find(({ week }) => week === index + 1)?.count ?? 0);
}

/** Hands a teacher counted, which are nobody's answers and the whole class's. */
async function listHands({ classId, db, from }: { classId: string; db: SchoolsDb; from: Date }) {
  const rooms = await db.query.assignments.findMany({
    columns: { content: true, createdAt: true, rules: true },
    where: {
      NOT: { RAW: (row) => jsonAt(row.rules, ["hands"]).eq({}) },
      classId,
      createdAt: { gte: from },
      kind: "quickCheck",
    },
  });

  return rooms.map(({ createdAt, ...room }) => ({
    at: createdAt,
    right: tallyRoom({ answers: [], room }).reduce((sum, { right }) => sum + right, 0),
  }));
}

/**
 * What a class does together this week: its right answers, in lessons, practice and the room. It starts by
 * itself and goes by the weeks before, so no row keeps it. Null when the class has nothing this week.
 */
export async function readClassGoal({
  classId,
  db,
  now,
  timeZone,
}: {
  classId: string;
  db: SchoolsDb;
  now: Date;
  timeZone: string;
}): Promise<ClassGoal | null> {
  const day = getSchoolDay({ now, timeZone });

  const students = await db.$count(
    tables.enrollments,
    matching.enrollments(inClassOn({ classId, day })),
  );

  if (students < FEWEST) {
    return null;
  }

  const { year } = foundRow(
    await db.query.schoolClasses.findFirst({
      columns: {},
      where: { id: classId },
      with: { year: { columns: { rules: true } } },
    }),
  );

  const start = getWeekStart({ day: toIsoDay(day), week: yearRulesSchema.parse(year.rules).week });

  const starts = Array.from({ length: WEEKS_BEFORE + 1 }, (_, week) =>
    getStartOfLocalDay({
      localDate: parseIsoDay(
        addIsoDays({ day: start, days: (week - WEEKS_BEFORE) * DAYS_PER_WEEK }),
      ),
      timeZone,
    }),
  );

  const [first = day] = starts;
  const thisWeek = starts.at(-1) ?? day;
  const answers = await countAnswers({ classId, db, starts });
  const hands = await listHands({ classId, db, from: first });

  const before = answers.map((right, week) =>
    hands
      .filter(({ at }) => starts.findLastIndex((from) => at >= from) === week)
      .reduce((sum, room) => sum + room.right, right),
  );

  const count = before.pop() ?? 0;

  const hasWork =
    count > 0 ||
    (await db.$count(
      tables.assignments,
      matching.assignments({ classId, createdAt: { gte: thisWeek }, kind: { in: [...COUNTED] } }),
    )) > 0;

  return hasWork ? { share: toShare({ count, goal: pickGoal({ before, students }) }) } : null;
}

/** The class's goal of the week, for its students and whoever teaches it. */
export const seeClassGoal = defineSchoolRead({
  area: "learning",
  audiences: ["staff", "student"],
  input: z.strictObject({ classId: uuidSchema() }),
  isOnPhone: true,
  name: "seeClassGoal",
  output: classGoalSchema.nullable(),
  run: ({ db, now, school: { timeZone } }, { classId }) =>
    readClassGoal({ classId, db, now, timeZone }),
  target: ({ classId }) => ({ class: classId }),
});
