import "server-only";
import { type SchoolKey } from "@zoonk/db";
import { returnTry, takeTry } from "../access/daily-tries";
import { type SchoolsDb } from "../access/in-schools";
import { workInSchool } from "../access/work-in-school";
import { isSame, signMailbox } from "../keys/derive-key";
import { findKeyByCode, findKeyByLink } from "../keys/find-key";
import { liveRole } from "../roles/role-rules";
import { findHolder } from "./holder-code";
import { type Adult } from "./join-person";
import { type Offers, readOffers } from "./offers";
import { findAccountId } from "./read-accounts-outside";

/** A printed code as it was typed, or what the square or the email's link holds. */
export type InvitationProof = { code: string } | { link: string };

export type Invitation = {
  /** They joined with it before. Its email is still their way back in. */
  isUsed: boolean;
  keyId: string;
  /** The address it went to, when that email's own link opened it: whoever holds the link has the mailbox. */
  mailbox: string | null;
  personId: string;
  schoolId: string;
} & Offers;

export type NotOpen = "ended" | "notFound" | "otherPerson" | "signedOut" | "tooMany" | "used";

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

/** The key a link names, and the mailbox it went to. The square a school prints names no mailbox. */
async function findLinked(sent: string) {
  const [link = "", signature] = sent.split(".");
  const key = await findKeyByLink({ kind: "invitation", link });
  const email = key && readOffers(key.offers).emailedTo;
  const isTheirs = signature && email && isSame(signMailbox({ email, link }), signature);
  return { key, mailbox: isTheirs ? email : null };
}

type Whose = { mailbox: string; personId: string; schoolId: string };

/** Whether this mailbox's account is that person already. */
async function hasJoined({ mailbox, personId, schoolId }: Whose): Promise<boolean> {
  const userId = await findAccountId(mailbox);

  if (userId === null) {
    return false;
  }

  const login = await workInSchool(schoolId, ({ db }) =>
    db.query.schoolLogins.findFirst({ columns: { id: true }, where: { personId, userId } }),
  );

  return Boolean(login);
}

/** Someone's own invitation, still open. */
export async function findInvitation({
  adult,
  proof,
}: {
  adult: Adult | null;
  proof: InvitationProof;
}): Promise<Invitation | NotOpen> {
  const { key, mailbox } =
    "code" in proof
      ? { key: await findTyped({ adult, code: proof.code }), mailbox: null }
      : await findLinked(proof.link);

  if (typeof key === "string") {
    return key;
  }

  if (!key?.personId) {
    return "notFound";
  }

  const { id: keyId, personId, schoolId } = key;
  const isUsed = key.usedAt !== null;
  const invitation = { isUsed, keyId, mailbox, personId, schoolId, ...readOffers(key.offers) };

  if (key.stoppedAt) {
    return "ended";
  }

  if (isUsed) {
    return mailbox && (await hasJoined({ mailbox, personId, schoolId })) ? invitation : "used";
  }

  if (!key.endsAt || key.endsAt <= new Date()) {
    return "ended";
  }

  // It needed a code when it was made, and there's nowhere left to send that one.
  return invitation.holderId && !(await findHolder(invitation)) ? "ended" : invitation;
}

/**
 * What the person has now is what the invitation was made for, or the same job in more classes. Anyone given another
 * job since needs a new one, made by somebody who may give it: the old code may be in other hands.
 */
export async function isStillTheirs({
  db: own,
  invitation: { isUsed, personId, roles },
}: {
  db: SchoolsDb;
  invitation: Invitation;
}): Promise<boolean> {
  if (isUsed) {
    return true;
  }

  const person = await own.query.schoolPeople.findFirst({
    columns: { mergedIntoId: true },
    where: { id: personId },
    with: { roles: { columns: { role: true }, where: liveRole(new Date()) } },
  });

  return (
    person !== undefined &&
    person.mergedIntoId === null &&
    // All it was for has ended meanwhile, so it opens nothing.
    (roles.length === 0 || person.roles.length > 0) &&
    person.roles.every(({ role }) => roles.includes(role))
  );
}
