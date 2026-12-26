"use client";

import { useLeavesAt } from "@/components/hears/use-leaves-at";
import { getCompanyPath } from "@/lib/company-paths";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { getFirstName } from "@zoonk/utils/first-name";
import { LinkIcon, MailIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** On the page of somebody the company listed who never came: how they get in. */
export function NotInYet({
  company,
  hasEmail,
  invitation,
  name,
}: {
  company: string;
  hasEmail: boolean;
  invitation: { isSent: boolean; on: Date } | null;
  name: string;
}) {
  const t = useExtracted();
  const toLeavesAt = useLeavesAt();
  const formatDate = useFormatIsoDate();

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

  return invitation ? (
    <ListGroup variant="panel">
      <ListRow className="items-center">
        <ListRowIcon>
          <MailIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>
            {invitation.isSent
              ? t({
                  description:
                    "On the page of somebody who never logged in. {day} is a date, such as January 5.",
                  message: "Invited on {day}",
                  values: { day: formatDate(toIsoDay(invitation.on), "sentence") },
                })
              : t({
                  description:
                    "On the page of somebody new. {when} is a weekday with a time, such as “Monday at 9:00 AM”, with no preposition.",
                  message: "Their invitation leaves {when}",
                  values: { when: toLeavesAt(invitation.on) },
                })}
          </ListRowTitle>
        </ListRowContent>
      </ListRow>
    </ListGroup>
  ) : null;
}
