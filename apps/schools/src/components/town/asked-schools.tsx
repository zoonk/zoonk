"use client";

import { type TownStart } from "@zoonk/core/schools/town/town-start";
import {
  ListGroup,
  ListRow,
  ListRowChevronSpace,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { useExtracted } from "next-intl";

/** Schools somebody else opened, which the town reads nothing of until they say yes. */
export function AskedSchools({ asks }: { asks: TownStart["asks"] }) {
  const t = useExtracted();
  const formatDay = useFormatMomentDate();

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "Schools a town asked to join it, which didn't answer yet or said no.",
          message: "Not with you yet",
        })}
      </PageSectionTitle>
      <ListGroup>
        {asks.map(({ askedAt, id, name, saidNo }) => (
          <ListRow key={id}>
            <ListRowContent>
              <ListRowTitle>{name}</ListRowTitle>
              <ListRowDescription>
                {saidNo
                  ? t({
                      description:
                        "[town-school] The school was asked to join the town and said no.",
                      message: "Said no",
                    })
                  : t("Asked on {day}", { day: formatDay(askedAt) })}
              </ListRowDescription>
            </ListRowContent>
            <ListRowChevronSpace />
          </ListRow>
        ))}
      </ListGroup>
    </PageSection>
  );
}
