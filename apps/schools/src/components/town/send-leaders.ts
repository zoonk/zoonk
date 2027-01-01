import { inviteTownLeadersAction } from "@/lib/town-actions";
import { type TownInvited } from "@zoonk/core/schools/town/invite-leaders";
import { chunk } from "@zoonk/utils/chunk";
import { EMAIL } from "../invite/invite-staff";
import { type WaitingSchool } from "./leader-row";
import { type TypedLeader } from "./pasted-leaders";

/** As many as the server takes in a few seconds, so a town of hundreds sees them go. */
export const AT_ONCE = 20;

const NOBODY: TypedLeader = { email: "", name: "" };

/** Who the office chose already. Somebody who only says they work there is theirs to choose. */
export function toKnown({ invited }: WaitingSchool): TypedLeader {
  return invited ? { email: invited.email ?? "", name: invited.name } : NOBODY;
}

export type Sending = { email: string | null; isAgain?: boolean; name: string; schoolId: string };

/** The ones to send now: filled in, and not only what was already sent. */
export function toSend({
  again,
  leader: { email, name },
  school,
}: {
  /** Even when nothing changed, for one that somebody says never came. */
  again: boolean;
  leader: TypedLeader;
  school: WaitingSchool;
}): Sending[] {
  const address = email.trim();
  const known = toKnown(school);
  const isSame = known.name === name.trim() && known.email === address;
  const isSent = Boolean(school.invited?.until) && isSame && !again;

  return !name.trim() || isSent || (address && !EMAIL.test(address))
    ? []
    : [{ email: address || null, isAgain: again, name: name.trim(), schoolId: school.id }];
}

/** Whoever was invited with no address has only their code. Asked for again, it's the same one. */
export function toPrint({ id, invited }: WaitingSchool): Sending[] {
  return invited?.until && !invited.email
    ? [{ email: null, name: invited.name, schoolId: id }]
    : [];
}

/** A few at a time. What was sent stays sent when a later one fails, and sending them all again emails only the rest. */
export async function sendInTurns({
  onSent,
  people,
}: {
  onSent: (count: number) => void;
  people: readonly Sending[];
}) {
  const invited: TownInvited[] = [];
  const skipped: string[] = [];
  onSent(0);

  for (const leaders of chunk(people, AT_ONCE)) {
    // oxlint-disable-next-line no-await-in-loop -- One after another, so what was sent can be counted.
    const answer = await inviteTownLeadersAction(leaders);

    if (answer.status !== "ready") {
      return answer;
    }

    invited.push(...answer.data.invited);
    skipped.push(...answer.data.skipped);
    onSent(invited.length);
  }

  return { data: { invited, skipped }, status: "ready" as const };
}
