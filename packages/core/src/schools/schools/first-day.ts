import { foundRow, jsonAt, matching, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { getFullName } from "../day/shown-name";
import { inClassFrom } from "../people/enroll";
import { isForGrownUps } from "../places/grown-ups";
import { yearRulesSchema } from "../places/year-schema";
import { hadNoDays } from "../plans/had-no-days";
import { type SchoolPlan, hasLessons } from "../plans/school-plan";
import { liveRole } from "../roles/role-rules";
import { listHelpers } from "../safety/helpers";

/** How long after it was confirmed Today still leads a school through what it could set up. */
const NEW_FOR_DAYS = 60;

const firstDaySchema = z.object({
  /** A class to plan a first lesson for, while the school has planned none. */
  classToPlan: z.string().nullable(),
  hasYear: z.boolean(),
  /** Accepted, and our team hasn't said yes yet. */
  isChecking: z.boolean(),
  /** A teacher alone, whose class of first names needs nobody's signature. */
  isSolo: z.boolean(),
  /** The last day of its newest year is past, and the next one isn't open. */
  isYearOver: z.boolean(),
  needsAgreement: z.boolean(),
  /** No subject follows a curriculum, so there are no topics to plan a lesson on. */
  needsCurriculum: z.boolean(),
  /** Someone students could ask for, who doesn't work here anymore. The others answer meanwhile. */
  needsHelperFor: z.string().nullable(),
  /** Nobody was named to answer when a student asks for a person, so no student gets in yet. */
  needsHelpers: z.boolean(),
  /** No class says when it meets, so Today can't say which one is on. */
  needsHours: z.boolean(),
  /** Its trial or its plan is over: everything can be read, and nothing changes until it picks one. */
  needsPlan: z.enum(["plan", "tried", "trial"]).nullable(),
  /** The last list came in with first names only, and now the school may keep the rest of it. */
  needsRest: z.boolean(),
  /** Nobody but the person who opened the school works here yet, and nobody was invited. */
  needsTeam: z.boolean(),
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

/** Its first class: what a new school looks for is a lesson ready to teach. */
async function findClassToPlan({ db, plan }: { db: SchoolsDb; plan: SchoolPlan }) {
  if (!hasLessons(plan)) {
    return null;
  }

  const [planned, schoolClass] = await Promise.all([
    db.query.classSessions.findFirst({ columns: { id: true }, where: { itemIds: { ne: [] } } }),
    db.query.schoolClasses.findFirst({
      columns: { id: true },
      orderBy: { createdAt: "asc" },
      where: { subjects: true, year: { state: "open" } },
    }),
  ]);

  return planned ? null : (schoolClass?.id ?? null);
}

/** Where a school that planned nothing yet starts: a class's topics, or the curriculum they'd come from. */
function leadToTopics({
  classId,
  rules,
}: {
  classId: string | null;
  rules: unknown;
}): Pick<FirstDay, "classToPlan" | "needsCurriculum"> {
  if (classId === null || rules === undefined) {
    return { classToPlan: null, needsCurriculum: false };
  }

  const { curricula, stages } = yearRulesSchema.parse(rules);

  return curricula.length > 0
    ? { classToPlan: classId, needsCurriculum: false }
    : { classToPlan: null, needsCurriculum: !isForGrownUps({ stages }) };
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
      classToPlan,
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
      findClassToPlan({ db, plan: school.plan }),
    ]);

    // Some schools never want hours, or a student logging in, and shouldn't read about it for good.
    const isNew =
      school.kind === "school" &&
      (!confirmedAt || now.getTime() - confirmedAt.getTime() < NEW_FOR_DAYS * MS_PER_DAY);

    const isAccepted = agreements > 0;
    const isSolo = school.kind === "solo";

    return {
      ...leadToTopics({ classId: isNew || isSolo ? classToPlan : null, rules: newest?.rules }),
      hasYear: newest !== undefined,
      isChecking: !school.isConfirmed && isAccepted,
      isSolo,
      isYearOver: newest !== undefined && newest.endsOn < today,
      needsAgreement: !school.isConfirmed && !isAccepted,
      needsHelperFor,
      needsHelpers: isNew && school.keepsRecords && school.settings.helpers.length === 0,
      needsHours: isNew && subjectsWithHours === 0,
      needsPlan: await findOver(db, school.plan),
      needsRest: Boolean(
        school.keepsRecords && confirmedAt && lastList?.savedAt && lastList.savedAt < confirmedAt,
      ),
      needsTeam: isNew && !isTeam,
      students,
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
