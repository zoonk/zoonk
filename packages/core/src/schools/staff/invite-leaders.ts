import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { type Filter, db, foundRow, matching, sql, tables } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { type StaffSessionRefusal } from "../../staff/_utils/staff-session";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { type StaffWriteHold } from "../../staff/staff-write-hold";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { getSchoolTag } from "../access/school-tags";
import { workInSchool } from "../access/work-in-school";
import { getFullName } from "../day/shown-name";
import { writeSchoolHistory } from "../history/write-history";
import { readPersonName } from "../imports/read-person-name";
import { type Invited, makeInvitations } from "../invitations/make-invitations";
import { getInvitationUrl, sendInvitations } from "../invitations/send-invitations";
import { stopKeys } from "../keys/live-keys";
import { toSchoolSearch } from "../official-schools/official-school";
import { canSomeoneGiveRoles, liveRole } from "../roles/role-rules";
import { getSchoolsApp } from "../schools-app";
import { findSchoolPlace } from "../schools/school-place";
import { LEADER_ROLES, listLeaders } from "./leaders";

const MOST_AT_ONCE = 400;
const MAX_NAME = 120;

const inviteLeadersSchema = z
  .array(
    z.strictObject({
      /** Without one, their code is printed. */
      email: z.email().max(MAX_NAME).toLowerCase().nullable(),
      name: z.string().trim().min(1).max(MAX_NAME),
      schoolId: uuidSchema(),
    }),
  )
  .min(1)
  .max(MOST_AT_ONCE);

type Leader = z.output<typeof inviteLeadersSchema>[number];

/** What a school's own paper needs: their name, the code, and what a camera reads. */
export type InvitedLeader = Pick<Invited, "code" | "name"> & {
  scans: string;
  school: {
    color: string | null;
    crestUrl: string | null;
    id: string;
    name: string;
    place: string;
  };
  /** `failed`: the email didn't go, so there's still the code. */
  sent: "emailed" | "failed" | "toPrint";
  until: string;
};

export type InviteLeadersResult =
  | StaffSessionRefusal
  | StaffWriteHold
  | { status: "invalid" }
  /** `skipped` are places somebody already runs, who invites the rest, and ones that are gone. */
  | { invited: InvitedLeader[]; skipped: string[]; status: "invited" };

type Person = Awaited<ReturnType<typeof listLeaders>>[number];
type NewPerson = { db: SchoolsDb; kind: keyof typeof LEADER_ROLES; language: string; name: string };

/** Somebody new, with the one role and nothing else. */
async function addLeader({ db: client, kind, language, name }: NewPerson) {
  const read = readPersonName({ language, text: name }) ?? {
    calledName: null,
    familyName: null,
    givenName: name,
  };

  const person = foundRow(
    await client
      .insert(tables.schoolPeople)
      .values({ ...read, searchName: toSchoolSearch(read.givenName, read.familyName) })
      .returning(),
  );

  const role = foundRow(
    await client
      .insert(tables.schoolRoles)
      .values({ personId: person.id, reach: kind, role: LEADER_ROLES[kind] })
      .returning(),
  );

  return { id: person.id, name: getFullName(person), roleIds: [role.id] };
}

/**
 * The address we were given last is the only one their school keeps, or none for a printed code. Says whether
 * it changed: a code is only for whom it went to, so another address, or paper, gets another.
 */
async function keepEmail({
  db: client,
  email,
  personId,
}: {
  db: SchoolsDb;
  email: string | null;
  personId: string;
}): Promise<boolean> {
  const own = { channel: "email", personId } satisfies Filter<"contacts">;

  const live = await client.query.contacts.findMany({
    columns: { address: true },
    where: { ...own, stoppedAt: { isNull: true } },
  });

  if (live.length <= 1 && (live[0]?.address ?? null) === email) {
    return false;
  }

  await client
    .update(tables.contacts)
    .set({ stoppedAt: new Date() })
    .where(matching.contacts({ ...own, stoppedAt: { isNull: true } }));

  if (email) {
    await client
      .insert(tables.contacts)
      .values({ ...own, address: email })
      .onConflictDoNothing();

    // One they had before comes back.
    await client
      .update(tables.contacts)
      .set({ stoppedAt: null })
      .where(matching.contacts({ ...own, address: email }));
  }

  return true;
}

/** Whoever we invited before somebody else: their code opens nothing, and they run nothing. */
async function takeBack({
  db: client,
  now,
  people,
}: {
  db: SchoolsDb;
  now: Date;
  people: readonly Person[];
}): Promise<void> {
  for (const { id } of people) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await stopKeys({ db: client, kind: "invitation", now, owner: { personId: id } });
  }

  await client
    .update(tables.schoolRoles)
    .set({ endsAt: now })
    .where(
      matching.schoolRoles({
        ...liveRole(now),
        id: { in: people.flatMap(({ roles }) => roles.map(({ id }) => id)) },
      }),
    );
}

