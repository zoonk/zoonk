"use client";

import { useNames } from "@/components/people/list-notes";
import { PersonPicker } from "@/components/people/person-picker";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { searchByWords } from "@zoonk/utils/word-search";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type NamedThing } from "./giving";

type Person = { id: string; name: string };
type Asked = NonNullable<NamedThing["law"]>["asked"];
type Said = readonly { id: string; people: readonly Person[] }[];

/** Who was ticked for each question. One nobody touched isn't here, and what the company said before stands. */
export type Ticked = Readonly<Record<string, readonly Person[]>>;

export function toTicked(ticked: Ticked): { id: string; personIds: string[] }[] | undefined {
  const answers = Object.entries(ticked).map(([id, people]) => ({
    id,
    personIds: people.map((person) => person.id),
  }));

  return answers.length > 0 ? answers : undefined;
}

/** What a law asks and no list tells, such as who is under 18: one question, with these people to tick. */
export function AskedGroups({
  asked,
  company,
  onChange,
  people,
  said,
  ticked,
}: {
  asked: Asked;
  company: string;
  onChange: (ticked: Ticked) => void;
  /** Whoever it's asked of. Without it, everybody at the company, found by name. */
  people?: readonly Person[];
  said: Said;
  ticked: Ticked;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const toNames = useNames();
  const [openId, setOpenId] = useState<string | null>(null);

  if (asked.length === 0) {
    return null;
  }

  const isHere = ({ id }: Person) => !people || people.some((person) => person.id === id);

  const questions = asked.map(({ id, question }) => ({
    id,
    question: question[locale] ?? question.en ?? "",
    them: (ticked[id] ?? said.find((group) => group.id === id)?.people ?? []).filter((person) =>
      isHere(person),
    ),
  }));

  const open = questions.find(({ id }) => id === openId);

  return (
    <>
      <ListGroup>
        {questions.map(({ id, question, them }) => (
          <ListRowButton disabled={people?.length === 0} key={id} onClick={() => setOpenId(id)}>
            <ListRowContent>
              <ListRowTitle>{question}</ListRowTitle>
            </ListRowContent>
            <ListRowTrailing>
              {them.length > 0
                ? toNames(them.map(({ name }) => name))
                : t({
                    description:
                      "The answer so far to a question about a group of people, such as “Is anybody under 18?”.",
                    message: "Nobody",
                  })}
            </ListRowTrailing>
          </ListRowButton>
        ))}
      </ListGroup>
      {open && (
        <PersonPicker
          busy={false}
          company={company}
          {...(people && {
            find: (_: string, search: string) =>
              Promise.resolve(
                search.trim()
                  ? searchByWords([...people], { search, toText: ({ name }) => name })
                  : [...people],
              ),
          })}
          onClose={() => setOpenId(null)}
          onPick={(person) =>
            onChange({
              ...ticked,
              [open.id]: open.them.some(({ id }) => id === person.id)
                ? open.them.filter(({ id }) => id !== person.id)
                : [...open.them, person],
            })
          }
          picked={new Set(open.them.map(({ id }) => id))}
          title={open.question}
        />
      )}
    </>
  );
}
