"use client";

import { type getTownSquare } from "@zoonk/core/schools/results/get-results";
import { EVERY_DAY } from "@zoonk/core/schools/results/town-source";
import {
  ListGroup,
  ListRow,
  ListRowChevronSpace,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useExtracted } from "next-intl";
import { GroupRow, ShareBar } from "./share-row";
import { useChangeText } from "./use-change-text";
import { WritingPoints } from "./writing-points";

type Square = NonNullable<
  Extract<Awaited<ReturnType<typeof getTownSquare>>, { status: "ready" }>["data"]
>;

/** What a town's students know least first, then its schools by name. In one school, only what it knows. */
export function TownSquareView({
  square: { languages, notTaken, points, schools, skills, source, test },
  toPath,
}: {
  square: Square;
  /** Where each school opens. */
  toPath: Record<string, string>;
}) {
  const t = useExtracted();
  const toChange = useChangeText();
  const isCompared = [...skills, ...schools].some(({ change }) => change !== null);

  // "+2" beside a school says nothing until it says since when.
  const compared = test?.beforeTitle
    ? t({
        description:
          "Under a grade's results in a test: what each “+2” beside a school or a skill is against. {title} is the test before.",
        message: "+ and – compare with {title}, on the questions both asked.",
        values: { title: test.beforeTitle },
      })
    : source === EVERY_DAY &&
      t({
        description:
          "Under a grade's results in the last three months: what each “+2” beside a school or a skill is against.",
        message: "+ and – compare with the three months before.",
      });

  return (
    <>
      {isCompared && compared && <p className="text-muted-foreground text-sm">{compared}</p>}
      {skills.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Skills")}</PageSectionTitle>
          <ListGroup>
            {skills.map(({ change, name, share, skillId }) => (
              <ListRow key={skillId}>
                <ShareBar aside={toChange(change)} name={name} share={share} />
                {schools.length > 0 && <ListRowChevronSpace />}
              </ListRow>
            ))}
          </ListGroup>
        </PageSection>
      )}
      <WritingPoints languages={languages} points={points} />
      {schools.length + notTaken.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Schools")}</PageSectionTitle>
          <ListGroup>
            {schools.map(({ change, id, isWriting, name, share }) => (
              <GroupRow
                aside={toChange(change)}
                href={toPath[id]}
                isBesideLinks
                isWriting={isWriting}
                key={id}
                name={name}
                share={share}
              />
            ))}
            {notTaken.map((name) => (
              <ListRow key={name}>
                <ListRowContent>
                  <ListRowTitle>{name}</ListRowTitle>
                </ListRowContent>
                <ListRowTrailing className="font-sans">
                  {t({
                    description: "Beside a school that didn't take a test its town gave.",
                    message: "Didn’t take it",
                  })}
                </ListRowTrailing>
                <ListRowChevronSpace />
              </ListRow>
            ))}
          </ListGroup>
        </PageSection>
      )}
    </>
  );
}
