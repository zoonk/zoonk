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
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { useJobWords } from "./use-job-words";

export type PeopleKind = "families" | "staff" | "students";
export type ListedPeople = z.output<typeof listPeople.output>;

/** Under the name on a phone, and beside it on a wider screen. */
function Aside({ children }: { children: string }) {
  return (
    <span className="text-muted-foreground hidden self-center truncate text-sm sm:block sm:max-w-1/3">
      {children}
    </span>
  );
}

/** Who of the staff has an invitation on its way, for whoever invites them. */
type Invited = ReadonlySet<string> | null;

/** What keeps somebody out, in the words of whoever can do something about it. */
function NotIn({ id, invited }: { id: string; invited: Invited }) {
  const t = useExtracted();

  const isInvited = invited?.has(id);

  return (
    <span className="text-muted-foreground self-center text-sm">
      {isInvited === undefined && t("Hasn’t joined yet")}
      {isInvited === true && t("Invitation sent")}
      {isInvited === false && t("Not invited yet")}
    </span>
  );
}

function StaffRow({
  invited,
  person: { hasLogin, id, jobs, name },
}: {
  invited: Invited;
  person: ListedPeople["people"][number];
}) {
  const nameJobs = useJobWords();

  return (
    <ListRowLink href={`/people/${id}`}>
      <ListRowLeading>
        <PersonAvatar person={{ name }} size="default" />
      </ListRowLeading>
      <ListRowContent className="py-2">
        <ListRowTitle>{name}</ListRowTitle>
        {nameJobs(jobs).map((words) => (
          <ListRowDescription key={words}>{words}</ListRowDescription>
        ))}
      </ListRowContent>
      {!hasLogin && <NotIn id={id} invited={invited} />}
    </ListRowLink>
  );
}

export function PeopleList({
  invited = null,
  kind,
  people,
}: {
  invited?: Invited;
  kind: PeopleKind;
  people: ListedPeople["people"];
}) {
  if (kind === "staff") {
    return (
      <ListGroup>
        {people.map((person) => (
          <StaffRow invited={invited} key={person.id} person={person} />
        ))}
      </ListGroup>
    );
  }

  return (
    <ListGroup>
      {people.map(({ about, family: adults, id, name }) => {
        const family = adults.join(", ");

        return (
          <ListRowLink href={`/people/${id}`} key={id}>
            <ListRowLeading>
              <PersonAvatar person={{ name }} size="default" />
            </ListRowLeading>
            <ListRowContent className="py-2">
              <ListRowTitle>{name}</ListRowTitle>
              {family && <ListRowDescription className="sm:hidden">{family}</ListRowDescription>}
            </ListRowContent>
            {family && <Aside>{family}</Aside>}
            {kind === "students" ? (
              <ListRowTrailing className="min-w-14 justify-end">{about.join(", ")}</ListRowTrailing>
            ) : (
              <span className="text-muted-foreground max-w-1/2 self-center truncate text-sm">
                {about.join(", ")}
              </span>
            )}
          </ListRowLink>
        );
      })}
    </ListGroup>
  );
}
