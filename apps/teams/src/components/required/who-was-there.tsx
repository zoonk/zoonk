"use client";

import { PersonPicker } from "@/components/people/person-picker";
import { useChange } from "@/components/use-change";
import { findGroupPeopleAction } from "@/lib/actions/proof-actions";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { StatusMark } from "@zoonk/learn/_components/status-mark";
import { Button } from "@zoonk/ui/components/button";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { PlusIcon, UsersIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { useState } from "react";

export type Person = { id: string; name: string };

/** A team somebody may add whole, with how many are in it. */
export type Room = Person & { people: number };

function useWhoWasThere(): string {
  const t = useExtracted();

  return t({
    description: "Over the people of a company, to mark the ones who were in a training.",
    message: "Who was there",
  });
}

/** One person, or everybody in a team. */
function AddPeople({
  company,
  groups,
  onClose,
  onPerson,
  onTeam,
}: {
  company: string;
  groups: readonly Room[];
  onClose: () => void;
  onPerson: (person: Person) => void;
  onTeam: (people: Person[]) => void;
}) {
  const title = useWhoWasThere();
  const format = useFormatter();
  const { change, pending } = useChange();

  return (
    <PersonPicker
      busy={pending}
      company={company}
      onClose={onClose}
      onPick={onPerson}
      title={title}
    >
      {groups.length > 0 && (
        <ListGroup>
          {groups.map(({ id: groupId, name, people }) => (
            <ListRowButton
              chevron={false}
              disabled={pending}
              key={groupId}
              onClick={() =>
                change(() => findGroupPeopleAction({ company, groupId }), { onReady: onTeam })
              }
            >
              <ListRowIcon>
                <UsersIcon aria-hidden="true" />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>{name}</ListRowTitle>
              </ListRowContent>
              <ListRowTrailing>{format.number(people)}</ListRowTrailing>
            </ListRowButton>
          ))}
        </ListGroup>
      )}
    </PersonPicker>
  );
}

/**
 * Whoever was in the room, one press each. Somebody added by name was there; a team added whole is only listed,
 * since a record nobody checked would say of somebody absent that they were taught.
 */
export function WhoWasThere({
  company,
  groups,
  here,
  onAdd,
  onChange,
  people,
  selfId,
}: {
  company: string;
  groups: readonly Room[];
  here: ReadonlySet<string>;
  onAdd: (people: readonly Person[]) => void;
  onChange: (here: ReadonlySet<string>) => void;
  people: readonly Person[];
  /** Whoever is recording, when somebody else has to record theirs: a team of theirs comes without them. */
  selfId: string | null;
}) {
  const t = useExtracted();
  const title = useWhoWasThere();
  const [isAdding, setIsAdding] = useState(false);
  const isEverybody = people.length > 0 && people.every(({ id }) => here.has(id));

  const toggle = (id: string) => {
    const next = new Set(here);

    if (!next.delete(id)) {
      next.add(id);
    }

    onChange(next);
  };

  return (
    <PageSection>
      <PageSectionHeader>
        <PageSectionTitle>{title}</PageSectionTitle>
        {people.length > 1 && (
          <Button
            edge="end"
            onClick={() => onChange(isEverybody ? new Set() : new Set(people.map(({ id }) => id)))}
            size="sm"
            variant="ghost"
          >
            {isEverybody
              ? t({ description: "[button] Unmarks every person of a list.", message: "Nobody" })
              : t({ description: "[button] Marks every person of a list.", message: "Everybody" })}
          </Button>
        )}
      </PageSectionHeader>
      <ListGroup>
        {people.map((person) => (
          <ListRowButton
            aria-pressed={here.has(person.id)}
            chevron={false}
            key={person.id}
            onClick={() => toggle(person.id)}
          >
            <ListRowLeading>
              <PersonAvatar person={person} size="default" />
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle>{person.name}</ListRowTitle>
            </ListRowContent>
            <span className="self-center">
              <StatusMark status={here.has(person.id) ? "done" : "todo"} />
            </span>
          </ListRowButton>
        ))}
        <ListRowButton chevron={false} onClick={() => setIsAdding(true)}>
          <ListRowIcon>
            <PlusIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>
              {t({
                description:
                  "[button] Adds a person, or a whole team, to the list of who was in a training.",
                message: "Add people",
              })}
            </ListRowTitle>
          </ListRowContent>
        </ListRowButton>
      </ListGroup>
      {isAdding && (
        <AddPeople
          company={company}
          groups={groups}
          onClose={() => setIsAdding(false)}
          onPerson={(person) => {
            onAdd([person]);
            onChange(new Set([...here, person.id]));
            setIsAdding(false);
          }}
          onTeam={(team) => {
            onAdd(team.filter(({ id }) => id !== selfId));
            setIsAdding(false);
          }}
        />
      )}
    </PageSection>
  );
}
