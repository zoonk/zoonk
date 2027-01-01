import { type Filter } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { openOn } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { NAME_PARTS, getFullName } from "../day/shown-name";
import { pickLanguage } from "../messages/read-message";
import { isChildsEmail } from "../people/student-emails";
import { JOB_COLUMNS, jobSchema, nameJobs } from "../roles/jobs";
import { TOWN_ROLE, getSchoolRole } from "../roles/role-list";
import { type May, liveRole, mustNotGiveMore } from "../roles/role-rules";
import { findSchoolPlace } from "../schools/school-place";
import { claimEmails } from "./claim-emails";
import { findEmail } from "./find-email";
import { keepEmail } from "./keep-email";
import { invitedSchema, isUnsent, listOpenInvitations, makeInvitations } from "./make-invitations";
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
      roles: { ...JOB_COLUMNS, where: liveRole(now) },
    },
  });
}

const staffSchema = z.object({
  /** Every address the school wrote on their page. */
  emails: z.array(z.string()),
  jobs: z.array(jobSchema),
  name: z.string(),
  personId: z.string(),
  /** Until when their code opens. Null for someone nobody invited, or whose code ended. */
  until: z.iso.datetime().nullable(),
});

type NotIn = Parameters<typeof getFullName>[0] & { id: string };

/** What's said of anybody who can't sign in yet. */
function toInvite(person: NotIn, keys: Awaited<ReturnType<typeof listOpenInvitations>>) {
  const endsAt = keys.find((key) => key.personId === person.id && !isUnsent(key))?.endsAt;
  return { name: getFullName(person), personId: person.id, until: endsAt?.toISOString() ?? null };
}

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

    const jobs = nameJobs(
      people.flatMap(({ roles }) => roles),
      school,
    );

    return people.map((person) => ({
      emails: person.contacts.map(({ address }) => address),
      jobs: jobs.get(person.id) ?? [],
      ...toInvite(person, keys),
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
  alsoChanges: ["contacts", "people"],
  area: "roles",
  input: z.strictObject({
    /** By person, where theirs goes by email next, which a school nobody confirmed does only so often. */
    emails: z.record(z.string(), z.email().toLowerCase()).default({}),
    isNew: z.boolean(),
    personIds: personIdsSchema,
    schoolId: uuidSchema(),
  }),
  name: "inviteStaff",
  output: z.object({
    invited: z.array(invitedSchema),
    /** What the school writes in, since whoever is invited may have no account yet. */
    language: z.string(),
  }),
  run: async ({ actor, db, may, now, school }, { emails, isNew, personIds }) => {
    const people = await listStaffNotIn({ db, now, personIds });
    const toEmail = people.filter(({ id }) => emails[id]);

    // Whoever holds the code gets everything that person's roles open.
    mustHaveTheirRoles({ may, people, school });

    for (const { contacts, id } of toEmail) {
      const email = emails[id] ?? "";

      // It's how to reach them from now on, in place of one that didn't.
      if (!contacts.some(({ address }) => address === email)) {
        // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
        if (await isChildsEmail(db, { address: email, adultId: id })) {
          return refuse("studentEmail");
        }

        // oxlint-disable-next-line no-await-in-loop -- See above.
        await keepEmail({ db, email, personId: id });
      }
    }

    const invited = await makeInvitations({
      db,
      isNew,
      now,
      people: people.map((person) => ({
        email: emails[person.id],
        id: person.id,
        name: getFullName(person),
        roles: person.roles.map(({ role }) => role),
      })),
    });

    await claimEmails({
      count: invited.filter(({ isOnItsWay, personId }) => emails[personId] && !isOnItsWay).length,
      db,
      personId: actor.personId,
      school,
    });

    return {
      after: { people: invited.map(({ name }) => name) },
      before: null,
      output: { invited, language: findSchoolPlace(school).languages[0] ?? "en" },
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

/** One code each for the adults of a class: emailed to whoever has an address, or printed as letters to take home. */
export const inviteFamilies = defineSchoolChange({
  area: "contacts",
  input: z.strictObject({
    /** It goes by email next, so only for the ones the school has an address for. */
    byEmail: z.boolean().default(false),
    classId: uuidSchema(),
    /** Printed for one adult who's here to take it, and not to go home in a bag. */
    inPerson: z.boolean().default(false),
    isNew: z.boolean(),
    personIds: personIdsSchema,
  }),
  name: "inviteFamilies",
  output: z.object({
    invited: z.array(
      invitedSchema.extend({
        children: z.array(childSchema),
        /** Where it goes, when it goes by email. */
        email: z.string().nullable(),
        /** What this adult reads. */
        language: z.string(),
      }),
    ),
    school: z.object({ id: z.string(), name: z.string() }),
  }),
  run: async ({ actor, db, now, school }, { byEmail, classId, inPerson, isNew, personIds }) => {
    const asked = new Set(personIds);

    const everyone = await listFamiliesNotIn({ classId, db, now, school });

    const handedOver = inPerson ? new Set<string>() : await listHandedOver(db, everyone);

    const people = everyone.flatMap((person) => {
      const email = byEmail ? findEmail(person.contacts) : null;
      const isAsked = asked.has(person.id) && !handedOver.has(person.id);
      return isAsked && (email || !byEmail) ? [{ ...person, email }] : [];
    });

    const invited = await makeInvitations({
      db,
      isNew,
      now,
      people: people.map((person) => ({
        email: person.email,
        id: person.id,
        name: getFullName(person),
        roles: [],
      })),
    });

    await claimEmails({
      count: byEmail ? invited.filter(({ isOnItsWay }) => !isOnItsWay).length : 0,
      db,
      personId: actor.personId,
      school,
    });

    return {
      after: { people: invited.map(({ personId }) => personId) },
      before: null,
      output: {
        invited: invited.flatMap((invitation) => {
          const person = people.find(({ id }) => id === invitation.personId);

          return person
            ? [
                {
                  ...invitation,
                  children: person.children.map(({ child, relation }) => ({
                    name: getFullName(child),
                    relation,
                  })),
                  email: person.email,
                  language: pickLanguage({ contacts: person.contacts, person, school }),
                },
              ]
            : [];
        }),
        school: { id: school.id, name: school.name },
      },
    };
  },
  target: ({ classId }) => ({ class: classId }),
});
