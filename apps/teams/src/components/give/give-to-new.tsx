"use client";

import { countOnPlan } from "@/components/billing/count-on-plan";
import { StartPaying } from "@/components/billing/start-paying";
import { type PeopleList } from "@/components/people/list-questions";
import { useChange } from "@/components/use-change";
import { getGivePath } from "@/lib/give-paths";
import { DrawerContent } from "@zoonk/ui/components/drawer";
import { useState } from "react";
import { bringNewAction } from "./give-actions";
import { GiveFooter } from "./give-footer";
import { GiveLink } from "./give-link";
import { type FormProps, LinkButton } from "./give-parts";
import { GiveWhen } from "./give-when";
import { type Thing } from "./giving";
import { type NewName, NewNames, listWritten, toNewName } from "./new-names";
import { PickLawGroup } from "./pick-law-group";
import { toGroup, useDraft } from "./use-draft";
import { useGiveIt } from "./use-give-it";
import { useNewPrice } from "./use-new-price";
import { useTerms } from "./use-terms";
import { WhoTheyAre } from "./who-they-are";

/** Where they come back to from paying. A language has no page of its own here, so its bill opens. */
function toPage(thing: Thing): string | undefined {
  return thing.kind === "training" || thing.kind === "situation" ? getGivePath(thing) : undefined;
}

/** For a company with nobody else in it: whoever it's for comes in with it. */
export function GiveToNew({ choices, company, from, onBack, onDone, today, what }: FormProps) {
  const { law, minutes, thing } = what;
  const [names, setNames] = useState<NewName[]>(() => [toNewName()]);
  const [draft, setDraft] = useDraft({ from, what });
  const bringing = useChange();
  /** What was typed, when it asks who somebody is. */
  const [asked, setAsked] = useState<PeopleList | null>(null);

  const offer = choices?.offer ?? null;
  const needsPlan = offer?.isPaying === false;
  const [isPaying, setIsPaying] = useState(false);

  const { giveIt, link, pending, sendToChat } = useGiveIt({
    arriving: 0,
    company,
    onDone,
    preview: null,
    waiting: 0,
  });

  const written = listWritten(names);
  const price = useNewPrice(offer, written.length);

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
  const giveThem = (personIds: string[]) =>
    needsPlan
      ? setIsPaying(true)
      : giveIt({ ...giving, to: { groupIds: [], kind: "some", personIds }, whoeverJoins: false });

  const bringThem = () =>
    bringing.change(
      () =>
        bringNewAction({ company, people: written.map(({ email, name }) => ({ email, name })) }),
      {
        onReady: (brought) =>
          "list" in brought ? setAsked(brought.list) : giveThem(brought.personIds),
      },
    );

  const paying = offer && (
    <StartPaying
      company={company}
      offer={offer}
      onOpenChange={setIsPaying}
      open={isPaying}
      page={toPage(thing)}
      people={countOnPlan(offer, written.length)}
    />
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
        {paying}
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
          busy={pending}
          onClick={() => askFirst(() => (needsPlan ? setIsPaying(true) : sendToChat(giving)))}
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
      {paying}
    </>
  );
}
