"use client";

import { getRequiredPath } from "@/lib/required-paths";
import { type listPastLists } from "@zoonk/core/teams/proof/past-training";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { useExtracted } from "next-intl";
import { type z } from "zod";

/** Lists added not long ago, each one a press from being taken back. */
export function PastLists({
  company,
  lists,
}: {
  company: string;
  lists: z.output<typeof listPastLists.output>;
}) {
  const t = useExtracted();
  const formatDate = useFormatMomentDate();

  if (lists.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "Over the lists of past training a company added in the last 30 days.",
          message: "Added",
        })}
      </PageSectionTitle>
      <ListGroup>
        {lists.map(({ addedAt, fileName, id, records }) => (
          <ListRowLink href={getRequiredPath(company, `/past/${id}`)} key={id}>
            <ListRowContent>
              <ListRowTitle>
                {fileName ??
                  t({
                    description: "A list of past training somebody pasted, with no file name.",
                    message: "Pasted list",
                  })}
              </ListRowTitle>
              <ListRowDescription>
                {[
                  formatDate(addedAt),
                  t("{count, plural, one {# record} other {# records}}", { count: records }),
                ].join(" · ")}
              </ListRowDescription>
            </ListRowContent>
          </ListRowLink>
        ))}
      </ListGroup>
    </PageSection>
  );
}
