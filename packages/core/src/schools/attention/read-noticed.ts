import "server-only";
import { addIsoDays } from "@zoonk/utils/calendar-day";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay, openOn } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { readAttendanceCounts } from "../attendance/count-attendance";
import { toDate, toDay } from "../day/day-date";
import { getMainGrade, makeCalendars } from "../day/read-class";
import { findScale, haveOneScale } from "../marks/book-cell";
import { closedTermSchema } from "../marks/closed-term";
import {
  type AttendanceCount,
  findAttendanceMinimum,
  getAttendanceStanding,
} from "../places/attendance";
import { hasClasses } from "../places/cycle";
import { type YearRules, yearRulesSchema } from "../places/year-schema";
import {
  FEWEST_DAYS_AWAY,
  type Rule,
  type Seen,
  type SeenDay,
  noticeAway,
  noticeFalls,
  noticeMinimum,
  noticeNotHandedIn,
} from "./notice-rules";

/** Long enough for nine of one weekday with holidays between them. */
const DAYS_BACK = 90;
/** Work older than this isn't coming, and a teacher settled it another way. */
const WORK_DAYS_BACK = 42;

/** When the team last ended a talk about each thing, so only what came after counts again. */
export type TalkedAbout = ReadonlyMap<string, Partial<Record<Rule, { at: Date; seen: Seen[] }>>>;

type Enrolled = {
  classId: string;
  gradeKey: string;
  id: string;
  personId: string;
  schoolClass: { gradeKeys: string[]; year: { id: string } };
};

/** Each student's days with attendance taken, away when every roll of that day says so. */
async function readDays(db: SchoolsDb, { ids, today }: { ids: string[]; today: string }) {
  const from = toDate(addIsoDays({ day: today, days: -DAYS_BACK }));

  const rows = await db.$queryRaw<{ away: boolean[]; days: string[]; personId: string }[]>`
    WITH candidates AS (
      SELECT enrollment.person_id
      FROM attendance_marks mark
        JOIN attendance_rolls roll ON roll.id = mark.roll_id
        JOIN enrollments enrollment ON enrollment.id = mark.enrollment_id
      WHERE roll.day >= ${from}::date AND enrollment.person_id = ANY(${ids}::uuid[])
        AND mark.meaning IN ('excused', 'unexcused')
      GROUP BY enrollment.person_id
      HAVING count(DISTINCT roll.day) >= ${FEWEST_DAYS_AWAY}
    ), days AS (
      SELECT enrollment.person_id, roll.day,
        bool_and(mark.meaning IS NOT NULL AND mark.meaning IN ('excused', 'unexcused')) AS is_away
      FROM attendance_rolls roll
        CROSS JOIN LATERAL unnest(roll.expected) AS due(id)
        JOIN enrollments enrollment ON enrollment.id = due.id
        LEFT JOIN attendance_marks mark ON mark.roll_id = roll.id AND mark.enrollment_id = due.id
      WHERE roll.day >= ${from}::date AND enrollment.person_id IN (SELECT person_id FROM candidates)
        AND mark.meaning IS DISTINCT FROM 'notExpected'
      GROUP BY enrollment.person_id, roll.day
    )
    SELECT person_id AS "personId", array_agg(is_away ORDER BY day) AS away,
      array_agg(day::text ORDER BY day) AS days
    FROM days GROUP BY person_id`;

  return new Map(
    rows.map(({ away, days, personId }): [string, SeenDay[]] => [
      personId,
      days.map((day, index) => ({ day, isAway: away[index] ?? false })),
    ]),
  );
}

/** When each thing a student still owes was due. A test missed is the teacher's to give again, so it isn't one. */
async function readLateWork(
  db: SchoolsDb,
  { ids, now, today }: { ids: string[]; now: Date; today: string },
) {
  const from = toDate(addIsoDays({ day: today, days: -WORK_DAYS_BACK }));

  const rows = await db.$queryRaw<{ due: Date[]; personId: string }[]>`
    SELECT enrollment.person_id AS "personId", array_agg(asked.due_at) AS due
    FROM enrollments enrollment
      JOIN assignments asked ON asked.class_id = enrollment.class_id
        AND asked.due_at >= ${from}::timestamp AND asked.due_at < ${now}::timestamp
        AND asked.due_at >= enrollment.starts_on
        AND asked.given_by_id IS NOT NULL AND asked.kind NOT IN ('test', 'quickCheck')
        AND (cardinality(asked.enrollment_ids) = 0 OR enrollment.id = ANY(asked.enrollment_ids))
      LEFT JOIN LATERAL (
        SELECT work.state, work.decision FROM works work
        WHERE work.assignment_id = asked.id AND work.enrollment_id = enrollment.id
          AND work.state <> 'started'
        ORDER BY work.try DESC LIMIT 1
      ) latest ON true
    WHERE enrollment.id = ANY(${ids}::uuid[])
      AND (latest.state IS NULL OR latest.decision->>'again' = 'true')
    GROUP BY enrollment.person_id`;

  return new Map(rows.map(({ due, personId }) => [personId, due]));
}

