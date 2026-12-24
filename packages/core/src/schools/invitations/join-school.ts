import "server-only";
import { type SchoolKey } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getSession } from "../../users/get-session";
import { returnTry, takeTry } from "../access/daily-tries";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolTag } from "../access/school-tags";
import { type FoundTarget } from "../access/targets";
import { type SchoolCaller, getSchoolCaller } from "../access/who";
import { workInSchool } from "../access/work-in-school";
import { writeSchoolHistory } from "../history/write-history";
import { findKeyByCode, findKeyByLink } from "../keys/find-key";
import { toFirstName, toFullName } from "../keys/key-students";
import { getSchoolRole } from "../roles/role-list";
import { liveRole } from "../roles/role-rules";
import { readOffers } from "./offers";

/** A printed code as it was typed, or what the square or the email's link holds. */
export type InvitationProof = { code: string } | { link: string };

type Invitation = { keyId: string; personId: string; roleIds: string[]; schoolId: string };

type NotOpen = "ended" | "notFound" | "otherPerson" | "signedOut" | "tooMany" | "used";

const NAMES = { calledName: true, familyName: true, givenName: true } as const;

type Adult = Extract<SchoolCaller, { kind: "adult" }>;

async function getAdult(): Promise<Adult | null> {
  const caller = await getSchoolCaller();
  return caller?.kind === "adult" ? caller : null;
}

/** Six typed letters can be guessed, so an account gets only so many wrong ones a day. */
const WRONG_CODES_A_DAY = 10;

/** A typed code is looked up only for an account, and only while it has tries left. */
async function findTyped({
  adult,
  code,
}: {
  adult: Adult | null;
  code: string;
}): Promise<SchoolKey | "signedOut" | "tooMany" | null> {
  if (!adult) {
    return "signedOut";
  }

  const key = `school-invitation-tries:${adult.userId}`;
  const tryId = await takeTry({ key, limit: WRONG_CODES_A_DAY });

  if (!tryId) {
    return "tooMany";
  }

  const found = await findKeyByCode({ code, kind: "invitation" });

  if (found) {
    await returnTry(tryId);
  }

  return found;
}

/**
 * Whether the school wrote this account's own address on the invited record. Paper and links get into other
 * hands, and whoever is already in the school under another record would take this person's children with them.
 */
async function isWrittenAsThem({
  db,
  personId,
}: {
  db: SchoolsDb;
  personId: string;
}): Promise<boolean> {
  const session = await getSession();

  if (!session?.user.emailVerified) {
    return false;
  }

  const address = session.user.email.toLowerCase();
  const where = { address, channel: "email" as const, personId, stoppedAt: null };
  return (await db.contact.count({ where })) > 0;
}

/** Someone's own code, still open. */
async function findInvitation({
  adult,
  proof,
}: {
  adult: Adult | null;
  proof: InvitationProof;
}): Promise<Invitation | NotOpen> {
  const key =
    "code" in proof
      ? await findTyped({ adult, code: proof.code })
      : await findKeyByLink({ kind: "invitation", link: proof.link });

  if (typeof key === "string") {
    return key;
  }

  if (!key?.personId) {
    return "notFound";
  }

  if (key.usedAt) {
    return "used";
  }

  return key.stoppedAt || !key.endsAt || key.endsAt <= new Date()
    ? "ended"
    : {
        keyId: key.id,
        personId: key.personId,
        roleIds: readOffers(key.offers),
        schoolId: key.schoolId,
      };
}

/**
 * What the person has now is what the invitation was made for. Anyone given a role since needs a new one,
 * made by somebody who may give that role: the old code may be in other hands.
 */
async function isStillTheirs({
  db,
  invitation: { personId, roleIds },
}: {
  db: SchoolsDb;
  invitation: Invitation;
}): Promise<boolean> {
  const person = await db.schoolPerson.findUnique({
    select: { mergedIntoId: true, roles: { select: { id: true }, where: liveRole(new Date()) } },
    where: { id: personId },
  });

  return (
    person !== null &&
    person.mergedIntoId === null &&
    person.roles.every(({ id }) => roleIds.includes(id))
  );
}

export type SeenInvitation = {
  /** Adults see whose family they're in. */
  children: { name: string; relation: string }[];
  /** This account is already that person here, so there's nothing to join. */
  isIn: boolean;
  isSignedIn: boolean;
  person: string;
  roles: { name: string | null; role: string }[];
  school: { color: string | null; crestUrl: string | null; name: string };
};

/** Who an invitation is for and where, before anything is saved. */
export async function seeInvitation(
  proof: InvitationProof,
): Promise<{ invitation: SeenInvitation; status: "ready" } | { status: NotOpen }> {
  const adult = await getAdult();
  const found = await findInvitation({ adult, proof });

  if (typeof found === "string") {
    return { status: found };
  }

  const { personId, schoolId } = found;

  const isSomeoneElse = adult?.places.some(
    (place) => place.schoolId === schoolId && place.personId !== personId,
  );

  const invitation = await workInSchool(schoolId, async ({ db, school }) => {
    if (!(await isStillTheirs({ db, invitation: found }))) {
      return "ended" as const;
    }

    if (isSomeoneElse && !(await isWrittenAsThem({ db, personId }))) {
      return "otherPerson" as const;
    }

    const person = await db.schoolPerson.findUniqueOrThrow({
      include: {
        children: { include: { child: { select: NAMES } }, where: { maySee: true } },
        roles: { select: { role: true }, where: liveRole(new Date()) },
      },
      where: { id: personId },
    });

    return {
      children: person.children.map(({ child, relation }) => ({
        name: toFirstName(child),
        relation,
      })),
      isIn: adult?.places.some((place) => place.personId === personId) ?? false,
      isSignedIn: adult !== null,
      person: toFullName(person),
      roles: [...new Set(person.roles.map(({ role }) => role))].map((role) => ({
        name: getSchoolRole({ role, school }).name,
        role,
      })),
      school: { color: school.color, crestUrl: school.crestUrl, name: school.name },
    };
  });

  return typeof invitation === "object" && invitation
    ? { invitation, status: "ready" }
    : { status: invitation ?? "ended" };
}

