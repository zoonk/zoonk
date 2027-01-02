import "server-only";
import { type Filter, foundRow, matching, tables } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getSession } from "../../users/get-session";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolTag } from "../access/school-tags";
import { type FoundTarget } from "../access/targets";
import { type SchoolCaller, getSchoolCaller } from "../access/who";
import { workInSchool } from "../access/work-in-school";
import { NAME_PARTS, getFullName } from "../day/shown-name";
import { writeSchoolHistory } from "../history/write-history";
import { toSchoolSearch } from "../official-schools/official-school";
import { liveRole } from "../roles/role-rules";
import { joinRecords } from "./join-records";

type Invited = { personId: string; schoolId: string };

export type Adult = Extract<SchoolCaller, { kind: "adult" }>;

export async function getAdult(): Promise<Adult | null> {
  const caller = await getSchoolCaller();
  return caller?.kind === "adult" ? caller : null;
}

/** What two records of one person have the same, however each was typed. */
const toNameKey = ({ familyName, givenName }: { familyName: string | null; givenName: string }) =>
  toSchoolSearch(givenName, familyName);

async function getProvenAddress(): Promise<string | null> {
  const session = await getSession();
  return session?.user.emailVerified ? session.user.email.toLowerCase() : null;
}

/** Whether the school wrote this account's own address on the invited record. Paper and links get into other hands. */
export async function isWrittenAsThem({
  address: proven = null,
  db,
  personId,
}: {
  /** The one they just proved is theirs, when it isn't the account's that's signed in. */
  address?: string | null;
  db: SchoolsDb;
  personId: string;
}): Promise<boolean> {
  const address = proven ?? (await getProvenAddress());

  if (!address) {
    return false;
  }

  const where = {
    address,
    channel: "email",
    personId,
    stoppedAt: { isNull: true },
  } satisfies Filter<"contacts">;

  return (await db.$count(tables.contacts, matching.contacts(where))) > 0;
}

/**
 * Whether somebody who's already in the school is this person too. It takes both the same name and a proof: this
 * account's own address on the record, or a right code. Two parents share an address, and the one it happened to
 * can't take it back, so records with different names are the office's to join.
 */
export async function isSamePerson({
  db,
  isProven,
  ownId,
  personId,
}: {
  db: SchoolsDb;
  /** A code sent to the person's own phone or address came back right. */
  isProven: boolean;
  /** Who they are here already. */
  ownId: string;
  personId: string;
}): Promise<boolean> {
  const people = await db.query.schoolPeople.findMany({
    ...NAME_PARTS,
    where: { id: { in: [ownId, personId] } },
  });

  const [own, other] = people.map((one) => toNameKey(one));
  return Boolean(own) && own === other && (isProven || (await isWrittenAsThem({ db, personId })));
}

function toPersonTarget({ personId, schoolId }: Invited): FoundTarget {
  return {
    classId: null,
    classSubjectId: null,
    forEnrollmentIds: [],
    forGradeKey: null,
    id: personId,
    message: null,
    ownerId: null,
    personId,
    schoolId,
    thereIds: null,
  };
}

/**
 * Makes this account that person at the school. Someone who's already there under another record gets what the
 * person has, only when they proved it's them: "otherPerson" saves nothing.
 */
export async function joinPerson({
  adult,
  db,
  isProven,
  personId,
  schoolId,
}: Invited & {
  adult: Adult;
  db: SchoolsDb;
  /** A code sent to the person's own phone or address came back right. */
  isProven: boolean;
}): Promise<"otherPerson" | "ready"> {
  const now = new Date();

  await db
    .insert(tables.schoolLogins)
    .values({ personId, userId: adult.userId })
    .onConflictDoNothing();

  const login = foundRow(
    await db.query.schoolLogins.findFirst({
      where: { schoolId, userId: adult.userId },
      with: { person: NAME_PARTS },
    }),
  );

  const isSomeoneElse = login.personId !== personId;

  // Nothing was saved yet: their login was there before.
  if (isSomeoneElse && !(await isSamePerson({ db, isProven, ownId: login.personId, personId }))) {
    return "otherPerson";
  }

  const actor = { name: getFullName(login.person), personId: login.personId, role: "" };

  const children = isSomeoneElse
    ? await joinRecords({ db, from: personId, now, to: login.personId })
    : [];

  // Whose adult changed is read where custody is, whatever changed it.
  for (const { childId, mayPickUp, maySee } of children) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await writeSchoolHistory({
      db,
      entry: {
        action: "change",
        actor,
        after: { adultId: login.personId, mayPickUp, maySee },
        area: "custody",
        before: { adultId: personId, mayPickUp, maySee },
        capability: "joinSchool",
        target: toPersonTarget({ personId: childId, schoolId }),
      },
    });
  }

  await writeSchoolHistory({
    db,
    entry: {
      action: "change",
      actor,
      after: { joined: true },
      area: "roles",
      before: null,
      capability: "joinSchool",
      target: toPersonTarget({ personId, schoolId }),
    },
  });

  return "ready";
}

export function clearJoined(schoolId: string): void {
  revalidateCacheTags([
    getSchoolTag({ area: "people", schoolId }),
    getSchoolTag({ area: "roles", schoolId }),
  ]);
}

export type JoinedFamily =
  /** Who the account is at that school already. */
  { name: string; status: "otherPerson" } | { status: "joined" | "notFound" };

/**
 * Someone with an account who proved a family's phone or address is theirs: their children join what they already
 * have here, with nobody logging out of anything. Two parents who share it are still two people, so an account
 * becomes one of them: who it is there already, or else the one with its own name, or the first.
 */
export async function joinProvenPerson({
  personIds,
  schoolId,
}: {
  /** Everyone at that phone or address. */
  personIds: readonly string[];
  schoolId: string;
}): Promise<JoinedFamily> {
  const [adult, session] = await Promise.all([getAdult(), getSession()]);

  if (!adult) {
    return { status: "notFound" };
  }

  const joined = await workInSchool(schoolId, async ({ db }): Promise<JoinedFamily> => {
    const login = await db.query.schoolLogins.findFirst({
      where: { schoolId, userId: adult.userId },
      with: { person: NAME_PARTS },
    });

    if (login && personIds.includes(login.personId)) {
      return { status: "joined" };
    }

    const people = await db.query.schoolPeople.findMany({
      columns: { ...NAME_PARTS.columns, id: true },
      where: { id: { in: [...personIds] } },
    });

    const accountName = toSchoolSearch(session?.user.name ?? "");
    const named = people.filter((one) => toNameKey(one) === accountName).map(({ id }) => id);

    for (const personId of login ? personIds : [...named, ...personIds].slice(0, 1)) {
      // A phone proves whose family it is. A job here comes only with an invitation made for it.
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      const roles = await db.$count(
        tables.schoolRoles,
        matching.schoolRoles({ ...liveRole(new Date()), personId }),
      );

      if (
        roles === 0 &&
        // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
        (await joinPerson({ adult, db, isProven: true, personId, schoolId })) === "ready"
      ) {
        return { status: "joined" };
      }
    }

    return login
      ? { name: getFullName(login.person), status: "otherPerson" }
      : { status: "notFound" };
  });

  if (joined?.status === "joined") {
    clearJoined(schoolId);
  }

  return joined ?? { status: "notFound" };
}
