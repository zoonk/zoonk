import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { changeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { splitName } from "../people/split-name";
import { getMySchools } from "../schools/my-schools";
import { emailInvitations } from "./email-invitations";
import { type WhoAsked, getJoinAsks } from "./get-join-asks";
import { isUnwritten } from "./is-unwritten";
import { closeJoinAsk, takeInWhoAsked } from "./join-asks";

const MAX_NAME = 120;

export const inviteWhoAskedInput = z.strictObject({
  as: z.union([
    /**
     * Somebody the school lists already, who keeps the job they have there. An account's name is whatever its owner
     * typed, so for one with only the same name `email` is where the school knows it reaches them.
     */
    z.strictObject({ email: z.email().nullable(), personId: uuidSchema() }),
    z.strictObject({ classId: uuidSchema().nullable(), role: z.string() }),
  ]),
  askId: uuidSchema(),
  schoolId: uuidSchema(),
  /** Whom the screen said it was for, since an account's name and address are its owner's to change. */
  seen: z.strictObject({ email: z.string(), name: z.string() }),
});

function toName(typed: string) {
  const { familyName, givenName } = splitName(typed);
  return { familyName: familyName.slice(0, MAX_NAME), givenName: givenName.slice(0, MAX_NAME) };
}

/** Where the invitation goes, or null for somebody the school can't tell is theirs. */
function toAddress(ask: WhoAsked, listed: { email: string | null; personId: string } | null) {
  if (!listed || ask.known?.personId === listed.personId) {
    return ask.email;
  }

  const alike = ask.alike.find(({ personId }) => personId === listed.personId);
  const { email } = listed;

  return alike && email && !isUnwritten({ email, emails: alike.emails, ownEmail: ask.email })
    ? email
    : null;
}

/**
 * Takes in whoever asked and emails their invitation, to the address that was on the screen. Whom the school lists
 * by that name gets theirs where the school knows them, and where the account is only once the school wrote that
 * address on their page. When the email fails, they wait among the staff to invite.
 */
export async function inviteWhoAsked({
  as,
  askId,
  schoolId,
  seen,
}: z.output<typeof inviteWhoAskedInput>): Promise<SchoolAnswer<{ sent: boolean }>> {
  const [asks, mine] = await Promise.all([getJoinAsks({ schoolId }), getMySchools()]);
  const ask = asks.find(({ id }) => id === askId);
  const school = mine?.schools.find(({ id }) => id === schoolId);

  if (!ask || !school) {
    return { reason: "answered", status: "refused" };
  }

  const listed = "personId" in as ? as : null;
  const email = toAddress(ask, listed);

  if (ask.email !== seen.email || ask.name !== seen.name || !email) {
    return { reason: "changed", status: "refused" };
  }

  const taken =
    "personId" in as
      ? await changeSchool(closeJoinAsk, { askId, isClosed: true, schoolId })
      : await changeSchool(takeInWhoAsked, {
          ...as,
          askId,
          schoolId,
          studentId: null,
          who: toName(ask.name),
        });

  if (taken.status !== "ready") {
    return taken;
  }

  const personId = "personId" in taken.data ? taken.data.personId : listed?.personId;

  const mailed = await emailInvitations({
    people: personId ? [{ email, personId }] : [],
    school: school.name,
    schoolId,
  });

  return {
    data: { sent: mailed.status === "ready" && mailed.data.unsent.length === 0 },
    status: "ready",
  };
}
