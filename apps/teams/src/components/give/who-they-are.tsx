"use client";

import { useListQuestion } from "@/components/people/list-question";
import { type PeopleList } from "@/components/people/list-questions";
import { useListChoices } from "@/components/people/use-list-choices";
import { useChange } from "@/components/use-change";
import { type Offer } from "@/lib/billing";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { PictureRow } from "@zoonk/learn/_components/picture-row";
import { DrawerContent } from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { bringAnsweredAction, readNewAction } from "./give-actions";
import { GiveFooter } from "./give-footer";
import { useNewPrice } from "./use-new-price";

/**
 * Whoever was typed, when one of them may be somebody the company has: a question at a time, then who gets it.
 * Nobody new is in before the press.
 */
export function WhoTheyAre({
  company,
  isGiving,
  list,
  offer,
  onBack,
  onBrought,
  onRead,
}: {
  company: string;
  isGiving: boolean;
  list: PeopleList;
  offer: Offer | null;
  onBack: () => void;
  onBrought: (personIds: string[]) => void;
  onRead: (list: PeopleList) => void;
}) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const choices = useListChoices(list);
  // They're added once, also when giving it to them has to be pressed again.
  const [brought, setBrought] = useState<string[] | null>(null);
  const { coming, input, there } = choices;
  const price = useNewPrice(offer, coming.length);

  const question = useListQuestion({
    choices,
    company,
    list,
    onSaved: () =>
      change(() => readNewAction({ company, input: { listId: list.id } }), { onReady: onRead }),
  });

  if (question) {
    return <DrawerContent className="pt-2 pb-6">{question}</DrawerContent>;
  }

  const getting: { email?: string; id: string; name: string }[] = [
    ...there,
    ...coming.map(({ email, name }) => ({ email, id: email, name })),
  ];

  const bring = () =>
    change(() => bringAnsweredAction({ company, input }), {
      onReady: ({ personIds }) => {
        setBrought(personIds);
        onBrought(personIds);
      },
    });

  return (
    <>
      <DrawerContent className="pt-2">
        <ListGroup
          aria-label={t({
            description:
              "Over fields for the names and emails of whoever gets a course, at a company with nobody in it yet.",
            message: "Who gets it?",
          })}
        >
          {getting.map((person) => (
            <PictureRow
              art={<PersonFace person={person} size="100cqw" />}
              key={person.id}
              title={person.name}
            >
              {person.email}
            </PictureRow>
          ))}
        </ListGroup>
      </DrawerContent>
      <GiveFooter
        canGive={getting.length > 0}
        isDayKnown
        left={0}
        onBack={onBack}
        onGive={() => (brought ? onBrought(brought) : bring())}
        pending={pending || isGiving}
        people={getting.length}
        preview={null}
        price={price}
        whoeverJoins={false}
      />
    </>
  );
}
