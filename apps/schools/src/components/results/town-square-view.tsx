"use client";

import { type getTownSquare } from "@zoonk/core/schools/results/get-results";
import { ListGroup, ListRow, ListRowChevronSpace } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useExtracted } from "next-intl";
import { GroupRow, ShareBar } from "./share-row";

type Square = NonNullable<
  Extract<Awaited<ReturnType<typeof getTownSquare>>, { status: "ready" }>["data"]
>;

/** What a town's students know least first, then its schools by name. In one school, only what it knows. */
export function TownSquareView({
  square: { schools, skills },
  toPath,
}: {
  square: Square;
  /** Where each school opens. */
  toPath: Record<string, string>;
}) {
  const t = useExtracted();

  return (
    <>
      {skills.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Skills")}</PageSectionTitle>
          <ListGroup>
            {skills.map(({ change, name, share, skillId }) => (
              <ListRow key={skillId}>
                <ShareBar change={change} name={name} share={share} />
                {schools.length > 0 && <ListRowChevronSpace />}
              </ListRow>
            ))}
          </ListGroup>
        </PageSection>
      )}
      {schools.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Schools")}</PageSectionTitle>
          <ListGroup>
            {schools.map(({ change, id, name, share }) => (
              <GroupRow
                change={change}
                href={toPath[id]}
                isBesideLinks
                key={id}
                name={name}
                share={share}
              />
            ))}
          </ListGroup>
        </PageSection>
      )}
    </>
  );
}
