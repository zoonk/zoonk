"use client";

import { PersonLink } from "@/components/results/person-link";
import { type listPeople } from "@zoonk/core/teams/people/list-people";
import {
  ListGroup,
  ListRowDescription,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { PeopleChecks } from "./people-checks";
import { usePicking } from "./picking";

export type PersonRow = z.output<(typeof listPeople)["output"]>["people"][number];

function useNote() {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();

  return ({ firstDay, hasCome, toGo }: PersonRow): string => {
    if (firstDay) {
      return t({
        description: "At the end of a person's row: {day} is their first one at the company.",
        message: "starts {day}",
        values: { day: formatDate(toIsoDay(firstDay)) },
      });
    }

    if (!hasCome) {
      return t({
        description: "At the end of a person's row: they never opened the app.",
        message: "not in yet",
      });
    }

    return toGo > 0
      ? t({
          description: "At the end of a person's row: how many things they have left to do.",
          message: "{count, number} to go",
          values: { count: toGo },
        })
      : "";
  };
}

export function PersonRows({ company, people }: { company: string; people: PersonRow[] }) {
  const t = useExtracted();
  const toNote = useNote();
  const { isPicking, picked, setShown } = usePicking();
  const toTeams = (person: PersonRow) => person.groups.map(({ name }) => name).join(", ");

  if (isPicking) {
    return (
      <PeopleChecks
        label={t({ id: "coworkers", message: "People" })}
        onChange={(ids) => setShown(people, ids)}
        people={people.map((person) => ({ ...person, description: toTeams(person) }))}
        value={picked.map(({ id }) => id)}
      />
    );
  }

  return (
    <ListGroup>
      {people.map((person) => {
        const teams = toTeams(person);

        return (
          <PersonLink
            company={company}
            key={person.id}
            person={person}
            under={teams && <ListRowDescription className="sm:hidden">{teams}</ListRowDescription>}
          >
            <span className="text-muted-foreground hidden w-32 self-center truncate text-sm sm:block">
              {teams}
            </span>
            <span className="text-muted-foreground hidden w-36 self-center truncate text-sm md:block">
              {person.lead}
            </span>
            <ListRowTrailing className="justify-end sm:w-28 sm:empty:flex">
              {toNote(person)}
            </ListRowTrailing>
          </PersonLink>
        );
      })}
    </ListGroup>
  );
}
