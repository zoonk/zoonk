"use client";

import { useDayWords } from "@/components/given/day";
import { PersonLink } from "@/components/results/person-link";
import { getCompanyPath } from "@/lib/company-paths";
import { type listWhoLeft } from "@zoonk/core/teams/people/list-who-left";
import { ListGroup, ListRowTrailing } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { usePicking } from "./picking";

type Left = z.output<typeof listWhoLeft.output>;

/** The last ones to leave, where a mistake would be. The others have a page. */
const SHOWN = 3;

export function LeftRows({
  company,
  people,
  today,
}: Pick<Left, "people" | "today"> & { company: string }) {
  const words = useDayWords(today);

  return (
    <ListGroup>
      {people.map((person) => (
        <PersonLink company={company} key={person.id} person={person}>
          <ListRowTrailing>{words(person.leftOn)}</ListRowTrailing>
        </PersonLink>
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
