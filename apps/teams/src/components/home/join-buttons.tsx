"use client";

import {
  DeclineButton,
  type LetIn,
  useDecline,
  useLetIn,
} from "@/components/people/answer-joining";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRow,
  ListRowBody,
  ListRowContent,
  ListRowDescription,
  ListRowPicture,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Button } from "@zoonk/ui/components/button";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { getFirstName } from "@zoonk/utils/first-name";
import { useExtracted, useFormatter } from "next-intl";
import { useState } from "react";
import { useSettle } from "./queue-context";

type Joining = { email: string; group: string | null; id: string; name: string };

type Props = { company: string; people: readonly Joining[] };

const MOST_NAMED = 2;

/** What was said stays on the cover: one or two people by their names. */
function useInWords() {
  const t = useExtracted();
  const format = useFormatter();

  const toWords = (people: readonly Joining[], { count, plan, words }: LetIn): string =>
    plan === null && people.length <= MOST_NAMED
      ? t({
          description:
            "After somebody let one or two people into their company. {names} are their first names.",
          message: "{count, plural, one {{names} is in} other {{names} are in}}",
          values: { count, names: format.list(people.map(({ name }) => getFirstName(name))) },
        })
      : words;

  return toWords;
}

function Decline({
  company,
  onDone,
  person,
  size,
}: {
  company: string;
  onDone?: (words: string) => void;
  person: Joining;
  size?: "lg";
}) {
  const t = useExtracted();
  const { decline, pending } = useDecline(company);

  const press = () =>
    decline(person, () =>
      onDone?.(
        t({
          description:
            "After somebody turned down a person who asked to join their company. {name} is that person.",
          message: "{name} won’t get in",
          values: { name: getFirstName(person.name) },
        }),
      ),
    );

  return <DeclineButton busy={pending} onClick={press} person={person} size={size} />;
}

function PersonRow({ company, person }: { company: string; person: Joining }) {
  const t = useExtracted();
  const { letIn, pending } = useLetIn(company);

  return (
    <ListRow>
      <ListRowPicture>
        <PersonFace isNamed person={person} size="100cqw" />
      </ListRowPicture>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>{person.name}</ListRowTitle>
          <ListRowDescription className="wrap-anywhere">{person.email}</ListRowDescription>
        </ListRowContent>
        <span className="ms-auto flex flex-wrap items-center justify-end gap-2">
          <Decline company={company} person={person} />
          <Button
            aria-label={t({
              description: "Names the button “Let in”. {name} is somebody who asked to join.",
              message: "Let in {name}",
              values: { name: person.name },
            })}
            busy={pending}
            onClick={() => letIn([person])}
          >
            {t({
              description: "A button. Says yes to somebody who asked to join.",
              message: "Let in",
            })}
          </Button>
        </span>
      </ListRowBody>
    </ListRow>
  );
}

function OneByOne({ company, people }: Props) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(false);

  const title = t({
    description: "Title over the people who asked to join a company.",
    message: "Want to join",
  });

  return (
    <>
      <Button onClick={() => setIsOpen(true)} size="lg" variant="outline">
        {t({
          description: "A button. Answers each person who asked to join, instead of all at once.",
          message: "One by one",
        })}
      </Button>
      <Drawer onOpenChange={setIsOpen} open={isOpen}>
        <DrawerPopup>
          <SheetHeader>
            <DrawerTitle>{title}</DrawerTitle>
          </SheetHeader>
          <DrawerContent>
            <ListGroup>
              {people.map((person) => (
                <PersonRow company={company} key={person.id} person={person} />
              ))}
            </ListGroup>
          </DrawerContent>
        </DrawerPopup>
      </Drawer>
    </>
  );
}

export function JoinButtons({ company, people }: Props) {
  const t = useExtracted();
  const settle = useSettle();
  const toWords = useInWords();
  const { letIn, pending } = useLetIn(company);
  const [first, ...others] = people;

  return (
    <>
      {first && others.length === 0 && (
        <Decline company={company} onDone={settle} person={first} size="lg" />
      )}
      {others.length > 0 && <OneByOne company={company} people={people} />}
      <EnterButton
        busy={pending}
        onClick={() => letIn(people, (answer) => settle(toWords(people, answer)))}
        size="lg"
      >
        {t("{count, plural, one {Let in} =2 {Let both in} other {Let all # in}}", {
          count: people.length,
        })}
      </EnterButton>
    </>
  );
}
