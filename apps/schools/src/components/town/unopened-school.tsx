"use client";

import { getInviteLeadersPath } from "@/lib/town-paths";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { useExtracted } from "next-intl";
import { type WaitingSchool } from "./leader-row";

/** A school of a town that nobody signed in to: who was invited, or who says they work there, and the way to invite. */
export function UnopenedSchool({
  school: { asked, id, invited, isAsked },
}: {
  school: WaitingSchool;
}) {
  const t = useExtracted();
  const formatDay = useFormatMomentDate();
  const person = invited ?? asked;

  return (
    <div className="flex flex-col items-start gap-5">
      {person && (
        <ListGroup className="w-full">
          <ListRow className="items-center">
            <ListRowLeading>
              <PersonAvatar person={{ name: person.name }} size="default" />
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle>{person.name}</ListRowTitle>
              <ListRowDescription className="wrap-anywhere">
                <FactSegments
                  facts={[
                    invited?.until && t("Invited until {day}", { day: formatDay(invited.until) }),
                    invited && !invited.until && invited.email && t("The email didn’t go"),
                    !invited && t("Says they work here"),
                    person.email,
                  ]}
                />
              </ListRowDescription>
            </ListRowContent>
          </ListRow>
        </ListGroup>
      )}
      {isAsked && !invited && (
        <p className="text-sm">{t("Someone opened this school on their own. We asked them.")}</p>
      )}
      <LearnLink
        className={buttonVariants({
          size: "lg",
          variant: invited?.until || isAsked ? "outline" : "default",
        })}
        href={getInviteLeadersPath(id)}
      >
        {invited?.until ? t("Invite again") : t("Invite its principal")}
      </LearnLink>
    </div>
  );
}
