"use client";

import { useLeavesAt } from "@/components/hears/use-leaves-at";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { useExtracted } from "next-intl";
import { InvitationRow } from "./invitation-row";
import { useInvite } from "./use-invite";

/** On the page of somebody the company listed who never came: how they get in. */
export function NotInYet({
  canInvite,
  company,
  id,
  invitation,
}: {
  /** Not by the same person twice in one day. */
  canInvite: boolean;
  company: string;
  id: string;
  /** `on` is null for one that leaves right now. */
  invitation: { isSent: boolean; on: Date | null } | null;
}) {
  const t = useExtracted();
  const toLeavesAt = useLeavesAt();
  const formatDate = useFormatIsoDate();
  const { invite, pending } = useInvite(company, id);

  if (!invitation) {
    return null;
  }

  if (!invitation.on) {
    return <InvitationRow title={t("Their invitation is on its way")} />;
  }

  return invitation.isSent ? (
    <InvitationRow
      title={t({
        description:
          "On the page of somebody who never logged in. {day} is a date, such as January 5.",
        message: "Invited on {day}",
        values: { day: formatDate(toIsoDay(invitation.on), "sentence") },
      })}
    />
  ) : (
    <InvitationRow
      busy={pending}
      onSend={canInvite ? invite : undefined}
      title={t({
        description:
          "On the page of somebody new. {when} is a weekday with a time, such as “Monday at 9:00 AM”, with no preposition.",
        message: "Their invitation leaves {when}",
        values: { when: toLeavesAt(invitation.on) },
      })}
    />
  );
}
