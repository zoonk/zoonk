"use client";

import { type listSamePeople } from "@zoonk/core/teams/people/same-people";
import {
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { useListedWords } from "./same-person-question";
import { useJoinPeople } from "./use-join-people";

type Pair = z.output<(typeof listSamePeople)["output"]>[number];

function PairRow({ company, openId, pair }: { company: string; openId?: string; pair: Pair }) {
  const t = useExtracted();
  const toListedWords = useListedWords();
  const { join, pending, tellApart } = useJoinPeople({ company, openId });
  const { listed, person } = pair;
  const names = { listed: listed.name, person: person.name };
  const ids = { listedId: listed.id, personId: person.id };

  return (
    <ListRow>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>{person.name}</ListRowTitle>
          <ListRowDescription>
            {t({
              description:
                "Under the name of somebody who came in by a link: {listed} is a name on the company's list, sometimes with a team, that nobody logged in as.",
              message: "On your list: {listed}",
              values: { listed: toListedWords(listed) },
            })}
          </ListRowDescription>
        </ListRowContent>
        <span className="ms-auto flex items-center justify-end gap-1">
          <Button
            aria-label={t({
              description: "Names the button “No” for a screen reader.",
              message: "No, {person} and {listed} are two people",
              values: names,
            })}
            className="text-muted-foreground"
            disabled={pending}
            onClick={() => tellApart(ids)}
            variant="ghost"
          >
            {t({ description: "[pass-option] Answers a question with yes or no.", message: "No" })}
          </Button>
          <Button
            aria-label={t({
              description: "Names the button “Yes” for a screen reader.",
              message: "Yes, {person} and {listed} are one person",
              values: names,
            })}
            busy={pending}
            onClick={() => join(ids)}
            variant="outline"
          >
            {t({ description: "[pass-option] Answers a question with yes or no.", message: "Yes" })}
          </Button>
        </span>
      </ListRowBody>
    </ListRow>
  );
}

/** Whoever came in by a link beside a name like theirs on the list, which the company pays for twice. */
export function SamePeople({
  company,
  openId,
  pairs,
}: {
  company: string;
  /** Whose page it's on. */
  openId?: string;
  pairs: readonly Pair[];
}) {
  const t = useExtracted();

  if (pairs.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>
        {t("{count, plural, one {Is this the same person?} other {Are these the same person?}}", {
          count: pairs.length,
        })}
      </PageSectionTitle>
      <ListGroup>
        {pairs.map((pair) => (
          <PairRow
            company={company}
            key={`${pair.person.id}-${pair.listed.id}`}
            openId={openId}
            pair={pair}
          />
        ))}
      </ListGroup>
    </PageSection>
  );
}
