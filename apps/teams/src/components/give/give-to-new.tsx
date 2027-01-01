"use client";

import { useAddedPrice, useTeamPrice } from "@/components/billing/use-price";
import { useChange } from "@/components/use-change";
import { type Offer } from "@/lib/billing";
import { DrawerContent } from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { bringPeopleAction } from "./give-actions";
import { GiveFooter } from "./give-footer";
import { GiveLink } from "./give-link";
import { type FormProps, LinkButton } from "./give-parts";
import { GiveWhen } from "./give-when";
import { type NewName, NewNames, listWritten, toNewName } from "./new-names";
import { PickLawGroup } from "./pick-law-group";
import { toGroup, useDraft } from "./use-draft";
import { useGiveIt } from "./use-give-it";
import { usePlanFirst } from "./use-plan-first";
import { useTerms } from "./use-terms";

/** What they add to the bill, or what all of them cost where there's no plan yet. Null with a contract. */
function usePrice(offer: Offer | null, people: number): string | null {
  const t = useExtracted();
  const added = useAddedPrice(offer, people);
  const whole = useTeamPrice(offer, people + 1);

  if (offer?.isPaying === false) {
    return people > 0 ? whole : null;
  }

  return added === null
    ? null
    : t({
        description:
          "Beside a button that gives a course to people who aren't at the company yet: what they add to its bill. {price} is a price, such as $10.",
        message: "{price} more a month",
        values: { price: added },
      });
}

/** For a company with nobody else in it: whoever it's for comes in with it. */
export function GiveToNew({ choices, company, from, onBack, onDone, today, what }: FormProps) {
  const { law, minutes, thing } = what;
  const [names, setNames] = useState<NewName[]>(() => [toNewName()]);
  const [draft, setDraft] = useDraft({ from, what });
  const bringing = useChange();

  const offer = choices?.offer ?? null;

  const { giveIt, isLinking, link, pending, sendToChat } = useGiveIt({
    arriving: 0,
    company,
    onDone,
    preview: null,
    waiting: 0,
  });

  const written = listWritten(names);
  const price = usePrice(offer, written.length);
  const { plan, planFirst } = usePlanFirst({ added: written.length, company, offer, thing });

  const { askFirst, giving, lawDueIn, left, question, toldOn, when } = useTerms({
    choices,
    company,
    draft,
    from,
    preview: null,
    today,
    what,
  });

  const bringThem = () =>
    bringing.change(
      () =>
        bringPeopleAction({ company, people: written.map(({ email, name }) => ({ email, name })) }),
      {
        // With no plan they wait, and come in the moment it starts.
        onReady: ({ personIds }) =>
          planFirst(() =>
            giveIt({
              ...giving,
              to: { groupIds: [], kind: "some", personIds },
              whoeverJoins: false,
            }),
          ),
      },
    );

  if (link) {
    return <GiveLink offer={offer} path={link} what={what} />;
  }

  return (
    <>
      <DrawerContent className="flex flex-col gap-6 pt-2">
        <PickLawGroup
          groups={law?.groups}
          onPick={(group) =>
            setDraft({ ...draft, ...toGroup({ draft, from, group, minutes, thing }) })
          }
          picked={draft.lawGroup ? [draft.lawGroup] : []}
        />
        <NewNames names={names} onChange={setNames} />
        <GiveWhen
          lawDueIn={lawDueIn}
          onChange={(picked) => setDraft({ ...draft, when: picked })}
          today={today}
          toldOn={toldOn}
          when={when}
          withDaysIn={false}
        />
        <LinkButton
          busy={isLinking}
          onClick={() => askFirst(() => planFirst(() => sendToChat(giving)))}
        />
      </DrawerContent>
      <GiveFooter
        canGive={written.length > 0}
        isDayKnown
        left={left}
        onBack={onBack}
        onGive={() =>
          left > 0
            ? askFirst(() => {
                /* The button says the next thing. */
              })
            : bringThem()
        }
        pending={pending || bringing.pending}
        people={written.length}
        preview={null}
        price={price}
        whoeverJoins={false}
      />
      {question}
      {plan}
    </>
  );
}
