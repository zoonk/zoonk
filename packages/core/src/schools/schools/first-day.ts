import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { getFullName } from "../day/shown-name";
import { heldOn } from "../day/their-subjects";
import { inClassFrom } from "../people/enroll";
import { listHelpers } from "../safety/helpers";

/** How long after it was confirmed Today still leads a school through what it could set up. */
const NEW_FOR_DAYS = 60;

const firstDaySchema = z.object({
  /** A school that never had a plan, so attendance, grades and messages wait for one. */
  hasNoPlan: z.boolean(),
  hasYear: z.boolean(),
  /** Accepted, and our team hasn't said yes yet. */
  isChecking: z.boolean(),
  /** A teacher alone, whose class of first names needs nobody's signature. */
  isSolo: z.boolean(),
  /** The last day of its newest year is past, and the next one isn't open. */
  isYearOver: z.boolean(),
  needsAgreement: z.boolean(),
  /** Someone students could ask for, who doesn't work here anymore. The others answer meanwhile. */
  needsHelperFor: z.string().nullable(),
  /** Nobody was named to answer when a student asks for a person, so no student gets in yet. */
  needsHelpers: z.boolean(),
  /** No class says when it meets, so Today can't say which one is on. */
  needsHours: z.boolean(),
  /** The last list came in with first names only, and now the school may keep the rest of it. */
  needsRest: z.boolean(),
  /** Nobody but the person who opened the school works here yet, and nobody was invited. */
  needsTeam: z.boolean(),
  students: z.number(),
});

export type FirstDay = z.output<typeof firstDaySchema>;

async function findGoneHelper(about: Parameters<typeof listHelpers>[0]): Promise<string | null> {
  const helpers = await listHelpers(about);
  const here = new Set(helpers.map(({ personId }) => personId));
  const gone = about.school.settings.helpers.find((id) => !here.has(id));
  const person = gone ? await about.db.schoolPerson.findUnique({ where: { id: gone } }) : null;
  return person && getFullName(person);
}

/** Somebody besides whoever opened it logged in, or was invited to. */
async function hasTeam({ db, now }: { db: SchoolsDb; now: Date }): Promise<boolean> {
  const people = await db.schoolPerson.count({
    where: { logins: { some: {} }, roles: { some: heldOn(now) } },
  });

  const invited = await db.schoolKey.count({
    where: { endsAt: { gt: now }, kind: "invitation", stoppedAt: null, usedAt: null },
  });

  return people > 1 || invited > 0;
}

/** What's still to do before a school runs by itself, each gone once it's done. */
export const seeFirstDay = defineSchoolRead({
  area: "settings",
  forChangers: true,
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "seeFirstDay",
  notOnPhone: "setup",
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
    ] = await Promise.all([
      db.school.findUniqueOrThrow({ select: { confirmedAt: true }, where: { id: school.id } }),
      db.schoolImport.findFirst({
        orderBy: { savedAt: "desc" },
        select: { savedAt: true },
        where: { state: "saved" },
      }),
      db.schoolYear.findFirst({ orderBy: { endsOn: "desc" }, where: { state: { not: "draft" } } }),
      db.schoolAgreement.count({ where: { refusedAt: null } }),
      findGoneHelper({ db, now, school }),
      db.classSubject.count({
        where: { meets: { not: [] }, schoolClass: { year: { state: "open" } } },
      }),
      hasTeam({ db, now }),
      db.enrollment.count({ where: inClassFrom(db, today) }),
    ]);

    // Some schools never want hours, or a student logging in, and shouldn't read about it for good.
    const isNew =
      school.kind === "school" &&
      (!confirmedAt || now.getTime() - confirmedAt.getTime() < NEW_FOR_DAYS * MS_PER_DAY);

    const isAccepted = agreements > 0;

    return {
      hasNoPlan: school.kind === "school" && school.plan.state === "none",
      hasYear: newest !== null,
      isChecking: !school.isConfirmed && isAccepted,
      isSolo: school.kind === "solo",
      isYearOver: newest !== null && newest.endsOn < today,
      needsAgreement: !school.isConfirmed && !isAccepted,
      needsHelperFor,
      needsHelpers: isNew && school.keepsRecords && school.settings.helpers.length === 0,
      needsHours: isNew && subjectsWithHours === 0,
      needsRest: Boolean(
        school.keepsRecords && confirmedAt && lastList?.savedAt && lastList.savedAt < confirmedAt,
      ),
      needsTeam: isNew && !isTeam,
      students,
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
