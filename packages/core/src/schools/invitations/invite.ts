import { type Filter } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { openOn } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { NAME_PARTS, getFullName } from "../day/shown-name";
import { ROLE_CLASS, getClassName } from "../roles/role-class";
import { TOWN_ROLE, getSchoolRole } from "../roles/role-list";
import { type May, liveRole, mustNotGiveMore } from "../roles/role-rules";
import { claimEmails } from "./claim-emails";
import { invitedSchema, listOpenInvitations, makeInvitations } from "./make-invitations";
import { listHandedOver } from "./may-go-home";

/** A large school's whole staff at once. */
const MOST_AT_ONCE = 400;

/** Someone with nothing to sign in with yet, whom the school already knows. */
const NOT_IN = { logins: false, mergedIntoId: { isNull: true } } satisfies Filter<"schoolPeople">;

function listStaffNotIn({
  db,
  now,
  personIds,
}: {
  db: SchoolsDb;
  now: Date;
  personIds?: readonly string[];
}) {
  return db.query.schoolPeople.findMany({
    orderBy: { searchName: "asc" },
    where: { ...NOT_IN, ...(personIds && { id: { in: [...personIds] } }), roles: liveRole(now) },
    with: {
      children: { columns: { id: true }, where: { maySee: true } },
      contacts: {
        columns: { address: true },
        where: { channel: "email", stoppedAt: { isNull: true } },
      },
      roles: { where: liveRole(now), with: ROLE_CLASS },
    },
  });
}

const roleNameSchema = z.object({ name: z.string().nullable(), role: z.string() });

const staffSchema = z.object({
  classNames: z.array(z.string()),
  /** Every address the school wrote on their page. */
  emails: z.array(z.string()),
  name: z.string(),
  personId: z.string(),
  roles: z.array(roleNameSchema),
  /** Until when their code opens. Null for someone nobody invited, or whose code ended. */
  until: z.iso.datetime().nullable(),
});

