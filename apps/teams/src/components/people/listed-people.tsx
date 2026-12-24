"use client";

import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { QuietDisclosure } from "@zoonk/learn/_components/quiet-disclosure";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { useExtracted } from "next-intl";

type Listed = {
  /** What the list says of them, in the order it's read. */
  facts: readonly (string | null)[];
  key: number | string;
  name: string;
};

const SHOWN = 5;

function Rows({ people }: { people: readonly Listed[] }) {
  return (
    <ListGroup>
      {people.map(({ facts, key, name }) => (
        <ListRow key={key}>
          <ListRowLeading>
            <PersonAvatar person={{ name }} size="default" />
          </ListRowLeading>
          <ListRowContent>
            <ListRowTitle>{name}</ListRowTitle>
            <ListRowDescription>{facts.filter(Boolean).join(", ")}</ListRowDescription>
          </ListRowContent>
        </ListRow>
      ))}
    </ListGroup>
  );
}

/** The first people of a list as we read them, and the rest one press away. */
export function ListedPeople({ people, title }: { people: readonly Listed[]; title: string }) {
  const t = useExtracted();
  // One more takes the room of the line that would open it.
  const shown = people.length > SHOWN + 1 ? SHOWN : people.length;

  if (people.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>{title}</PageSectionTitle>
      <Rows people={people.slice(0, shown)} />
      {people.length > shown && (
        <QuietDisclosure
          label={t({
            description: "[more-people] Opens the rest of a list of people.",
            id: "morePeople",
            message: "{count, number} more",
            values: { count: people.length - shown },
          })}
        >
          <Rows people={people.slice(shown)} />
        </QuietDisclosure>
      )}
    </PageSection>
  );
}
