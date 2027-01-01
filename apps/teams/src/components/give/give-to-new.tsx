"use client";

import { countOnPlan } from "@/components/billing/count-on-plan";
import { StartPaying } from "@/components/billing/start-paying";
import { useAddedPrice, useTeamPrice } from "@/components/billing/use-price";
import { useChange } from "@/components/use-change";
import { type Offer } from "@/lib/billing";
import { getGivePath } from "@/lib/give-paths";
import { DrawerContent } from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { bringPeopleAction } from "./give-actions";
import { GiveFooter } from "./give-footer";
import { GiveLink } from "./give-link";
import { type FormProps, LinkButton } from "./give-parts";
import { GiveWhen } from "./give-when";
import { type Thing } from "./giving";
import { type NewName, NewNames, listWritten, toNewName } from "./new-names";
import { PickLawGroup } from "./pick-law-group";
import { toGroup, useDraft } from "./use-draft";
import { useGiveIt } from "./use-give-it";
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

/** Where they come back to from paying. A language has no page of its own here, so its bill opens. */
function toPage(thing: Thing, personIds: readonly string[]): string | undefined {
  return thing.kind === "training" || thing.kind === "situation"
    ? getGivePath(thing, personIds)
    : undefined;
}

/** For a company with nobody else in it: whoever it's for comes in with it. */
export function GiveToNew({ choices, company, from, onBack, onDone, today, what }: FormProps) {
  const { law, minutes, thing } = what;
  const [names, setNames] = useState<NewName[]>(() => [toNewName()]);
  const [draft, setDraft] = useDraft({ from, what });
  const bringing = useChange();

  const offer = choices?.offer ?? null;
  const needsPlan = offer?.isPaying === false;
  const [isPaying, setIsPaying] = useState(false);
  const [brought, setBrought] = useState<readonly string[]>([]);

  const { giveIt, link, pending, sendToChat } = useGiveIt({
    arriving: 0,
    company,
    onDone,
    preview: null,
    waiting: 0,
  });

  const written = listWritten(names);
  const price = usePrice(offer, written.length);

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
        onReady: ({ personIds }) => {
          if (needsPlan) {
            setBrought(personIds);
            setIsPaying(true);
          } else {
            giveIt({
              ...giving,
              to: { groupIds: [], kind: "some", personIds },
              whoeverJoins: false,
            });
          }
        },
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
      {offer && (
        <StartPaying
          company={company}
          offer={offer}
          onOpenChange={setIsPaying}
          open={isPaying}
          page={toPage(thing, brought)}
          people={countOnPlan(offer, written.length)}
        />
      )}
    </>
  );
}
