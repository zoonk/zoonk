import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { changeSchool } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { getMySchools } from "../schools/my-schools";
import { emailInvitations } from "./email-invitations";
import { getJoinAsks } from "./get-join-asks";
import { closeJoinAsk, takeInWhoAsked } from "./join-asks";

const MAX_NAME = 120;

export const inviteWhoAskedInput = z.strictObject({
  as: z.union([
    /** Somebody the school lists already, who keeps the job they have there. */
    z.strictObject({ personId: uuidSchema() }),
    z.strictObject({ classId: uuidSchema().nullable(), role: z.string() }),
  ]),
  askId: uuidSchema(),
  schoolId: uuidSchema(),
  /** Whom the screen said it was for, since an account's name and address are its owner's to change. */
  seen: z.strictObject({ email: z.string(), name: z.string() }),
});

function splitName(name: string) {
  const [givenName = "", ...rest] = name.split(/\s+/u);
  return { familyName: rest.join(" ").slice(0, MAX_NAME), givenName: givenName.slice(0, MAX_NAME) };
}

/**
 * Takes in whoever asked and emails their invitation, to the address that was on the screen and nowhere
 * else. When the email fails, they wait among the staff to invite.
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

  const listed = "personId" in as ? as.personId : null;
  const isListed = [ask.known, ...ask.alike].some((one) => one?.personId === listed);

  if (ask.email !== seen.email || ask.name !== seen.name || (listed && !isListed)) {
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
          who: splitName(ask.name),
        });

  if (taken.status !== "ready") {
    return taken;
  }

  const personId = "personId" in taken.data ? taken.data.personId : listed;

  const mailed = await emailInvitations({
    people: personId ? [{ email: ask.email, personId }] : [],
    school: school.name,
    schoolId,
  });

  return {
    data: { sent: mailed.status === "ready" && mailed.data.unsent.length === 0 },
    status: "ready",
  };
}