async function readClosedMarks(
  db: SchoolsDb,
  { ids, yearIds }: { ids: string[]; yearIds: string[] },
) {
  const rows = await db.termResult.findMany({
    select: {
      calculated: true,
      classSubject: { select: { subjectKey: true } },
      closedAt: true,
      enrollment: { select: { personId: true } },
      termKey: true,
    },
    where: {
      classSubjectId: { not: null },
      closedAt: { not: null },
      enrollment: { personId: { in: ids }, schoolClass: { yearId: { in: yearIds } } },
      termKey: { not: null },
    },
  });

  return Map.groupBy(rows, ({ enrollment }) => enrollment.personId);
}

type Closed =
  Awaited<ReturnType<typeof readClosedMarks>> extends Map<string, infer Rows> ? Rows : never;

/** Each subject's terms. One they earned in a grade with another scale can't be compared, so it isn't there. */
function toSubjects({
  gradeKey,
  rows,
  rules,
}: {
  gradeKey: string;
  rows: Closed;
  rules: YearRules;
}) {
  return [...Map.groupBy(rows, ({ classSubject }) => classSubject?.subjectKey ?? "")].map(
    ([key, own]) => ({
      key,
      values: rules.terms.map((term) => {
        const row = own.find(({ termKey }) => termKey === term.key);
        const closed = closedTermSchema.nullable().parse(row?.calculated ?? null);
        return closed && haveOneScale(rules, [closed, { gradeKey }]) ? closed.value : null;
      }),
    }),
  );
}

function add(a: AttendanceCount, b: AttendanceCount): AttendanceCount {
  return {
    excused: a.excused + b.excused,
    expected: a.expected + b.expected,
    late: a.late + b.late,
    leftOut: a.leftOut + b.leftOut,
    unexcused: a.unexcused + b.unexcused,
  };
}

/** One year's students against the law's line, only where their grade has one. */
async function readYearStandings(
  db: SchoolsDb,
  {
    rules,
    students,
    today,
    yearId,
  }: { rules: YearRules; students: Enrolled[]; today: string; yearId: string },
): Promise<[string, Seen][]> {
  const lined = students.filter(({ gradeKey: grade }) => findAttendanceMinimum({ grade, rules }));

  if (lined.length === 0) {
    return [];
  }

  // Whoever changed class brings the days of the one before.
  const every = await db.enrollment.findMany({
    select: { classId: true, id: true, personId: true },
    where: { personId: { in: lined.map(({ personId }) => personId) }, schoolClass: { yearId } },
  });

  const counts = await readAttendanceCounts({
    classIds: [...new Set(every.map(({ classId }) => classId))],
    db,
    rules,
  });

  const placesOf = Map.groupBy(every, ({ personId }) => personId);
  const calendarOf = makeCalendars();

  return lined.flatMap(({ gradeKey: grade, personId, schoolClass }): [string, Seen][] => {
    const counted = (placesOf.get(personId) ?? []).flatMap(({ id }) => counts.get(id) ?? []);
    const [first, ...rest] = counted.map(({ all }) => all);
    const [since = today] = counted.map((one) => one.since).toSorted();

    const year = calendarOf({ grade: getMainGrade(schoolClass), rules, yearId });
    const days = year.filter((day) => hasClasses(day));
    const gone = days.filter(({ date }) => date >= since && date <= today).length;

    if (!first || gone === 0) {
      return [];
    }

    const count = rest.reduce((sum, one) => add(sum, one), first);

    const seen = noticeMinimum({
      missed: count.excused + count.unexcused,
      standing: getAttendanceStanding({
        count,
        grade,
        // As many days, sessions or lessons a day as since their first attendance. Counted from the year's
        // first day, a school that began in October would have a year of a few weeks, and one absence be near.
        planned: Math.round((count.expected / gone) * days.length),
        rules,
      }),
    });

    return seen ? [[personId, seen]] : [];
  });
}

