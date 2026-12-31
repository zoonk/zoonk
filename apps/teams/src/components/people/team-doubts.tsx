"use client";

import { YesNo } from "@/components/steps/list-parts";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useExtracted } from "next-intl";
import { useNames } from "./use-names";

/** A team on a list that's almost another, which can be a slip. */
export function TeamDoubts({
  answers,
  doubts,
  onAnswer,
}: {
  answers: Readonly<Record<string, boolean>>;
  doubts: readonly { id: string; people: string[]; sameAs: string; team: string }[];
  onAnswer: (id: string, isSame: boolean) => void;
}) {
  const t = useExtracted();
  const toNames = useNames();

  if (doubts.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>
        {t("{count, plural, one {Is this the same team?} other {Are these the same team?}}", {
          count: doubts.length,
        })}
      </PageSectionTitle>
      <ListGroup>
        {doubts.map(({ id, people, sameAs, team }) => (
          <ListRow key={id}>
            <ListRowContent>
              <ListRowTitle>{sameAs}</ListRowTitle>
              <ListRowDescription>{`${team}: ${toNames(people)}`}</ListRowDescription>
            </ListRowContent>
            <YesNo
              isYes={answers[id] ?? false}
              label={`${sameAs}, ${team}`}
              onChange={(isSame) => onAnswer(id, isSame)}
            />
          </ListRow>
        ))}
      </ListGroup>
    </PageSection>
  );
}
