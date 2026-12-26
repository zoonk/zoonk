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

export function PastLists({
  company,
  lists,
}: {
  company: string;
  lists: z.output<typeof listPastLists.output>;
}) {
  const t = useExtracted();
  const formatDate = useFormatMomentDate();

  const { added, waiting } = lists;

  const pasted = t({
    description: "A list of past training somebody pasted, with no file name.",
    message: "Pasted list",
  });

  return (
    <>
      {waiting.length > 0 && (
        <PageSection>
          <PageSectionTitle>
            {t({
              description:
                "Over lists of old training records a company keeps until the people on them are added.",
              message: "Waiting for their people",
            })}
          </PageSectionTitle>
          <ListGroup>
            {waiting.map(({ fileName, id, people }) => (
              <ListRowLink href={getRequiredPath(company, `/past/${id}`)} key={id}>
                <ListRowContent>
                  <ListRowTitle>{fileName ?? pasted}</ListRowTitle>
                  <ListRowDescription>
                    {t("{count, plural, one {# person} other {# people}}", { count: people })}
                  </ListRowDescription>
                </ListRowContent>
              </ListRowLink>
            ))}
          </ListGroup>
        </PageSection>
      )}
      {added.length > 0 && (
        <PageSection>
          <PageSectionTitle>
            {t({
              description: "Over the lists of past training a company added in the last 30 days.",
              message: "Added",
            })}
          </PageSectionTitle>
          <ListGroup>
            {added.map(({ addedAt, fileName, id, records }) => (
              <ListRowLink href={getRequiredPath(company, `/past/${id}`)} key={id}>
                <ListRowContent>
                  <ListRowTitle>{fileName ?? pasted}</ListRowTitle>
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
      )}
    </>
  );
}
