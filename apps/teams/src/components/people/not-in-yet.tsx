"use client";

import { useLeavesAt } from "@/components/hears/use-leaves-at";
import { getCompanyPath } from "@/lib/company-paths";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { getFirstName } from "@zoonk/utils/first-name";
import { LinkIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { InvitationRow } from "./invitation-row";
import { useInvite } from "./use-invite";

/** On the page of somebody the company listed who never came: how they get in. */
export function NotInYet({
  canInvite,
  company,
  hasEmail,
  id,
  invitation,
  name,
}: {
  /** Not by the same person twice in one day. */
  canInvite: boolean;
  company: string;
  hasEmail: boolean;
  id: string;
  /** `on` is null for one that leaves right now. */
  invitation: { isSent: boolean; on: Date | null } | null;
  name: string;
}) {
  const t = useExtracted();
  const toLeavesAt = useLeavesAt();
  const formatDate = useFormatIsoDate();
  const { invite, pending } = useInvite(company, id);

  if (!hasEmail) {
    return (
      <ListGroup variant="panel">
        <ListRowLink href={getCompanyPath(company, "/people/link")}>
          <ListRowIcon>
            <LinkIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>
              {t({
                description:
                  "On the page of somebody with no email who never logged in: opens the page that makes a link. {name} is their first name.",
                message: "Send {name} a link to get in",
                values: { name: getFirstName(name) },
              })}
            </ListRowTitle>
            <ListRowDescription>
              {t({
                description: "Under “Send Nina a link to get in”.",
                message: "They log in with Google, Apple or any email of their own",
              })}
            </ListRowDescription>
          </ListRowContent>
        </ListRowLink>
      </ListGroup>
    );
  }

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
