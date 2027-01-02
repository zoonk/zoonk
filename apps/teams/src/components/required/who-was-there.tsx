"use client";

import { EverybodyButton } from "@/components/people/listed-people";
import { PersonPicker } from "@/components/people/person-picker";
import { listShortNames } from "@/components/people/short-names";
import { useChange } from "@/components/use-change";
import { findGroupPeopleAction } from "@/lib/actions/proof-actions";
import { FaceWall, FaceWallAdd, FaceWallPerson } from "@zoonk/learn/_components/face-wall";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { CheckIcon, UsersIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { useState } from "react";

export type Person = { id: string; name: string };

export type Room = Person & { people: number };

function useWhoWasThere(): string {
  const t = useExtracted();

  return t({
    description: "Over the people of a company, to mark the ones who were in a training.",
    message: "Who was there",
  });
}

function AddPeople({
  company,
  groups,
  here,
  onClose,
  onPerson,
  onTeam,
}: {
  company: string;
  groups: readonly Room[];
  here: ReadonlySet<string>;
  onClose: () => void;
  onPerson: (person: Person) => void;
  onTeam: (people: Person[]) => void;
}) {
  const title = useWhoWasThere();
  const format = useFormatter();
  const { change, pending } = useChange();
  const [listed, setListed] = useState<ReadonlySet<string>>(new Set());

  const addTeam = (groupId: string) =>
    change(() => findGroupPeopleAction({ company, groupId }), {
      onReady: (people) => {
        onTeam(people);
        setListed(new Set([...listed, groupId]));
      },
    });

  return (
    <PersonPicker
      busy={pending}
      company={company}
      onClose={onClose}
      onPick={onPerson}
      picked={here}
      title={title}
    >
      {groups.length > 0 && (
        <ListGroup>
          {groups.map(({ id: groupId, name, people }) => (
            <ListRowButton
              chevron={false}
              disabled={pending || listed.has(groupId)}
              key={groupId}
              onClick={() => addTeam(groupId)}
            >
              <ListRowIcon>
                <UsersIcon aria-hidden="true" />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>{name}</ListRowTitle>
              </ListRowContent>
              <ListRowTrailing>
                {listed.has(groupId) ? (
                  <CheckIcon aria-hidden="true" className="size-4" />
                ) : (
                  format.number(people)
                )}
              </ListRowTrailing>
            </ListRowButton>
          ))}
        </ListGroup>
      )}
    </PersonPicker>
  );
}

/** A team comes picked, like somebody added by name, and a press on whoever was absent leaves them out. */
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
  const labels = listShortNames(people);

  const press = (personId: string) =>
    onChange(
      new Set(here.has(personId) ? [...here].filter((id) => id !== personId) : [...here, personId]),
    );

  const isEverybody = people.length > 0 && people.every(({ id }) => here.has(id));

  return (
    <PageSection>
      <PageSectionHeader>
        <PageSectionTitle>{title}</PageSectionTitle>
        {people.length > 1 && (
          <EverybodyButton
            isEverybody={isEverybody}
            onPick={(isAll) => onChange(new Set(isAll ? people.map(({ id }) => id) : []))}
          />
        )}
      </PageSectionHeader>
      <FaceWall>
        {people.map((person) => (
          <FaceWallPerson
            isPicked={here.has(person.id)}
            key={person.id}
            label={labels.get(person.id)}
            open={{ onClick: () => press(person.id) }}
            person={person}
          />
        ))}
        <FaceWallAdd
          label={t({
            description:
              "A button. Adds a person, or a whole team, to the list of who was in a training.",
            message: "Add people",
          })}
          onClick={() => setIsAdding(true)}
        />
      </FaceWall>
      {isAdding && (
        <AddPeople
          company={company}
          groups={groups}
          here={here}
          onClose={() => setIsAdding(false)}
          onPerson={(person) => {
            onAdd([person]);
            press(person.id);
          }}
          onTeam={(team) => {
            const others = team.filter(({ id }) => id !== selfId);
            onAdd(others);
            onChange(new Set([...here, ...others.map(({ id }) => id)]));
          }}
        />
      )}
    </PageSection>
  );
}
