"use client";

import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { useExtracted } from "next-intl";
import { type SeenRole } from "./role-table";

/** Who has the role now. What each of them does is changed on their own page. */
export function RolePeople({ role: { people } }: { role: SeenRole }) {
  const t = useExtracted();
  const formatDay = useFormatIsoDate();

  return (
    people.length > 0 && (
      <PageSection>
        <PageSectionTitle>{t("Who has it")}</PageSectionTitle>
        <ListGroup>
          {people.map(({ className, hasLogin, id, lastDay, name, personId, studentName }) => {
            const about = [
              className ?? studentName,
              lastDay &&
                t({
                  description: "The last day someone has a role at a school.",
                  message: "Until {day}",
                  values: { day: formatDay(lastDay) },
                }),
              !hasLogin && t("Hasn’t joined yet"),
            ].filter(Boolean);

            return (
              <ListRowLink href={`/people/${personId}`} key={id}>
                <ListRowContent className={about.length > 0 ? "py-2.5" : undefined}>
                  <ListRowTitle>{name}</ListRowTitle>
                  {about.length > 0 && <ListRowDescription>{about.join(" · ")}</ListRowDescription>}
                </ListRowContent>
              </ListRowLink>
            );
          })}
        </ListGroup>
      </PageSection>
    )
  );
}
