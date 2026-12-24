import "server-only";
import { normalizeString } from "@zoonk/utils/string";
import { type z } from "zod";
import { askSchool } from "../access/run-school-capability";
import { seeStaffToInvite } from "./invite";
import { type JoinAsk, listJoinAsks } from "./join-asks";

type Listed = z.output<typeof seeStaffToInvite.output>[number];

export type WhoAsked = JoinAsk & {
  /** The one person the school lists by that name who can't get in yet, with the job they have. */
  known: Pick<Listed, "classNames" | "name" | "personId" | "roles"> | null;
};

/** Who asked to join, beside whom the school knows by the same name. */
export async function getJoinAsks({ schoolId }: { schoolId: string }): Promise<WhoAsked[]> {
  "use cache: private";

  const answer = await askSchool(listJoinAsks, { schoolId });

  if (answer.status !== "ready" || answer.data.asks.length === 0) {
    return [];
  }

  const staff = await askSchool(seeStaffToInvite, { schoolId });
  const listed = staff.status === "ready" ? staff.data : [];

  return answer.data.asks.map((ask) => {
    const alike = listed.filter(({ name }) => normalizeString(name) === normalizeString(ask.name));
    const [known] = alike;
    return { ...ask, known: alike.length === 1 && known ? known : null };
  });
}