/** Somebody signed in runs this place already, or could say who does. */
async function isRun({
  db: client,
  now,
  people,
  school,
}: {
  db: SchoolsDb;
  now: Date;
  people: readonly Person[];
  school: SchoolFacts;
}): Promise<boolean> {
  return (
    people.some(({ logins }) => logins.length > 0) ||
    (await canSomeoneGiveRoles({ db: client, now, school }))
  );
}

/** The same person when we invite them again. */
function findKnown(people: readonly Person[], name: string) {
  const known = people.find(
    (person) => normalizeString(getFullName(person)) === normalizeString(name),
  );

  return (
    known && { id: known.id, name: getFullName(known), roleIds: known.roles.map(({ id }) => id) }
  );
}

type Made = { invitation: Invited; language: string; school: SchoolFacts };

/** Null where somebody already runs it: they invite the rest, and we don't add ourselves a way in. */
async function makeLeader(leader: Leader): Promise<Made | null> {
  return workInSchool(leader.schoolId, async ({ db: client, school }) => {
    if (school.kind === "solo") {
      return null;
    }

    // Two of our team at once take turns here, so one school doesn't get two of the same person.
    await client.execute(
      sql`SELECT 1 FROM schools WHERE id = ${school.id}::uuid FOR NO KEY UPDATE`,
    );

    const people = await listLeaders(client, [school.id]);

    const now = new Date();

    if (await isRun({ db: client, now, people, school })) {
      return null;
    }

    const [language = "en"] = findSchoolPlace(school).languages;
    const { email, name } = leader;
    const added = { db: client, kind: school.kind, language, name };
    const person = findKnown(people, name) ?? (await addLeader(added));

    await takeBack({ db: client, now, people: people.filter(({ id }) => id !== person.id) });
    const isNew = await keepEmail({ db: client, email, personId: person.id });
    const [invitation] = await makeInvitations({ db: client, isNew, now, people: [person] });

    if (!invitation) {
      throw new Error(`No invitation was made for who runs ${school.id}`);
    }

    await writeSchoolHistory({
      db: client,
      entry: {
        action: "change",
        actor: { name: "Zoonk", personId: null, role: "" },
        after: { name: person.name, role: LEADER_ROLES[school.kind] },
        area: "roles",
        before: null,
        capability: "inviteSchoolLeaders",
        target: {
          classId: null,
          classSubjectId: null,
          forEnrollmentIds: [],
          forGradeKey: null,
          id: person.id,
          message: null,
          ownerId: null,
          personId: person.id,
          schoolId: school.id,
          thereIds: null,
        },
      },
    });

    return { invitation, language, school };
  });
}

function toSent(mail: { unsent: string[] } | null): InvitedLeader["sent"] {
  if (!mail) {
    return "toPrint";
  }

  return mail.unsent.length > 0 ? "failed" : "emailed";
}

async function send({
  email,
  made: { invitation, language, school },
}: {
  email: string | null;
  made: Made;
}): Promise<InvitedLeader> {
  const app = getSchoolsApp();
  const { code, link, name, personId, until } = invitation;

  const mail = email
    ? await sendInvitations({
        app,
        emails: new Map([[personId, email]]),
        invited: [invitation],
        language,
        school: school.name,
      })
    : null;

  return {
    code,
    name,
    scans: getInvitationUrl({ app, link }),
    school: {
      color: school.color,
      crestUrl: school.crestUrl,
      id: school.id,
      name: school.name,
      place: school.place,
    },
    sent: toSent(mail),
    until,
  };
}

/**
 * Our team gives a school's principal, or a town's office, their first role and its invitation: the same kind
 * a school makes for its own staff. It takes a passkey, since whoever holds it can open the school.
 */
export async function inviteSchoolLeaders({
  approval,
  sent,
}: {
  approval?: PasskeyAssertion;
  sent: unknown;
}): Promise<InviteLeadersResult> {
  const parsed = inviteLeadersSchema.safeParse(sent);

  const gate = await approveStaffWrite({
    approval,
    write: { kind: "inviteSchoolLeaders", people: JSON.stringify(parsed.data ?? null) },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  if (!parsed.success) {
    return { status: "invalid" };
  }

  const invited: InvitedLeader[] = [];
  const skipped: string[] = [];

  for (const leader of parsed.data) {
    // oxlint-disable-next-line no-await-in-loop -- Each school is a transaction of its own, one at a time.
    const made = await makeLeader(leader);

    if (made) {
      // oxlint-disable-next-line no-await-in-loop -- An email follows its own school's save.
      invited.push(await send({ email: leader.email, made }));
    } else {
      skipped.push(leader.schoolId);
    }
  }

  const schoolIds = invited.map(({ school }) => school.id);

  // Whoever asked to get in has our answer.
  await db
    .update(tables.schools)
    .set({ joinAskedAt: null, joinAskedById: null })
    .where(matching.schools({ id: { in: [...schoolIds] } }));

  revalidateCacheTags(
    schoolIds.flatMap((schoolId) => [
      getSchoolTag({ area: "people", schoolId }),
      getSchoolTag({ area: "roles", schoolId }),
    ]),
  );

  return { invited, skipped, status: "invited" };
}
