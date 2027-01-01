"use client";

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
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { getFirstName } from "@zoonk/utils/first-name";
import { useExtracted, useFormatter } from "next-intl";
import { useState } from "react";
import { DeclineButton, type LetIn, useDecline, useLetIn } from "./answer-joining";

type Joining = { email: string; id: string; name: string };

/** `plan`: whether its sheet opened, where whoever was let in waits for one. */
type OnAnswer = (words: string, plan: LetIn["plan"]) => void;

/** More than these don't fit beside one press, so their names open first. */
const MOST_NAMED = 2;

/** Who they are, with the email each logged in with, since they typed the name. */
export function useJoinWords() {
  const t = useExtracted();
  const format = useFormatter();

  return (people: readonly Joining[]): { line?: string; title: string } => {
    const count = people.length;

    return count <= MOST_NAMED
      ? {
          line: format.list(people.map(({ email }) => email)),
          title: t("{count, plural, one {{names} wants to join} other {{names} want to join}}", {
            count,
            names: format.list(people.map(({ name }) => getFirstName(name))),
          }),
        }
      : {
          title: t("{count, plural, one {# person wants to join} other {# people want to join}}", {
            count,
          }),
        };
  };
}

/** What was said: of one or two people, by their names. */
function useInWords() {
  const t = useExtracted();
  const format = useFormatter();

  return (people: readonly Joining[], { count, plan, words }: LetIn): string =>
    plan === null && people.length <= MOST_NAMED
      ? t({
          description:
            "After somebody let one or two people into their company. {names} are their first names.",
          message: "{count, plural, one {{names} is in} other {{names} are in}}",
          values: { count, names: format.list(people.map(({ name }) => getFirstName(name))) },
        })
      : words;
}

function Decline({
  company,
  onAnswer,
  person,
  size,
}: {
  company: string;
  onAnswer?: OnAnswer;
  person: Joining;
  size?: "lg";
}) {
  const t = useExtracted();
  const { decline, pending } = useDecline(company);

  const press = () =>
    decline(person, () =>
      onAnswer?.(
        t({
          description:
            "After somebody turned down a person who asked to join their company. {name} is that person.",
          message: "{name} won’t get in",
          values: { name: getFirstName(person.name) },
        }),
        null,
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

function LetInButton({
  company,
  onAnswer,
  people,
}: {
  company: string;
  onAnswer: OnAnswer;
  people: readonly Joining[];
}) {
  const t = useExtracted();
  const toWords = useInWords();
  const { letIn, pending } = useLetIn(company);

  return (
    <EnterButton
      busy={pending}
      onClick={() => letIn(people, (answer) => onAnswer(toWords(people, answer), answer.plan))}
      size="lg"
    >
      {t("{count, plural, one {Let in} =2 {Let both in} other {Let all # in}}", {
        count: people.length,
      })}
    </EnterButton>
  );
}

/** The answers to whoever asked to join. Nobody is let in by a press that doesn't show them. */
export function JoinButtons({
  company,
  onAnswer,
  people,
}: {
  company: string;
  onAnswer: OnAnswer;
  people: readonly Joining[];
}) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(false);
  const [first, ...others] = people;
  const isNamed = people.length <= MOST_NAMED;

  return (
    <>
      {first && others.length === 0 && (
        <Decline company={company} onAnswer={onAnswer} person={first} size="lg" />
      )}
      {isNamed && others.length > 0 && (
        <Button onClick={() => setIsOpen(true)} size="lg" variant="outline">
          {t({
            description: "A button. Answers each person who asked to join, instead of all at once.",
            message: "One by one",
          })}
        </Button>
      )}
      {isNamed ? (
        <LetInButton company={company} onAnswer={onAnswer} people={people} />
      ) : (
        <EnterButton onClick={() => setIsOpen(true)} size="lg">
          {t({ description: "[open-action] Opens what a page names.", message: "Open" })}
        </EnterButton>
      )}
      <Drawer onOpenChange={setIsOpen} open={isOpen}>
        <DrawerPopup>
          <SheetHeader>
            <DrawerTitle>
              {t({
                description: "Title over the people who asked to join a company.",
                message: "Want to join",
              })}
            </DrawerTitle>
          </SheetHeader>
          <DrawerContent>
            <ListGroup>
              {people.map((person) => (
                <PersonRow company={company} key={person.id} person={person} />
              ))}
            </ListGroup>
          </DrawerContent>
          {others.length > 0 && (
            <DrawerFooter>
              <LetInButton
                company={company}
                onAnswer={(words, plan) => {
                  setIsOpen(false);
                  onAnswer(words, plan);
                }}
                people={people}
              />
            </DrawerFooter>
          )}
        </DrawerPopup>
      </Drawer>
    </>
  );
}
