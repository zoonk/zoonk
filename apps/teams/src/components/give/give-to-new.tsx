"use client";

import { type PeopleList } from "@/components/people/list-questions";
import { useChange } from "@/components/use-change";
import { DrawerContent } from "@zoonk/ui/components/drawer";
import { useState } from "react";
import { bringNewAction } from "./give-actions";
import { GiveFooter } from "./give-footer";
import { GiveLink } from "./give-link";
import { type FormProps, LinkButton } from "./give-parts";
import { GiveWhen } from "./give-when";
import { type NewName, NewNames, listWritten, toNewName } from "./new-names";
import { PickLawGroup } from "./pick-law-group";
import { toGroup, useDraft } from "./use-draft";
import { useGiveIt } from "./use-give-it";
import { useNewPrice } from "./use-new-price";
import { usePlanFirst } from "./use-plan-first";
import { useTerms } from "./use-terms";
import { WhoTheyAre } from "./who-they-are";

/** For a company with nobody else in it: whoever it's for comes in with it. */
export function GiveToNew({ choices, company, from, onBack, onDone, today, what }: FormProps) {
  const { law, minutes, thing } = what;
  const [names, setNames] = useState<NewName[]>(() => [toNewName()]);
  const [draft, setDraft] = useDraft({ from, what });
  const bringing = useChange();
  /** What was typed, when it asks who somebody is. */
  const [asked, setAsked] = useState<PeopleList | null>(null);

  const offer = choices?.offer ?? null;

  const { giveIt, isLinking, link, pending, sendToChat } = useGiveIt({
    arriving: 0,
    company,
    onDone,
    preview: null,
    waiting: 0,
  });

  const written = listWritten(names);
  const price = useNewPrice(offer, written.length);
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

  // With no plan they wait, and come in the moment it starts.
  const giveThem = (personIds: string[]) => {
    const to = { groupIds: [], kind: "some" as const, personIds };
    planFirst(() => giveIt({ ...giving, to, whoeverJoins: false }), to);
  };

  const bringThem = () =>
    bringing.change(
      () =>
        bringNewAction({ company, people: written.map(({ email, name }) => ({ email, name })) }),
      {
        onReady: (brought) =>
          "list" in brought ? setAsked(brought.list) : giveThem(brought.personIds),
      },
    );

  if (link) {
    return <GiveLink offer={offer} path={link} what={what} />;
  }

  if (asked) {
    return (
      <>
        <WhoTheyAre
          company={company}
          isGiving={pending}
          list={asked}
          offer={offer}
          onBack={() => setAsked(null)}
          onBrought={giveThem}
          onRead={setAsked}
        />
        {plan}
      </>
    );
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
