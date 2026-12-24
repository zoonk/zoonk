import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { openOn } from "../access/school-day";
import { type SchoolFacts } from "../access/school-facts";
import { deriveCode, makeKeyLink } from "../keys/derive-key";
import { toFullName } from "../keys/key-students";
import { ensureKeys, listLiveKeys, stopKeys } from "../keys/live-keys";
import { openChannels } from "../messages/channels/open-channels";
import { listWaysToReach } from "../messages/plan-delivery";
import { TOWN_ROLE, getSchoolRole } from "../roles/role-list";
import { type May, liveRole, mustNotGiveMore } from "../roles/role-rules";
import { type Offers, readOffers } from "./offers";

const INVITATION_DAYS = 14;
/** A large school's whole staff at once. */
const MOST_AT_ONCE = 400;

const NAMES = { calledName: true, familyName: true, givenName: true } as const;

/** Someone with nothing to sign in with yet, whom the school already knows. */
const NOT_IN = { logins: { none: {} }, mergedIntoId: null } as const;

function listStaffNotIn({
  db,
  now,
  personIds,
}: {
  db: SchoolsDb;
  now: Date;
  personIds?: readonly string[];
}) {
  return db.schoolPerson.findMany({
    include: {
      children: { select: { id: true }, where: { maySee: true } },
      contacts: { select: { address: true }, where: { channel: "email", stoppedAt: null } },
      roles: {
        include: {
          classSubject: { select: { schoolClass: { select: { name: true } } } },
          schoolClass: { select: { name: true } },
        },
        where: liveRole(now),
      },
    },
    orderBy: { searchName: "asc" },
    where: {
      ...NOT_IN,
      ...(personIds && { id: { in: [...personIds] } }),
      roles: { some: liveRole(now) },
    },
  });
}

const roleNameSchema = z.object({ name: z.string().nullable(), role: z.string() });

const staffSchema = z.object({
  classNames: z.array(z.string()),
  email: z.string().nullable(),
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
    const owners = people.map(({ id }) => ({ personId: id }));
    const keys = await listLiveKeys({ db, kind: "invitation", now, owners });

    return people.map((person) => ({
      classNames: [
        ...new Set(
          person.roles.flatMap(
            ({ classSubject, schoolClass }) =>
              schoolClass?.name ?? classSubject?.schoolClass.name ?? [],
          ),
        ),
      ],
      email: person.contacts[0]?.address ?? null,
      name: toFullName(person),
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

const invitedSchema = z.object({
  code: z.string(),
  link: z.string(),
  name: z.string(),
  personId: z.string(),
  until: z.iso.datetime(),
});

type Invited = z.infer<typeof invitedSchema>;

type Invitee = { id: string; name: string; roleIds: readonly string[] };

/** Whoever got another role since their code was made needs a new one: the old one doesn't open it. */
async function stopOutdated({
  db,
  isNew,
  now,
  people,
}: {
  db: SchoolsDb;
  isNew: boolean;
  now: Date;
  people: readonly Invitee[];
}): Promise<void> {
  const owners = people.map(({ id }) => ({ personId: id }));
  const keys = await listLiveKeys({ db, kind: "invitation", now, owners });

  const outdated = people.filter(({ id, roleIds }) => {
    const own = keys.filter(({ personId }) => personId === id);
    const offered = new Set(own.flatMap((key) => readOffers(key.offers)));
    return isNew || roleIds.some((roleId) => !offered.has(roleId));
  });

  for (const { id } of outdated) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await stopKeys({ db, kind: "invitation", now, owner: { personId: id } });
  }
}

/** The same code while it lasts, so a page printed twice is one page. */
async function makeInvitations({
  db,
  isNew,
  now,
  people,
}: {
  db: SchoolsDb;
  isNew: boolean;
  now: Date;
  people: readonly Invitee[];
}): Promise<Invited[]> {
  await stopOutdated({ db, isNew, now, people });
  const endsAt = new Date(now.getTime() + INVITATION_DAYS * MS_PER_DAY);

  const owners = people.map(({ id, roleIds }) => ({
    offers: { roleIds: [...roleIds] } satisfies Offers,
    personId: id,
  }));

  await ensureKeys({ db, endsAt, kind: "invitation", now, owners });
  const keys = await listLiveKeys({ db, kind: "invitation", now, owners });

  return people.flatMap(({ id, name }) => {
    const key = keys.find(({ personId }) => personId === id);

    return key?.endsAt
      ? [
          {
            code: deriveCode(key),
            link: makeKeyLink(key),
            name,
            personId: id,
            until: key.endsAt.toISOString(),
          },
        ]
      : [];
  });
}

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

/** One code each for people the school already lists, to send or to print. */
export const inviteStaff = defineSchoolChange({
  area: "roles",
  input: z.strictObject({ isNew: z.boolean(), personIds: personIdsSchema, schoolId: uuidSchema() }),
  name: "inviteStaff",
  output: z.object({ invited: z.array(invitedSchema) }),
  run: async ({ db, may, now, school }, { isNew, personIds }) => {
    const people = await listStaffNotIn({ db, now, personIds });

    // Whoever holds the code gets everything that person's roles open.
    mustHaveTheirRoles({ may, people, school });

    const invited = await makeInvitations({
      db,
      isNew,
      now,
      people: people.map((person) => ({
        id: person.id,
        name: toFullName(person),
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

const childSchema = z.object({ name: z.string(), relation: z.string() });

/**
 * Whether a letter may go home in a child's bag. Not when nothing else could tell whose hands it's in: we can't
 * send this adult a code, and another adult of the same child may not see them.
 */
function mayGoHome({ children, contacts }: Pick<FamilyNotIn, "children" | "contacts">): boolean {
  const canBeAsked =
    listWaysToReach({ channels: new Set(openChannels().keys()), contacts }).length > 0;

  return canBeAsked || children.every(({ child }) => child.adults.every(({ maySee }) => maySee));
}

type FamilyNotIn = Awaited<ReturnType<typeof listFamiliesNotIn>>[number];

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
  const inClass = { some: { AND: openOn({ now, schools: [school] }), classId } };

  return db.schoolPerson.findMany({
    include: {
      children: {
        include: { child: { select: { ...NAMES, adults: { select: { maySee: true } } } } },
        where: { child: { enrollments: inClass }, maySee: true },
      },
      contacts: true,
    },
    orderBy: { searchName: "asc" },
    where: {
      ...NOT_IN,
      children: { some: { child: { enrollments: inClass }, maySee: true } },
      // An adult with a job here too gets that job with the code, so they're invited with the staff.
      roles: { none: liveRole(now) },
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

    const owners = people.map(({ id }) => ({ personId: id }));
    const keys = await listLiveKeys({ db, kind: "invitation", now, owners });

    return people.map((person) => ({
      children: person.children.map(({ child, relation }) => ({
        name: toFullName(child),
        relation,
      })),
      goesHome: mayGoHome(person),
      name: toFullName(person),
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
    const people = everyone.filter(
      (person) => asked.has(person.id) && (inPerson || mayGoHome(person)),
    );

    const invited = await makeInvitations({
      db,
      isNew,
      now,
      people: people.map((person) => ({ id: person.id, name: toFullName(person), roleIds: [] })),
    });

    return {
      after: { people: invited.map(({ name }) => name) },
      before: null,
      output: {
        invited: invited.map((invitation) => ({
          ...invitation,
          children: (people.find(({ id }) => id === invitation.personId)?.children ?? []).map(
            ({ child, relation }) => ({ name: toFullName(child), relation }),
          ),
        })),
      },
    };
  },
  target: ({ classId }) => ({ class: classId }),
});
