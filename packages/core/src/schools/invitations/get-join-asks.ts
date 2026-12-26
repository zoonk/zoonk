import "server-only";
import { normalizeEmailAddress, normalizeString } from "@zoonk/utils/string";
import { type z } from "zod";
import { askSchool } from "../access/run-school-capability";
import { seeStaffToInvite } from "./invite";
import { type JoinAsk, listJoinAsks } from "./join-asks";

type Listed = z.output<typeof seeStaffToInvite.output>[number];
type Alike = Pick<Listed, "classNames" | "emails" | "name" | "personId" | "roles">;

export type WhoAsked = JoinAsk & {
  /**
   * Whom the school lists by that name and can't get in yet. An account's name is whatever its owner typed,
   * so a person decides whether it's them.
   */
  alike: Alike[];
  /** The one whose address the school wrote down itself, which only they can have asked from. */
  known: Alike | null;
};

/** Who asked to join, beside whom the school may know them as. */
export async function getJoinAsks({ schoolId }: { schoolId: string }): Promise<WhoAsked[]> {
  "use cache: private";

  const answer = await askSchool(listJoinAsks, { schoolId });

  if (answer.status !== "ready" || answer.data.asks.length === 0) {
    return [];
  }

  const staff = await askSchool(seeStaffToInvite, { schoolId });
  const listed = staff.status === "ready" ? staff.data : [];

  return answer.data.asks.map((ask) => {
    const address = normalizeEmailAddress(ask.email);

    const own = listed.filter(({ emails }) =>
      emails.some((email) => normalizeEmailAddress(email) === address),
    );

    const [known] = own;

    return {
      ...ask,
      alike: listed.filter(({ name }) => normalizeString(name) === normalizeString(ask.name)),
      known: own.length === 1 && known ? known : null,
    };
  });
}