/** The staff who can't sign in yet, and whether each was invited. */
export const seeStaffToInvite = defineSchoolRead({
  area: "roles",
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "seeStaffToInvite",
  output: z.array(staffSchema),
  run: async ({ db, may, now, school }) => {
    // Only whoever could invite them has a use for who isn't in.
    const people = may("change", "roles") ? await listStaffNotIn({ db, now }) : [];
    const personIds = people.map(({ id }) => id);
    const keys = await listOpenInvitations({ db, now, personIds });

    return people.map((person) => ({
      classNames: [...new Set(person.roles.flatMap((role) => getClassName(role) ?? []))],
      emails: person.contacts.map(({ address }) => address),
      name: getFullName(person),
      personId: person.id,
      roles: [...new Set(person.roles.map(({ role }) => role))].map((role) => ({
        name: getSchoolRole({ role, school }).name,
        role,
      })),
      until: keys.find(({ personId }) => personId === person.id)?.endsAt?.toISOString() ?? null,
    }));
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

const personIdsSchema = z.array(uuidSchema()).min(1).max(MOST_AT_ONCE);

function mustHaveTheirRoles({
  may,
  people,
  school,
}: {
  may: May;
  people: readonly { children: readonly unknown[]; roles: readonly { role: string }[] }[];
  school: SchoolFacts;
}): void {
  // A parent who works here gets their children with the same code, and families are asked for apart.
  if (people.some(({ children }) => children.length > 0) && !may("change", "contacts")) {
    refuse("notYours");
  }

  const roles = people.flatMap((person) => person.roles);

  // Who runs a town's office is our team's to say, so its code is too.
  if (roles.some(({ role }) => role === TOWN_ROLE)) {
    refuse("notYours");
  }

  roles.forEach(({ role }) =>
    mustNotGiveMore({ after: getSchoolRole({ role, school }).access, may, role }),
  );
}

/** One code each for people the school already lists, to email or to print. */
export const inviteStaff = defineSchoolChange({
  area: "roles",
  input: z.strictObject({
    isNew: z.boolean(),
    personIds: personIdsSchema,
    schoolId: uuidSchema(),
    /** They go by email next, which a school nobody confirmed does only so often. */
    toEmail: z.boolean().default(false),
  }),
  name: "inviteStaff",
  output: z.object({ invited: z.array(invitedSchema) }),
  run: async ({ actor, db, may, now, school }, { isNew, personIds, toEmail }) => {
    const people = await listStaffNotIn({ db, now, personIds });

    // Whoever holds the code gets everything that person's roles open.
    mustHaveTheirRoles({ may, people, school });

    if (toEmail && !school.isConfirmed) {
      await claimEmails(db, { count: people.length, personId: actor.personId });
    }

    const invited = await makeInvitations({
      db,
      isNew,
      now,
      people: people.map((person) => ({
        id: person.id,
        name: getFullName(person),
        roleIds: person.roles.map(({ id }) => id),
      })),
    });

    return {
      after: { people: invited.map(({ name }) => name) },
      before: null,
      output: { invited },
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

const childSchema = z
  .object({ name: z.string(), relation: z.string() })
  .meta({ id: "InvitedChild" });

/** The adults who may see a child of this class and have no way in yet. */
async function listFamiliesNotIn({
  classId,
  db,
  now,
  school,
}: {
  classId: string;
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
}) {
  const inClass = {
    AND: [openOn({ now, schools: [school] })],
    classId,
  } satisfies Filter<"enrollments">;

  return db.query.schoolPeople.findMany({
    orderBy: { searchName: "asc" },
    where: {
      ...NOT_IN,
      // An adult with a job here too gets that job with the code, so they're invited with the staff.
      NOT: { roles: liveRole(now) },
      children: { child: { enrollments: inClass }, maySee: true },
    },
    with: {
      children: {
        where: { child: { enrollments: inClass }, maySee: true },
        with: { child: NAME_PARTS },
      },
      contacts: true,
    },
  });
}

export const seeFamiliesToInvite = defineSchoolRead({
  area: "contacts",
  input: z.strictObject({ classId: uuidSchema() }),
  name: "seeFamiliesToInvite",
  output: z.array(
    z.object({
      children: z.array(childSchema),
      /** False for a letter the office hands over itself, and never says why. */
      goesHome: z.boolean(),
      name: z.string(),
      personId: z.string(),
      until: z.iso.datetime().nullable(),
    }),
  ),
  run: async ({ db, may, now, school }, { classId }) => {
    const people = may("change", "contacts")
      ? await listFamiliesNotIn({ classId, db, now, school })
      : [];

    const personIds = people.map(({ id }) => id);
    const keys = await listOpenInvitations({ db, now, personIds });
    const handedOver = await listHandedOver(db, people);

    return people.map((person) => ({
      children: person.children.map(({ child, relation }) => ({
        name: getFullName(child),
        relation,
      })),
      goesHome: !handedOver.has(person.id),
      name: getFullName(person),
      personId: person.id,
      until: keys.find(({ personId }) => personId === person.id)?.endsAt?.toISOString() ?? null,
    }));
  },
  target: ({ classId }) => ({ class: classId }),
});

/** One code each for the adults of a class, printed as letters to take home. */
export const inviteFamilies = defineSchoolChange({
  area: "contacts",
  input: z.strictObject({
    classId: uuidSchema(),
    /** Printed for one adult who's here to take it, and not to go home in a bag. */
    inPerson: z.boolean().default(false),
    isNew: z.boolean(),
    personIds: personIdsSchema,
  }),
  name: "inviteFamilies",
  output: z.object({ invited: z.array(invitedSchema.extend({ children: z.array(childSchema) })) }),
  run: async ({ db, now, school }, { classId, inPerson, isNew, personIds }) => {
    const asked = new Set(personIds);

    const everyone = await listFamiliesNotIn({ classId, db, now, school });

    const handedOver = inPerson ? new Set<string>() : await listHandedOver(db, everyone);
    const people = everyone.filter(({ id }) => asked.has(id) && !handedOver.has(id));

    const invited = await makeInvitations({
      db,
      isNew,
      now,
      people: people.map((person) => ({ id: person.id, name: getFullName(person), roleIds: [] })),
    });

    return {
      after: { people: invited.map(({ name }) => name) },
      before: null,
      output: {
        invited: invited.map((invitation) => ({
          ...invitation,
          children: (people.find(({ id }) => id === invitation.personId)?.children ?? []).map(
            ({ child, relation }) => ({ name: getFullName(child), relation }),
          ),
        })),
      },
    };
  },
  target: ({ classId }) => ({ class: classId }),
});
