"use client";

import { type listPeople } from "@zoonk/core/schools/people/list-people";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { type z } from "zod";
import { useRoleName } from "./role-name";

export type PeopleKind = "families" | "staff" | "students";
export type ListedPeople = z.output<typeof listPeople.output>;

export function PeopleList({ kind, people }: { kind: PeopleKind; people: ListedPeople["people"] }) {
  const toRole = useRoleName();

  return (
    <ListGroup>
      {people.map(({ about, family, id, name }) => {
        const shown = kind === "staff" ? about.map((role) => toRole(role)) : about;

        return (
          <ListRowLink href={`/people/${id}`} key={id}>
            <ListRowLeading>
              <PersonAvatar person={{ name }} size="default" />
            </ListRowLeading>
            <ListRowContent className="py-2">
              <ListRowTitle>{name}</ListRowTitle>
              {family && <ListRowDescription className="sm:hidden">{family}</ListRowDescription>}
            </ListRowContent>
            {family && (
              <span className="text-muted-foreground hidden self-center truncate text-sm sm:block sm:max-w-1/3">
                {family}
              </span>
            )}
            {kind === "students" ? (
              <ListRowTrailing className="min-w-14 justify-end">{shown.join(", ")}</ListRowTrailing>
            ) : (
              <span className="text-muted-foreground max-w-1/2 self-center truncate text-sm">
                {shown.join(", ")}
              </span>
            )}
          </ListRowLink>
        );
      })}
    </ListGroup>
  );
}
