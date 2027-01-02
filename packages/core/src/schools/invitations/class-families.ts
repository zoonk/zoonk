import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { openOn } from "../access/school-day";
import { listClassmates, readInClassNow } from "../attendance/expected-students";
import { byClassName } from "../classes/class-order";
import { getFullName } from "../day/shown-name";
import { liveRole } from "../roles/role-rules";
import { findEmail } from "./find-email";
import { isUnsent, listOpenInvitations } from "./make-invitations";
import { listHandedOver } from "./may-go-home";

const adultSchema = z.object({
  /** False for a letter the office hands over itself, and never says why. */
  goesHome: z.boolean(),
  /** A phone or an email the school may still use. */
  hasContact: z.boolean(),
  /** Their invitation can go by email. */
  hasEmail: z.boolean(),
  /** They get in already, with an account or with the code sent to their phone or email. */
  isIn: z.boolean(),
  /** They also have a job here, and one invitation for both. */
  isStaff: z.boolean(),
  name: z.string(),
  personId: z.string(),
  relation: z.string(),
  /** Until when their code opens. Null for someone nobody invited, or whose code ended. */
  until: z.iso.datetime().nullable(),
});

/** The adults who may see these children, with how far each got in. */
async function listAdults({
  childIds,
  db,
  now,
}: {
  childIds: readonly string[];
  db: SchoolsDb;
  now: Date;
}) {
  const guardians = await db.query.guardians.findMany({
    orderBy: { createdAt: "asc" },
    where: {
      OR: [{ childId: { in: [...childIds] } }, { child: { mergedIntoId: { in: [...childIds] } } }],
      adult: { mergedIntoId: { isNull: true } },
      maySee: true,
    },
    with: {
      adult: {
        with: {
          contacts: { with: { sessions: { columns: { id: true }, limit: 1 } } },
          logins: { columns: { id: true }, limit: 1 },
          roles: { columns: { id: true }, limit: 1, where: liveRole(now) },
        },
      },
      child: { columns: { mergedIntoId: true } },
    },
  });

  return guardians.map(({ adult, child, childId, relation }) => ({
    adult,
    childId: child.mergedIntoId ?? childId,
    isIn: adult.logins.length > 0 || adult.contacts.some(({ sessions }) => sessions.length > 0),
    relation,
  }));
}

/** Every student of a class with the adults who may see them, so no family is left out without anybody noticing. */
export const seeClassFamilies = defineSchoolRead({
  area: "contacts",
  forChangers: true,
  input: z.strictObject({ classId: uuidSchema() }),
  name: "seeClassFamilies",
  output: z.array(
    z.object({ adults: z.array(adultSchema), name: z.string(), personId: z.string() }),
  ),
  run: async ({ db, now, school }, { classId }) => {
    const students = await listClassmates({
      db,
      school,
      where: await readInClassNow({ classId, db, now, school }),
    });

    const adults = await listAdults({
      childIds: students.map(({ personId }) => personId),
      db,
      now,
    });

    const out = [
      ...new Map(adults.filter(({ isIn }) => !isIn).map(({ adult }) => [adult.id, adult])).values(),
    ];

    const keys = await listOpenInvitations({ db, now, personIds: out.map(({ id }) => id) });

    const untilOf = new Map(
      keys.filter((key) => !isUnsent(key)).map(({ endsAt, personId }) => [personId, endsAt]),
    );

    const handedOver = await listHandedOver(db, out);

    return students.map(({ name, personId }) => ({
      adults: adults
        .filter(({ childId }) => childId === personId)
        .map(({ adult, isIn, relation }) => ({
          goesHome: !handedOver.has(adult.id),
          hasContact: adult.contacts.some(({ stoppedAt }) => stoppedAt === null),
          hasEmail: findEmail(adult.contacts) !== null,
          isIn,
          isStaff: adult.roles.length > 0,
          name: getFullName(adult),
          personId: adult.id,
          relation,
          until: untilOf.get(adult.id)?.toISOString() ?? null,
        })),
      name: name.full,
      personId,
    }));
  },
  target: ({ classId }) => ({ class: classId }),
});

/** By class, how many students have nobody at home who gets in yet, and how many the school has no adult for. */
export const countFamiliesLeft = defineSchoolRead({
  area: "contacts",
  forChangers: true,
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "countFamiliesLeft",
  namesNobody: true,
  output: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      notIn: z.int(),
      /** Of those, the ones with no adult at all. */
      withoutAdult: z.int(),
    }),
  ),
  run: async ({ db, now, school }) => {
    const places = await db.query.enrollments.findMany({
      columns: { classId: true, personId: true },
      where: { AND: [openOn({ now, schools: [school] })], kind: "main" },
      with: { schoolClass: { columns: { name: true } } },
    });

    const adults = await listAdults({ childIds: places.map(({ personId }) => personId), db, now });

    const familyOf = Map.groupBy(adults, ({ childId }) => childId);

    return [...Map.groupBy(places, ({ classId }) => classId)]
      .flatMap(([id, own]) => {
        const families = own.map(({ personId }) => familyOf.get(personId) ?? []);

        return own
          .slice(0, 1)
          .map(({ schoolClass }) => ({
            id,
            name: schoolClass.name,
            notIn: families.filter((family) => !family.some(({ isIn }) => isIn)).length,
            withoutAdult: families.filter((family) => family.length === 0).length,
          }));
      })
      .toSorted((a, b) => byClassName(a.name, b.name));
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
