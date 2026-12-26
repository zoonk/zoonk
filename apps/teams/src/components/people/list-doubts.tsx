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
import { useStartWords } from "./use-start-words";

type Side = {
  email: string | null;
  firstDay: string | null;
  name: string;
  number: string | null;
  phone: string | null;
  team: string | null;
};

const areTwo = (one: string | null, other: string | null) =>
  one !== null && other !== null && one !== other;

/** What tells them apart, or else their team. */
function useSideWords(): (side: Side, other: Side) => string {
  const toStart = useStartWords();

  return ({ email, firstDay, name, number, phone, team }, other) => {
    const apart = [
      areTwo(email, other.email) ? email : null,
      areTwo(number, other.number) ? number : null,
      areTwo(phone, other.phone) ? phone : null,
      areTwo(firstDay, other.firstDay) ? toStart(firstDay) : null,
    ].filter(Boolean);

    return [name, ...(apart.length > 0 ? apart : [team])].filter(Boolean).join(", ");
  };
}

type Doubt = { first: string; id: string; second: string };

function Doubts({
  answers,
  doubts,
  onAnswer,
  title,
}: {
  answers: Readonly<Record<string, boolean>>;
  doubts: readonly Doubt[];
  onAnswer: (id: string, isSame: boolean) => void;
  title: string;
}) {
  if (doubts.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>{title}</PageSectionTitle>
      <ListGroup>
        {doubts.map(({ first, id, second }) => (
          <ListRow key={id}>
            <ListRowContent>
              <ListRowTitle>{first}</ListRowTitle>
              <ListRowDescription>{second}</ListRowDescription>
            </ListRowContent>
            <YesNo
              isYes={answers[id] ?? false}
              label={`${first}, ${second}`}
              onChange={(isSame) => onAnswer(id, isSame)}
            />
          </ListRow>
        ))}
      </ListGroup>
    </PageSection>
  );
}

/** Whether two are one, asked of the teams first and then of the people. */
export function ListDoubts({
  answers,
  doubts,
  onAnswer,
  teamDoubts,
}: {
  answers: Readonly<Record<string, boolean>>;
  doubts: readonly { first: Side; id: string; second: Side }[];
  onAnswer: (id: string, isSame: boolean) => void;
  teamDoubts: readonly { id: string; people: string[]; sameAs: string; team: string }[];
}) {
  const t = useExtracted();
  const toNames = useNames();
  const toWords = useSideWords();

  return (
    <>
      <Doubts
        answers={answers}
        doubts={teamDoubts.map(({ id, people: inIt, sameAs, team }) => ({
          first: sameAs,
          id,
          second: `${team}: ${toNames(inIt)}`,
        }))}
        onAnswer={onAnswer}
        title={t("{count, plural, one {Is this the same team?} other {Are these the same team?}}", {
          count: teamDoubts.length,
        })}
      />
      <Doubts
        answers={answers}
        doubts={doubts.map(({ first, id, second }) => ({
          first: toWords(first, second),
          id,
          second: toWords(second, first),
        }))}
        onAnswer={onAnswer}
        title={t(
          "{count, plural, one {Is this the same person?} other {Are these the same person?}}",
          { count: doubts.length },
        )}
      />
    </>
  );
}
