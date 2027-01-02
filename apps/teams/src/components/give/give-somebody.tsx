"use client";

import { toFacePerson } from "@/components/look/to-face-person";
import { useFoundPeople } from "@/components/people/use-found-people";
import { findPeopleAction } from "@/lib/actions/company-actions";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@zoonk/ui/components/input-group";
import { SearchIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type PickedPerson } from "./giving";

const FACE_SIZE = 32;
const MOST_FOUND = 8;

export function PickedPeople({
  onChange,
  people,
}: {
  onChange: (people: PickedPerson[]) => void;
  people: readonly PickedPerson[];
}) {
  const t = useExtracted();

  return (
    <ul className="flex flex-wrap gap-2">
      {people.map((person) => (
        <li key={person.id}>
          <button
            aria-label={t({
              description: "A button. Somebody picked by name doesn't get it after all.",
              message: "Take out {name}",
              values: { name: person.name },
            })}
            className="bg-muted ring-foreground focus-visible:ring-ring/50 flex h-11 items-center gap-2 rounded-full ps-1.5 pe-3 text-sm font-medium ring-2 outline-none focus-visible:ring-[3px]"
            onClick={() => onChange(people.filter(({ id }) => id !== person.id))}
            type="button"
          >
            <PersonFace isNamed person={toFacePerson(person)} size={FACE_SIZE} />
            {person.name}
            <XIcon aria-hidden="true" className="text-muted-foreground size-3.5" />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** People found by what's typed. A person found joins the ones picked, and the field is empty again. */
export function FindSomebody({
  company,
  onPick,
  picked,
}: {
  company: string;
  onPick: (person: PickedPerson) => void;
  picked: readonly PickedPerson[];
}) {
  const t = useExtracted();
  const [words, setWords] = useState("");

  const { people: found } = useFoundPeople({
    find: async (search) => (search.trim() ? findPeopleAction(company, search) : []),
    search: words,
  });

  const known = new Set(picked.map(({ id }) => id));
  const people = found?.filter(({ id }) => !known.has(id));

  const label = t({
    description: "A field under a company's teams: finds one person to give something to.",
    message: "Or somebody by name",
  });

  return (
    <div className="flex flex-col gap-2">
      <InputGroup>
        <InputGroupAddon>
          <SearchIcon aria-hidden="true" />
        </InputGroupAddon>
        <InputGroupInput
          aria-label={label}
          onChange={(event) => setWords(event.target.value)}
          // Enter gives what was picked, and somebody typing a name isn't done picking.
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              const [first] = people ?? [];

              if (first) {
                onPick(first);
                setWords("");
              }
            }
          }}
          placeholder={label}
          type="search"
          value={words}
        />
      </InputGroup>
      {words.trim() !== "" && (
        <ul aria-live="polite" className="flex flex-col">
          {people?.slice(0, MOST_FOUND).map((person) => (
            <li key={person.id}>
              <button
                className="hover:bg-muted focus-visible:ring-ring/50 flex min-h-11 w-full items-center gap-3 rounded-lg px-2 text-start text-sm font-medium outline-none focus-visible:ring-[3px]"
                onClick={() => {
                  onPick(person);
                  setWords("");
                }}
                type="button"
              >
                <PersonFace isNamed person={toFacePerson(person)} size={FACE_SIZE} />
                {person.name}
              </button>
            </li>
          ))}
          {people?.length === 0 && (
            <li className="text-muted-foreground px-2 py-2 text-sm">{t("Nobody by that name")}</li>
          )}
        </ul>
      )}
    </div>
  );
}
