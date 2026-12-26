"use client";

import { useLeavesAt } from "@/components/hears/use-leaves-at";
import { useChange } from "@/components/use-change";
import { sendInvitationsAction } from "@/lib/actions/company-actions";
import { useExtracted } from "next-intl";
import { InvitationRow } from "./invitation-row";

/** After people were added out of work hours: when they hear of it, and a press for now. */
export function HeldInvitations({
  company,
  count,
  leavesAt,
}: {
  company: string;
  count: number;
  leavesAt: Date | null;
}) {
  const t = useExtracted();
  const toLeavesAt = useLeavesAt();
  const { change, pending } = useChange();

  return leavesAt ? (
    <InvitationRow
      busy={pending}
      onSend={() => change(() => sendInvitationsAction(company))}
      title={t({
        description:
          "Over a company's people, after some were added outside work hours. {when} is a weekday with a time, such as “Monday at 9:00 AM”, with no preposition.",
        message:
          "{count, plural, one {# invitation leaves {when}} other {# invitations leave {when}}}",
        values: { count, when: toLeavesAt(leavesAt) },
      })}
    />
  ) : null;
}
