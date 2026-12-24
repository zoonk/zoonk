import "server-only";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { inClassOn } from "../attendance/expected-students";
import { toDate, toDay } from "../day/day-date";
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

type Week = { from: Date; to: Date };

/** The right answers of one week, whoever gave them. */
async function countAnswers({
  classId,
  db,
  week: { from, to },
}: {
  classId: string;
  db: SchoolsDb;
  week: Week;
}): Promise<number> {
  return db.workAnswer.count({
    where: {
      answeredAt: { gte: from, lt: to },
      verdict: "right",
      work: { assignment: { classId, kind: { in: [...COUNTED] } } },
    },
  });
}

/** Hands a teacher counted, which are nobody's answers and the whole class's. */
async function listHands({ classId, db, from }: { classId: string; db: SchoolsDb; from: Date }) {
  const rooms = await db.assignment.findMany({
    select: { content: true, createdAt: true, rules: true },
    where: {
      NOT: { rules: { equals: {}, path: ["hands"] } },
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
  const students = await db.enrollment.count({ where: inClassOn({ classId, day }) });

  if (students < FEWEST) {
    return null;
  }

  const { year } = await db.schoolClass.findUniqueOrThrow({
    select: { year: { select: { rules: true } } },
    where: { id: classId },
  });

  const start = getWeekStart({ day: toDay(day), week: yearRulesSchema.parse(year.rules).week });

  const startOf = (weeksAgo: number) =>
    getStartOfLocalDay({
      localDate: toDate(addIsoDays({ day: start, days: -weeksAgo * DAYS_PER_WEEK })),
      timeZone,
    });

  const weeks = Array.from({ length: WEEKS_BEFORE + 1 }, (_, ago) => ({
    from: startOf(ago),
    to: startOf(ago - 1),
  }));

  const hands = await listHands({ classId, db, from: startOf(WEEKS_BEFORE) });

  const counts = await weeks.reduce<Promise<number[]>>(async (earlier, week) => {
    const done = await earlier;
    const answers = await countAnswers({ classId, db, week });

    const shown = hands
      .filter(({ at }) => at >= week.from && at < week.to)
      .reduce((sum, { right }) => sum + right, 0);

    return [...done, answers + shown];
  }, Promise.resolve([]));

  const [count = 0, ...before] = counts;

  const hasWork =
    count > 0 ||
    (await db.assignment.count({
      where: { classId, createdAt: { gte: startOf(0) }, kind: { in: [...COUNTED] } },
    })) > 0;

  return hasWork ? { share: toShare({ count, goal: pickGoal({ before, students }) }) } : null;
}

/** The class's goal of the week, for its students and whoever teaches it. */
export const seeClassGoal = defineSchoolRead({
  area: "learning",
  audiences: ["staff", "student"],
  input: z.strictObject({ classId: uuidSchema() }),
  name: "seeClassGoal",
  output: classGoalSchema.nullable(),
  run: ({ db, now, school: { timeZone } }, { classId }) =>
    readClassGoal({ classId, db, now, timeZone }),
  target: ({ classId }) => ({ class: classId }),
});
