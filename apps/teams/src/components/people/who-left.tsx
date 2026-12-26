"use client";

import { useDayWords } from "@/components/given/day";
import { getCompanyPath } from "@/lib/company-paths";
import { getPersonPath } from "@/lib/lead-paths";
import { type listWhoLeft } from "@zoonk/core/teams/people/list-who-left";
import {
  ListGroup,
  ListRowContent,
  ListRowLeading,
  ListRowLink,
  ListRowLinkWithAction,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { LetBackIn } from "./let-back-in";
import { usePicking } from "./picking";

type Left = z.output<typeof listWhoLeft.output>;

/** The last ones to leave, where a mistake would be. The others have a page. */
const SHOWN = 3;

function LeftRow({
  company,
  person,
  today,
}: Pick<Left, "today"> & { company: string; person: Left["people"][number] }) {
  const words = useDayWords(today);

  const row = (
    <>
      <ListRowLeading>
        <PersonAvatar person={person} />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{person.name}</ListRowTitle>
      </ListRowContent>
      <ListRowTrailing>{words(person.leftOn)}</ListRowTrailing>
    </>
  );

  const href = getPersonPath(company, person.id);

  return person.canComeBack ? (
    <ListRowLinkWithAction
      action={<LetBackIn company={company} person={person} size="sm" />}
      className="pe-2"
      href={href}
    >
      {row}
    </ListRowLinkWithAction>
  ) : (
    <ListRowLink href={href}>{row}</ListRowLink>
  );
}

/**
 * Whoever just left is back in one press, where a mistake shows. The “Undo” of the message after taking somebody out runs
 * on this page too, and Next.js only answers an action that the page uses.
 */
export function LeftRows({
  company,
  people,
  today,
}: Pick<Left, "people" | "today"> & { company: string }) {
  return (
    <ListGroup>
      {people.map((person) => (
        <LeftRow company={company} key={person.id} person={person} today={today} />
      ))}
    </ListGroup>
  );
}

export function WhoLeft({
  company,
  people,
  search,
  today,
  total,
}: Left & { company: string; search?: string }) {
  const t = useExtracted();
  const { isPicking } = usePicking();

  if (people.length === 0 || isPicking) {
    return null;
  }

  const query = search ? `?${new URLSearchParams({ search })}` : "";

  return (
    <PageSection>
      <PageSectionTitle className="text-muted-foreground">
        {t({ description: "Title over whoever left a company.", message: "Left" })}
      </PageSectionTitle>
      <LeftRows company={company} people={people.slice(0, SHOWN)} today={today} />
      {total > SHOWN && (
        <LearnLink
          className={buttonVariants({ className: "self-start", variant: "outline" })}
          href={`${getCompanyPath(company, "/people/left")}${query}`}
        >
          {t({
            description: "[more-people] Opens the rest of a list of people who left a company.",
            id: "morePeople",
            message: "{count, number} more",
            values: { count: total - SHOWN },
          })}
        </LearnLink>
      )}
    </PageSection>
  );
}
