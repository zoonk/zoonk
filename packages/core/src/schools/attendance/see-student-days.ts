import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { getSchoolDay, openOn } from "../access/school-day";
import { toDate, toDay } from "../day/day-date";
import { buildCalendar } from "../places/calendar";
import { hasClasses } from "../places/cycle";
import { localizedSchema } from "../places/place-schema";
import { yearRulesSchema } from "../places/year-schema";

const dayStates = z.enum(["ahead", "away", "here", "late", "notTaken"]);
export type DayState = z.output<typeof dayStates>;

type Mark = { meaning: string } | undefined;

/** One day from its rolls: away when every one of them says so, late when any says something else. */
function getDayState(marks: Mark[]): DayState {
  if (marks.length === 0) {
    return "notTaken";
  }

  const isAway = (mark: Mark) => mark?.meaning === "excused" || mark?.meaning === "unexcused";

  if (marks.every((mark) => isAway(mark))) {
    return "away";
  }

  return marks.some((mark) => isAway(mark) || mark?.meaning === "late") ? "late" : "here";
}

/** A student's attendance this term, day by day, from the day they joined the class. */
export const seeStudentDays = defineSchoolRead({
  area: "attendance",
  audiences: ["staff", "family"],
  input: z.strictObject({ personId: uuidSchema() }),
  name: "seeStudentDays",
  output: z.object({
    days: z.array(z.object({ date: z.iso.date(), state: dayStates })),
    languages: z.array(z.string()),
    term: localizedSchema.nullable(),
  }),
  run: async ({ db, now, school }, { personId }) => {
    const today = getSchoolDay({ now, timeZone: school.timeZone });

    const enrollment = await db.enrollment.findFirst({
      include: { schoolClass: { include: { year: true } } },
      where: { AND: openOn({ now, schools: [school] }), kind: "main", personId },
    });

    if (!enrollment) {
      return { days: [], languages: [], term: null };
    }

    const { classId, gradeKey, id: enrollmentId, schoolClass, startsOn } = enrollment;
    const rules = yearRulesSchema.parse(schoolClass.year.rules);
    const day = toDay(today);

    const term = rules.terms.findLast(({ starts }) => starts <= day) ?? rules.terms[0] ?? null;

    if (!term) {
      return { days: [], languages: rules.languages, term: null };
    }

    const rolls = await db.attendanceRoll.findMany({
      select: { day: true, marks: { select: { meaning: true }, where: { enrollmentId } } },
      where: {
        classId,
        day: { gte: toDate(term.starts), lte: toDate(term.ends) },
        expected: { has: enrollmentId },
      },
    });

    const marksOn = Map.groupBy(
      rolls.filter(({ marks }) => marks[0]?.meaning !== "notExpected"),
      (roll) => toDay(roll.day),
    );

    const calendar = buildCalendar({ grade: gradeKey, rules });

    return {
      days: calendar
        .filter((one) => hasClasses(one) && one.term === term.key && one.date >= toDay(startsOn))
        .map(({ date }) => ({
          date,
          state:
            date > day
              ? "ahead"
              : getDayState((marksOn.get(date) ?? []).map(({ marks }) => marks[0])),
        })),
      languages: rules.languages,
      term: term.name,
    };
  },
  target: ({ personId }) => ({ person: personId }),
});
