"use client";

import { useDayWords } from "@/components/given/day";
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
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { type z } from "zod";
import { LetBackIn } from "./let-back-in";

type Left = z.output<typeof listWhoLeft.output>;

function LeftRow({
  company,
  person,
  today,
}: Pick<Left, "today"> & { company: string; person: Left["people"][number] }) {
  const words = useDayWords(today);

  const row = (
    <>
      <ListRowLeading>
        <PersonFace isNamed person={person} size={32} />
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
