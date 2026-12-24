"use client";

import { useDayWords } from "@/components/given/day";
import { type listWhoLeft } from "@zoonk/core/teams/people/list-who-left";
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
import { Button } from "@zoonk/ui/components/button";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { usePicking } from "./picking";
import { useBringBack } from "./use-bring-back";

type Left = z.output<typeof listWhoLeft.output>;

/** The last ones to leave, where a mistake would be. The rest fold. */
const SHOWN = 3;

function LeftRow({
  company,
  person,
  today,
}: {
  company: string;
  person: Left["people"][number];
  today: Date;
}) {
  const t = useExtracted();
  const words = useDayWords(today);
  const { bringBack, pending } = useBringBack(company);

  return (
    <ListRow className="items-center">
      <ListRowLeading className="opacity-60">
        <PersonAvatar person={person} size="default" />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle className="text-muted-foreground">{person.name}</ListRowTitle>
        <ListRowDescription>{words(person.leftOn)}</ListRowDescription>
      </ListRowContent>
      <Button
        aria-label={t({
          description: "A button. Puts somebody who left a company back in it.",
          message: "Bring {name} back",
          values: { name: person.name },
        })}
        busy={pending}
        className="self-center"
        onClick={() => bringBack(person)}
        variant="outline"
      >
        {t({
          description: "A button. Puts somebody who left a company back in it.",
          message: "Bring back",
        })}
      </Button>
    </ListRow>
  );
}

/** Whoever left and can still come back with what's theirs, under the people who are there. */
export function WhoLeft({ company, people, today }: Left & { company: string }) {
  const t = useExtracted();
  const { isPicking } = usePicking();
  const more = people.slice(SHOWN);

  if (people.length === 0 || isPicking) {
    return null;
  }

  const toRows = (some: Left["people"]) => (
    <ListGroup>
      {some.map((person) => (
        <LeftRow company={company} key={person.id} person={person} today={today} />
      ))}
    </ListGroup>
  );

  return (
    <PageSection>
      <PageSectionTitle className="text-muted-foreground">
        {t({
          description:
            "Title over whoever left a company not long ago, who can still be brought back.",
          message: "Left in the last 30 days",
        })}
      </PageSectionTitle>
      {toRows(people.slice(0, SHOWN))}
      {more.length > 0 && (
        <QuietDisclosure
          label={t({
            description: "Opens the rest of a list of people who left a company.",
            message: "{count, plural, one {# more} other {# more}}",
            values: { count: more.length },
          })}
        >
          {toRows(more)}
        </QuietDisclosure>
      )}
    </PageSection>
  );
}