/**
 * Someone who's already in the school under another record, such as a teacher whose child studies there. All
 * that the invited record was for goes to the one they sign in with, so they're one person here. Says which
 * children came along.
 */
async function joinRecords({
  db,
  from,
  now,
  to,
}: {
  db: SchoolsDb;
  from: string;
  now: Date;
  to: string;
}) {
  const [roles, ownRoles, children, ownChildren, contacts, ownContacts] = [
    await db.schoolRole.findMany({ where: { ...liveRole(now), personId: from } }),
    await db.schoolRole.findMany({ where: { endsAt: null, personId: to } }),
    await db.guardian.findMany({ where: { adultId: from } }),
    await db.guardian.findMany({ where: { adultId: to } }),
    await db.contact.findMany({ where: { personId: from } }),
    await db.contact.findMany({ where: { personId: to } }),
  ];

  const newRoles = roles.filter(
    (role) =>
      !ownRoles.some(
        (own) =>
          own.role === role.role &&
          own.reach === role.reach &&
          own.classId === role.classId &&
          own.classSubjectId === role.classSubjectId &&
          own.studentId === role.studentId,
      ),
  );

  const newChildren = children.filter(
    ({ childId }) => childId !== to && !ownChildren.some((own) => own.childId === childId),
  );

  const newContacts = contacts.filter(
    ({ address, channel }) =>
      !ownContacts.some((own) => own.address === address && own.channel === channel),
  );

  await db.schoolRole.updateMany({
    data: { personId: to },
    where: { id: { in: newRoles.map(({ id }) => id) } },
  });

  await db.guardian.updateMany({
    data: { adultId: to },
    where: { id: { in: newChildren.map(({ id }) => id) } },
  });

  await db.contact.updateMany({
    data: { personId: to },
    where: { id: { in: newContacts.map(({ id }) => id) } },
  });

  await db.schoolPerson.update({ data: { mergedIntoId: to }, where: { id: from } });
  return newChildren;
}

function toPersonTarget({
  personId,
  schoolId,
}: Pick<Invitation, "personId" | "schoolId">): FoundTarget {
  return {
    classId: null,
    classSubjectId: null,
    forEnrollmentIds: [],
    id: personId,
    personId,
    recipientId: null,
    schoolId,
  };
}

async function takeInvitation({
  adult,
  db,
  invitation,
}: {
  adult: Adult;
  db: SchoolsDb;
  invitation: Invitation;
}): Promise<"ended" | "otherPerson" | "ready" | "used"> {
  const { keyId, personId, schoolId } = invitation;
  const now = new Date();

  if (!(await isStillTheirs({ db, invitation }))) {
    return "ended";
  }

  // Held first, so of two people with one code only one gets in.
  await db.$queryRaw`SELECT 1 FROM school_keys WHERE id = ${keyId}::uuid FOR UPDATE`;

  const open = await db.schoolKey.count({
    where: { endsAt: { gt: now }, id: keyId, stoppedAt: null, usedAt: null },
  });

  if (open === 0) {
    return "used";
  }

  await db.schoolLogin.createMany({
    data: { personId, userId: adult.userId },
    skipDuplicates: true,
  });

  const login = await db.schoolLogin.findUniqueOrThrow({
    include: { person: { select: NAMES } },
    where: { userSchool: { schoolId, userId: adult.userId } },
  });

  const isSomeoneElse = login.personId !== personId;

  // Nothing was saved yet: their login was there before.
  if (isSomeoneElse && !(await isWrittenAsThem({ db, personId }))) {
    return "otherPerson";
  }

  await db.schoolKey.updateMany({ data: { usedAt: now }, where: { id: keyId } });
  const actor = { name: toFullName(login.person), personId: login.personId, role: "" };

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
      target: toPersonTarget(invitation),
    },
  });

  return "ready";
}

/** Joins the invited person to the account that's signed in. */
export async function joinSchool(
  proof: InvitationProof,
): Promise<{ schoolId: string; status: "ready" } | { status: NotOpen }> {
  const adult = await getAdult();

  if (!adult) {
    return { status: "signedOut" };
  }

  const found = await findInvitation({ adult, proof });

  if (typeof found === "string") {
    return { status: found };
  }

  const { schoolId } = found;

  const taken = await workInSchool(schoolId, ({ db }) =>
    takeInvitation({ adult, db, invitation: found }),
  );

  if (taken !== "ready") {
    return { status: taken ?? "notFound" };
  }

  revalidateCacheTags([
    getSchoolTag({ area: "people", schoolId }),
    getSchoolTag({ area: "roles", schoolId }),
  ]);

  return { schoolId, status: "ready" };
}
