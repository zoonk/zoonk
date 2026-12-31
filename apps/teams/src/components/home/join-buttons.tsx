"use client";

import { usePlanSheet } from "@/components/billing/plan-sheet-context";
import { useChange } from "@/components/use-change";
import { approvePeopleAction, declinePeopleAction } from "@/lib/actions/company-actions";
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

export type Joining = { email: string; group: string | null; id: string; name: string };

type Props = { company: string; people: readonly Joining[] };

const MOST_NAMED = 2;

/** Whoever the company has no plan for yet gets in when it has one, so its sheet opens. */
function useLetIn(company: string) {
  const t = useExtracted();
  const format = useFormatter();
  const openPlan = usePlanSheet();
  const { change, pending } = useChange();

  const letIn = (people: readonly Joining[], onDone: (words: string) => void) =>
    change(
      () =>
        approvePeopleAction(
          company,
          people.map(({ id }) => id),
        ),
      {
        onReady: ({ in: count, needsPlan }) => {
          if (needsPlan > 0) {
            void openPlan();
            onDone(t("They get in once your plan starts"));
            return;
          }

          onDone(
            people.length <= MOST_NAMED
              ? t({
                  description:
                    "After somebody let one or two people into their company. {names} are their first names.",
                  message: "{count, plural, one {{names} is in} other {{names} are in}}",
                  values: {
                    count,
                    names: format.list(people.map(({ name }) => getFirstName(name))),
                  },
                })
              : t("{count, plural, one {# person is in} other {# people are in}}", { count }),
          );
        },
        refusals: { answered: t("Somebody else already answered.") },
      },
    );

  return { letIn, pending };
}

function Decline({
  company,
  onDone,
  person: { id, name },
  size,
}: {
  company: string;
  onDone?: (words: string) => void;
  person: Joining;
  size?: "lg";
}) {
  const t = useExtracted();
  const { change, pending } = useChange();

  return (
    <Button
      aria-label={t({
        description:
          "Names the button “Not ours”, which turns down somebody who asked to join. {name} is that person.",
        message: "Not ours: {name}",
        values: { name },
      })}
      busy={pending}
      onClick={() =>
        change(() => declinePeopleAction(company, [id]), {
          onReady: () =>
            onDone?.(
              t({
                description:
                  "After somebody turned down a person who asked to join their company. {name} is that person.",
                message: "{name} won’t get in",
                values: { name: getFirstName(name) },
              }),
            ),
          refusals: { answered: t("Somebody else already answered.") },
        })
      }
      size={size}
      variant="outline"
    >
      {t({ description: "Turns down somebody who asked to join.", message: "Not ours" })}
    </Button>
  );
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
            onClick={() => letIn([person], () => null)}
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
  const { letIn, pending } = useLetIn(company);
  const [first, ...others] = people;

  return (
    <>
      {first && others.length === 0 && (
        <Decline company={company} onDone={settle} person={first} size="lg" />
      )}
      {others.length > 0 && <OneByOne company={company} people={people} />}
      <EnterButton busy={pending} onClick={() => letIn(people, settle)} size="lg">
        {t("{count, plural, one {Let in} =2 {Let both in} other {Let all # in}}", {
          count: people.length,
        })}
      </EnterButton>
    </>
  );
}