async function readStandings(
  db: SchoolsDb,
  {
    students,
    today,
    years,
  }: { students: Enrolled[]; today: string; years: ReadonlyMap<string, YearRules> },
): Promise<Map<string, Seen>> {
  const found = new Map<string, Seen>();
  const byYear = Map.groupBy(students, ({ schoolClass }) => schoolClass.year.id);

  for (const [yearId, rules] of years) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    const own = await readYearStandings(db, {
      rules,
      students: byYear.get(yearId) ?? [],
      today,
      yearId,
    });

    own.forEach(([personId, seen]) => found.set(personId, seen));
  }

  return found;
}

const WORSE = { below: 3, close: 1, plan: 2 } as const;

/** The law's line is passed once: only getting worse is news. */
function isWorse(seen: Seen, before: readonly Seen[]): boolean {
  const last = before.find((one) => one.is === "nearMinimum");

  return (
    seen.is !== "nearMinimum" ||
    last?.is !== "nearMinimum" ||
    WORSE[seen.standing] > WORSE[last.standing]
  );
}

/**
 * What the fixed rules see about each student now, worked out from the records as they are. It writes nothing
 * and decides nothing: people do, once a week.
 */
export async function readNoticed({
  db,
  now,
  personId,
  school,
  talked,
}: {
  db: SchoolsDb;
  now: Date;
  /** One student alone. Everyone in the school when it's left out. */
  personId?: string;
  school: SchoolFacts;
  talked: TalkedAbout;
}): Promise<Map<string, Seen[]>> {
  const today = toDay(getSchoolDay({ now, timeZone: school.timeZone }));

  const students = await db.enrollment.findMany({
    select: {
      classId: true,
      gradeKey: true,
      id: true,
      personId: true,
      schoolClass: { select: { gradeKeys: true, year: { select: { id: true } } } },
    },
    where: {
      AND: openOn({ now, schools: [school] }),
      kind: "main",
      personId,
      schoolClass: { year: { state: "open" } },
    },
  });

  const yearIds = [...new Set(students.map(({ schoolClass }) => schoolClass.year.id))];
  const rows = await db.schoolYear.findMany({ where: { id: { in: yearIds } } });
  const years = new Map(rows.map(({ id, rules }) => [id, yearRulesSchema.parse(rules)]));
  const ids = students.map((student) => student.personId);

  const days = await readDays(db, { ids, today });
  const late = await readLateWork(db, { ids: students.map(({ id }) => id), now, today });
  const closed = await readClosedMarks(db, { ids, yearIds });
  const standings = await readStandings(db, { students, today, years });

  return new Map(
    students.flatMap(({ gradeKey, personId: id, schoolClass }): [string, Seen[]][] => {
      const rules = years.get(schoolClass.year.id);
      const before = talked.get(id) ?? {};
      const since = (rule: Rule) => before[rule]?.at ?? null;

      if (!rules) {
        return [];
      }

      const awaySince = [since("awayOften"), since("awayWeekday")]
        .flatMap((at) => (at ? [toDay(at)] : []))
        .toSorted()
        .at(-1);

      const lately = (days.get(id) ?? []).filter(({ day }) => !awaySince || day > awaySince);

      const workSince = since("notHandedIn");
      const owed = (late.get(id) ?? []).filter((due) => !workSince || due > workSince);

      const marks = closed.get(id) ?? [];
      const fellSince = since("marksFell");

      const hasNews = marks.some(
        ({ closedAt }) => !fellSince || (closedAt !== null && closedAt > fellSince),
      );

      const fall =
        hasNews &&
        noticeFalls({
          scale: findScale(rules, { gradeKey }),
          subjects: toSubjects({ gradeKey, rows: marks, rules }),
          termsInYear: rules.terms.length,
        });

      const standing = standings.get(id);
      const isNews = standing && isWorse(standing, before.nearMinimum?.seen ?? []);

      const seen = [
        noticeAway(lately),
        noticeNotHandedIn(owed.length),
        fall || null,
        isNews ? standing : null,
      ].filter((one) => one !== null);

      return seen.length > 0 ? [[id, seen]] : [];
    }),
  );
}
