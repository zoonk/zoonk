import "server-only";
import { type SchoolKey, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { returnTry, takeTry } from "../access/daily-tries";
import { type SchoolsDb } from "../access/in-schools";
import { workInSchool } from "../access/work-in-school";
import { beginTrialOnEntry } from "../billing/start-trial";
import { NAME_PARTS, getFirstName, getFullName } from "../day/shown-name";
import { findKeyByCode, findKeyByLink } from "../keys/find-key";
import { getSchoolRole } from "../roles/role-list";
import { liveRole } from "../roles/role-rules";
import { type HolderAnswer, checkHolder, findHolder } from "./holder-code";
import {
  type Adult,
  clearJoined,
  getAdult,
  isSamePerson,
  isWrittenAsThem,
  joinPerson,
} from "./join-person";
import { type Offers, readOffers } from "./offers";

/** A printed code as it was typed, or what the square or the email's link holds. */
export type InvitationProof = { code: string } | { link: string };

type Invitation = { keyId: string; personId: string; schoolId: string } & Offers;

type NotOpen = "ended" | "notFound" | "otherPerson" | "signedOut" | "tooMany" | "used";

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

  if (key.stoppedAt || !key.endsAt || key.endsAt <= new Date()) {
    return "ended";
  }

  const { id: keyId, personId, schoolId } = key;
  const invitation = { keyId, personId, schoolId, ...readOffers(key.offers) };

  // It needed a code when it was made, and there's nowhere left to send that one.
  return invitation.holderId && !(await findHolder(invitation)) ? "ended" : invitation;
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
  const person = await db.query.schoolPeople.findFirst({
    columns: { mergedIntoId: true },
    where: { id: personId },
    with: { roles: { columns: { id: true }, where: liveRole(new Date()) } },
  });

  return (
    person !== undefined &&
    person.mergedIntoId === null &&
    // All it was for has ended meanwhile, so it opens nothing.
    (roleIds.length === 0 || person.roles.length > 0) &&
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

  const ownId = adult?.places.find((place) => place.schoolId === schoolId)?.personId ?? personId;
  const holder = ownId === personId ? null : await findHolder(found);

  const invitation = await workInSchool(schoolId, async ({ db, school }) => {
    if (!(await isStillTheirs({ db, invitation: found }))) {
      return "ended" as const;
    }

    // One we can send a code to proves it that way when they join.
    if (
      ownId !== personId &&
      !(await isSamePerson({ db, isProven: holder !== null, ownId, personId }))
    ) {
      return "otherPerson" as const;
    }

    const person = foundRow(
      await db.query.schoolPeople.findFirst({
        where: { id: personId },
        with: {
          children: { where: { maySee: true }, with: { child: NAME_PARTS } },
          roles: { columns: { role: true }, where: liveRole(new Date()) },
        },
      }),
    );

    return {
      children: person.children.map(({ child, relation }) => ({
        name: getFirstName(child),
        relation,
      })),
      isIn: adult?.places.some((place) => place.personId === personId) ?? false,
      isSignedIn: adult !== null,
      person: getFullName(person),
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

async function takeInvitation({
  adult,
  db,
  invitation,
  isProven,
}: {
  adult: Adult;
  db: SchoolsDb;
  invitation: Invitation;
  isProven: boolean;
}): Promise<"ended" | "otherPerson" | "ready" | "used"> {
  const { keyId, personId, schoolId } = invitation;
  const now = new Date();

  if (!(await isStillTheirs({ db, invitation }))) {
    return "ended";
  }

  // Held first, so of two people with one code only one gets in.
  await db.execute(sql`SELECT 1 FROM school_keys WHERE id = ${keyId}::uuid FOR UPDATE`);

  const open = await db.$count(
    tables.schoolKeys,
    matching.schoolKeys({
      endsAt: { gt: now },
      id: keyId,
      stoppedAt: { isNull: true },
      usedAt: { isNull: true },
    }),
  );

  if (open === 0) {
    return "used";
  }

  const joined = await joinPerson({ adult, db, isProven, personId, schoolId });

  if (joined === "ready") {
    await db.update(tables.schoolKeys).set({ usedAt: now }).where(eq(tables.schoolKeys.id, keyId));
  }

  return joined;
}

/** Joins the invited person to the account that's signed in. */
export async function joinSchool(
  proof: InvitationProof,
  /** What was sent to the person's own phone or address, once it's asked for. */
  code: string | null = null,
): Promise<
  | Extract<HolderAnswer, { status: "codeGone" | "codeNeeded" | "codeWrong" }>
  | { schoolId: string; status: "ready" }
  | { status: NotOpen }
> {
  const adult = await getAdult();

  if (!adult) {
    return { status: "signedOut" };
  }

  const found = await findInvitation({ adult, proof });

  if (typeof found === "string") {
    return { status: found };
  }

  const { holderId, keyId, personId, schoolId } = found;

  // The school wrote this very account's address on them, which is what a code would prove.
  const isWritten = await workInSchool(schoolId, ({ db }) => isWrittenAsThem({ db, personId }));

  const holder: HolderAnswer = isWritten
    ? { status: "notNeeded" }
    : await checkHolder({ code, holderId, keyId, personId, schoolId });

  if (holder.status !== "notNeeded" && holder.status !== "proven") {
    return holder;
  }

  const isProven = holder.status === "proven";

  const taken = await workInSchool(schoolId, ({ db }) =>
    takeInvitation({ adult, db, invitation: found, isProven }),
  );

  if (taken !== "ready") {
    return { status: taken ?? "notFound" };
  }

  await beginTrialOnEntry({ schoolId, userId: adult.userId });
  clearJoined(schoolId);
  return { schoolId, status: "ready" };
}
