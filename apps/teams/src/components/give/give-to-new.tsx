"use client";

import { useMoney } from "@/components/billing/use-money";
import { useQuestionsFirst } from "@/components/required/use-questions-first";
import { useChange } from "@/components/use-change";
import { DrawerContent } from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type GiveChoices, bringPeopleAction } from "./give-actions";
import { GiveFooter } from "./give-footer";
import { GiveLink } from "./give-link";
import { type FormProps, LinkButton } from "./give-parts";
import { GiveWhen } from "./give-when";
import { getProposedDay, toGiving } from "./giving";
import { type NewName, NewNames, listWritten, toNewName } from "./new-names";
import { PickLawGroup } from "./pick-law-group";
import { getLawDueIn, toGroup, useDraft } from "./use-draft";
import { useGiveIt } from "./use-give-it";
import { getToldOn } from "./use-preview";

/** What new people add to the bill each month. Null where a contract says it, or for whoever doesn't answer for the bill. */
function useAddedPrice(choices: GiveChoices | null, people: number): string | null {
  const t = useExtracted();
  const offer = choices?.offer ?? null;
  const money = useMoney(offer?.currency ?? "usd");

  return offer && !offer.isContract && people > 0
    ? t({
        description:
          "Beside a button that gives a course to people who aren't at the company yet: what they add to its bill. {price} is a price, such as $10.",
        message: "{price} more a month",
        values: { price: money((offer.cardCents ?? offer.personCents) * people) },
      })
    : null;
}

/** For a company with nobody else in it: whoever it's for comes in with it. */
export function GiveToNew({ choices, company, from, onBack, onDone, today, what }: FormProps) {
  const { law, minutes, thing } = what;
  const [names, setNames] = useState<NewName[]>(() => [toNewName()]);
  const [draft, setDraft] = useDraft({ from, what });
  const bringing = useChange();
  const { askFirst, left, question } = useQuestionsFirst(company, from.first);

  const { giveByLink, giveIt, link, pending } = useGiveIt({
    arriving: 0,
    company,
    onDone,
    preview: null,
    waiting: 0,
  });

  const written = listWritten(names);
  const price = useAddedPrice(choices, written.length);
  const toldOn = getToldOn({ choices, preview: null, today });
  const when = draft.when ?? { day: getProposedDay(toldOn), kind: "day" };
  const giving = toGiving(draft, { from, thing, when });
  const lawDueIn = getLawDueIn({ draft, law });

  const bringThem = () =>
    bringing.change(
      () =>
        bringPeopleAction({ company, people: written.map(({ email, name }) => ({ email, name })) }),
      {
        onReady: ({ personIds }) =>
          giveIt({ ...giving, to: { groupIds: [], kind: "some", personIds }, whoeverJoins: false }),
      },
    );

  if (link) {
    return <GiveLink offer={choices?.offer ?? null} path={link} />;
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
          onClick={() =>
            askFirst(() => giveByLink({ ...giving, to: { kind: "everyone" }, whoeverJoins: true }))
          }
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
    </>
  );
}
