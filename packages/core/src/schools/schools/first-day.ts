import { eq, foundRow, jsonAt, matching, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { isOldEnoughToGetIn } from "../access/lets-in";
import { getSchoolDay } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { readOpenAdmission } from "../alone/open-admission";
import { isTooYoung, readAdmissionState } from "../alone/see-admission";
import { getSubjectCourse } from "../classes/class-shape";
import { findFollowed } from "../classes/find-followed";
import { getFullName } from "../day/shown-name";
import { inClassFrom } from "../people/enroll";
import { findPlace } from "../places/find-place";
import { isForGrownUps } from "../places/grown-ups";
import { yearRulesSchema } from "../places/year-schema";
import { hadNoDays } from "../plans/had-no-days";
import { type SchoolPlan, hasLessons } from "../plans/school-plan";
import { liveRole } from "../roles/role-rules";
import { listHelpers } from "../safety/helpers";

/** How long after it was confirmed Today still leads a school through what it could set up. */
const NEW_FOR_DAYS = 60;
/** One may be away the day a student needs somebody. */
const FEWEST_HELPERS = 2;
/** Enough to find one with topics, in a school that just brought hundreds. */
const MOST_CLASSES = 60;

const firstDaySchema = z.object({
  hasYear: z.boolean(),
  /** Accepted, and our team hasn't said yes yet. */
  isChecking: z.boolean(),
  /** A teacher alone, whose class of first names needs nobody's signature. */
  isSolo: z.boolean(),
  /** The last day of its newest year is past, and the next one isn't open. */
  isYearOver: z.boolean(),
  /** The one class whose cards a teacher alone may print, when it's just one. A class that's too young has none. */
  loginClassId: z.string().nullable(),
  needsAgreement: z.boolean(),
  /** No subject follows a curriculum, so there are no topics to plan a lesson on. */
  needsCurriculum: z.boolean(),
  /** Someone students could ask for, who doesn't work here anymore. The others answer meanwhile. */
  needsHelperFor: z.string().nullable(),
  /** Fewer than two people were named to answer when a student asks for a person, so no student gets in yet. */
  needsHelpers: z.boolean(),
  /** No class says when it meets, so Today can't say which one is on. */
  needsHours: z.boolean(),
  /** Its trial or its plan is over: everything can be read, and nothing changes until it picks one. */
  needsPlan: z.enum(["plan", "tried", "trial"]).nullable(),
  /** The last list came in with first names only, and now the school may keep the rest of it. */
  needsRest: z.boolean(),
  /** Nobody but the person who opened the school works here yet, and nobody was invited. */
  needsTeam: z.boolean(),
  /** Its class, when it has just one, whose own page says when it meets. */
  onlyClassId: z.string().nullable(),
  /**
   * How far a teacher alone is with letting their students log in: to `ask`, waiting for the `colleague`, `checking` with
   * our team, or approved with no `cards` made yet. Null when there's nothing to do about it.
   */
  studentLogins: z.enum(["ask", "cards", "checking", "colleague"]).nullable(),
  students: z.number(),
});

export type FirstDay = z.output<typeof firstDaySchema>;

/** `tried`: whoever opened it had their days with another school. */
async function findOver(
  db: SchoolsDb,
  { isTrial, state, subscriptionId }: SchoolPlan,
): Promise<FirstDay["needsPlan"]> {
  if (state !== "readOnly" && state !== "closed") {
    return null;
  }

  if (!isTrial) {
    return "plan";
  }

  return (await hadNoDays(db, subscriptionId)) ? "tried" : "trial";
}

async function findGoneHelper(about: Parameters<typeof listHelpers>[0]): Promise<string | null> {
  const helpers = await listHelpers(about);
  const here = new Set(helpers.map(({ personId }) => personId));
  const gone = about.school.settings.helpers.find((id) => !here.has(id));

  const person = gone && (await about.db.query.schoolPeople.findFirst({ where: { id: gone } }));

  return person ? getFullName(person) : null;
}

/**
 * Whether a school that planned nothing yet has no class whose subjects follow a curriculum. One of our own courses,
 * such as a language, brings its topics.
 */
async function lacksCurriculum({
  db,
  plan,
}: {
  db: SchoolsDb;
  plan: SchoolPlan;
}): Promise<boolean> {
  if (!hasLessons(plan)) {
    return false;
  }

  const [planned, classes] = await Promise.all([
    db.query.classSessions.findFirst({ columns: { id: true }, where: { itemIds: { ne: [] } } }),
    db.query.schoolClasses.findMany({
      columns: { gradeKeys: true },
      limit: MOST_CLASSES,
      orderBy: { createdAt: "asc" },
      where: { subjects: true, year: { state: "open" } },
      with: {
        subjects: { columns: { grades: true, subjectKey: true } },
        year: { columns: { rules: true } },
      },
    }),
  ]);

  const taught = classes.flatMap(({ gradeKeys, subjects, year }) => {
    const rules = yearRulesSchema.parse(year.rules);

    return subjects
      .filter(({ subjectKey }) => getSubjectCourse(subjectKey) === null)
      .map((subject) => ({ gradeKeys, rules, subject }));
  });

  return (
    !planned &&
    taught.length > 0 &&
    !taught.some(
      ({ gradeKeys, rules, subject }) =>
        isForGrownUps(rules) ||
        gradeKeys.some((gradeKey) => findFollowed({ gradeKey, rules, subject }) !== null),
    )
  );
}

/** Somebody besides whoever opened it logged in, or was invited to. */
async function hasTeam({ db, now }: { db: SchoolsDb; now: Date }): Promise<boolean> {
  const people = await db.$count(
    tables.schoolPeople,
    matching.schoolPeople({ logins: true, roles: liveRole(now) }),
  );

  const invited = await db.$count(
    tables.schoolKeys,
    matching.schoolKeys({
      endsAt: { gt: now },
      kind: "invitation",
      stoppedAt: { isNull: true },
      usedAt: { isNull: true },
    }),
  );

  return people > 1 || invited > 0;
}

/** Where its records stand. A teacher alone keeps first names, and is never asked for a signature. */
function readRecords({
  agreements,
  school: { isConfirmed, kind },
}: {
  agreements: number;
  school: Pick<SchoolFacts, "isConfirmed" | "kind">;
}): Pick<FirstDay, "isChecking" | "needsAgreement"> {
  const isOpen = kind !== "solo" && !isConfirmed;
  const isAccepted = agreements > 0;
  return { isChecking: isOpen && isAccepted, needsAgreement: isOpen && !isAccepted };
}

async function readStudentLogins(about: {
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
}): Promise<FirstDay["studentLogins"]> {
  const { db, school } = about;

  if (school.kind !== "solo") {
    return null;
  }

  const state = await readAdmissionState({ ...about, open: await readOpenAdmission(db) });

  if (state === "notHere") {
    return null;
  }

  if (state === "approved") {
    const cards = await db.$count(tables.schoolKeys, eq(tables.schoolKeys.kind, "card"));
    return cards === 0 ? "cards" : null;
  }

  if (state === "filling") {
    return (await isTooYoung(db, school)) ? null : "ask";
  }

  return state;
}

/** The class whose students may log in, when it's the only one of its year that may. */
async function findLoginClassId(db: SchoolsDb, school: SchoolFacts): Promise<string | null> {
  if (school.kind !== "solo") {
    return null;
  }

  const classes = await db.query.schoolClasses.findMany({
    columns: { gradeKeys: true, id: true },
    orderBy: { id: "asc" },
    where: { year: { state: "open" } },
  });

  const [only, ...others] = classes.filter(({ gradeKeys }) =>
    isOldEnoughToGetIn({ gradeKeys, school }),
  );

  return only && others.length === 0 ? only.id : null;
}

/** What's still to do before a school runs by itself, each gone once it's done. */
export const seeFirstDay = defineSchoolRead({
  area: "settings",
  forChangers: true,
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "seeFirstDay",
  output: firstDaySchema,
  run: async ({ db, now, school }) => {
    const today = getSchoolDay({ now, timeZone: school.timeZone });

    // None needs another, so they share a trip.
    const [
      { confirmedAt },
      lastList,
      newest,
      agreements,
      needsHelperFor,
      subjectsWithHours,
      isTeam,
      students,
      hasNoTopics,
      firstClasses,
      studentLogins,
      loginClassId,
    ] = await Promise.all([
      db.query.schools
        .findFirst({ columns: { confirmedAt: true }, where: { id: school.id } })
        .then(foundRow),
      db.query.schoolImports.findFirst({
        columns: { savedAt: true },
        orderBy: { savedAt: "desc" },
        where: { state: "saved" },
      }),
      db.query.schoolYears.findFirst({
        orderBy: { endsOn: "desc" },
        where: { state: { ne: "draft" } },
      }),
      db.$count(
        tables.schoolAgreements,
        matching.schoolAgreements({ refusedAt: { isNull: true } }),
      ),
      findGoneHelper({ db, now, school }),
      db.$count(
        tables.classSubjects,
        matching.classSubjects({
          RAW: (row) => jsonAt(row.meets).ne([]),
          schoolClass: { year: { state: "open" } },
        }),
      ),
      hasTeam({ db, now }),
      db.$count(tables.enrollments, matching.enrollments(inClassFrom(today))),
      lacksCurriculum({ db, plan: school.plan }),
      db.query.schoolClasses.findMany({
        columns: { id: true },
        limit: 2,
        orderBy: { id: "asc" },
        where: { year: { state: "open" } },
      }),
      readStudentLogins({ db, now, school }),
      findLoginClassId(db, school),
    ]);

    // Some schools never want hours, or a student logging in, and shouldn't read about it for good.
    const isNew =
      school.kind === "school" &&
      (!confirmedAt || now.getTime() - confirmedAt.getTime() < NEW_FOR_DAYS * MS_PER_DAY);

    const isSolo = school.kind === "solo";

    return {
      ...readRecords({ agreements, school }),
      hasYear: newest !== undefined,
      isSolo,
      isYearOver: newest !== undefined && newest.endsOn < today,
      loginClassId,
      needsCurriculum: (isNew || isSolo) && hasNoTopics,
      needsHelperFor,
      needsHelpers:
        isNew &&
        findPlace({ code: school.place }).privacy !== undefined &&
        school.settings.helpers.length < FEWEST_HELPERS,
      needsHours: (isNew || isSolo) && subjectsWithHours === 0,
      needsPlan: await findOver(db, school.plan),
      needsRest: Boolean(
        school.keepsRecords && confirmedAt && lastList?.savedAt && lastList.savedAt < confirmedAt,
      ),
      needsTeam: isNew && !isTeam,
      onlyClassId: firstClasses.length === 1 ? (firstClasses[0]?.id ?? null) : null,
      studentLogins,
      students,
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
