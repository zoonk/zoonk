"use client";

import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { DrawerContent } from "@zoonk/ui/components/drawer";
import { useExtracted } from "next-intl";
import { AskedGroups } from "./asked-groups";
import { type GiveChoices } from "./give-actions";
import { GiveFooter } from "./give-footer";
import { GiveLink } from "./give-link";
import { GiveMore } from "./give-more";
import { GiveNotes } from "./give-notes";
import { type FormProps, LinkButton } from "./give-parts";
import { GiveWhen } from "./give-when";
import { GiveTo, GiveWho } from "./give-who";
import {
  type Draft,
  type GiveFrom,
  type NamedThing,
  type PickedTo,
  getDueIn,
  hasTargets,
  mayBeJoined,
} from "./giving";
import { PickLawGroup } from "./pick-law-group";
import { getFirstWhen, toGroup, useDraft } from "./use-draft";
import { useGiveIt } from "./use-give-it";
import { usePlanFirst } from "./use-plan-first";
import { countArriving, countPeople, countWaiting, knowsDay, usePreview } from "./use-preview";
import { useTerms } from "./use-terms";

/** A link brings people to one team, or to the company. */
function canLink({ draft, from }: { draft: Draft; from: GiveFrom }): boolean {
  return (
    !from.people &&
    draft.people.length === 0 &&
    (Boolean(from.group) || draft.everyone || draft.groupIds.length === 1)
  );
}

/** Days after somebody starts are only for whoever joins. */
function keepsDays(draft: Draft, from: GiveFrom): boolean {
  return getDueIn(draft.when) === null || (draft.whoeverJoins && mayBeJoined(draft, from));
}

function JoinedSwitch({
  draft,
  from,
  onChange,
  targets,
}: {
  draft: Draft;
  from: GiveFrom;
  onChange: (change: Partial<Draft>) => void;
  targets: GiveChoices["targets"] | null;
}) {
  const t = useExtracted();
  const only = draft.groupIds.length === 1 ? draft.groupIds[0] : undefined;
  const team = from.group ?? targets?.groups.find(({ id }) => id === only);

  if (!mayBeJoined(draft, from)) {
    return null;
  }

  return (
    <SwitchSettingRow
      checked={draft.whoeverJoins}
      label={
        team && !draft.everyone
          ? t({
              description: "A switch: people who join a team later get it too. {name} is the team.",
              message: "And whoever joins {name}",
              values: { name: team.name },
            })
          : t({
              description: "A switch: people who join later get it too.",
              message: "And whoever joins later",
            })
      }
      onCheckedChange={(whoeverJoins) => onChange({ whoeverJoins })}
    />
  );
}

/** Who gets it: whoever the sheet was opened for, or whoever is picked in it. */
function WhoGetsIt({
  choices,
  company,
  draft,
  from,
  law,
  onChange,
  said,
}: Pick<FormProps, "choices" | "company" | "from"> &
  Pick<NamedThing, "law"> & {
    draft: Draft;
    onChange: (change: Partial<Draft>) => void;
    said: React.ComponentProps<typeof AskedGroups>["said"];
  }) {
  const targets = choices?.targets ?? null;

  return (
    <div className="flex flex-col gap-2.5">
      {from.people || from.group ? (
        <GiveTo from={from} targets={targets} />
      ) : (
        <GiveWho company={company} draft={draft} onChange={onChange} targets={targets} />
      )}
      <AskedGroups
        asked={law?.asked ?? []}
        company={company}
        onChange={(ticked) => onChange({ ticked })}
        people={from.people}
        said={said}
        ticked={draft.ticked}
      />
    </div>
  );
}

export function GiveToThem({
  choices,
  company,
  from,
  onBack,
  onDone,
  picked,
  today,
  what,
}: FormProps & { picked: PickedTo | null }) {
  const { law, minutes, thing } = what;
  const [draft, setDraft] = useDraft({ from, picked, what });
  const { isRead, preview, read } = usePreview({ company, draft, from, thing });
  const arriving = countArriving(preview, { from, whoeverJoins: draft.whoeverJoins });

  const { giveByLink, giveIt, isLinking, link, pending } = useGiveIt({
    arriving,
    company,
    onDone,
    preview,
    waiting: countWaiting(preview),
  });

  const isDayKnown = knowsDay({ choices, isRead });

  const { askFirst, giving, lawDueIn, left, question, toldOn, when } = useTerms({
    choices,
    company,
    draft,
    from,
    preview,
    today,
    what,
  });

  const lawGroup = law?.groups.find(({ id }) => id === draft.lawGroup);
  const targets = choices?.targets ?? null;
  const offer = choices?.offer ?? null;
  const { plan, planFirst } = usePlanFirst({ company, offer, thing });

  const update = (next: Partial<Draft>) => {
    const changed = { ...draft, ...next };

    setDraft(
      keepsDays(changed, from) ? changed : { ...changed, when: getFirstWhen({ minutes, thing }) },
    );

    if ("everyone" in next || "groupIds" in next || "people" in next) {
      void read(changed);
    }
  };

  if (link) {
    return <GiveLink offer={offer} path={link} what={what} />;
  }

  return (
    <>
      <DrawerContent className="flex flex-col gap-6 pt-2">
        <PickLawGroup
          groups={law?.groups}
          onPick={(group) => update(toGroup({ draft, from, group, minutes, thing }))}
          picked={draft.lawGroup ? [draft.lawGroup] : []}
        />
        <WhoGetsIt
          choices={choices}
          company={company}
          draft={draft}
          from={from}
          law={law}
          onChange={update}
          said={preview?.saidGroups ?? []}
        />
        {thing.kind !== "language" && (
          <GiveWhen
            isKnown={isDayKnown}
            lawDueIn={lawDueIn}
            onChange={(next) => update({ when: next })}
            there={preview?.people}
            today={today}
            toldOn={toldOn}
            when={when}
            withDaysIn={giving.whoeverJoins && lawDueIn !== null}
          />
        )}
        <JoinedSwitch draft={draft} from={from} onChange={update} targets={targets} />
        <GiveNotes
          arriving={arriving}
          company={company}
          cost={choices?.cost ?? null}
          onAsked={() => read(draft)}
          preview={preview}
          thing={thing}
        />
        <GiveMore
          draft={draft}
          isUndecided={lawGroup?.isUndecided === true}
          linkButton={
            canLink({ draft, from }) && (
              <LinkButton
                busy={isLinking}
                onClick={() => askFirst(() => planFirst(() => giveByLink(giving), giving.to))}
              />
            )
          }
          onChange={update}
          thing={thing}
          withPractice={Boolean(preview?.practice)}
        />
      </DrawerContent>
      <GiveFooter
        canGive={hasTargets(draft, from)}
        isDayKnown={isDayKnown}
        left={left}
        onBack={onBack}
        // What was just written may be in a language some of them don't read.
        onGive={() =>
          left > 0 ? askFirst(() => read(draft)) : planFirst(() => giveIt(giving), giving.to)
        }
        pending={pending}
        people={countPeople(preview) + arriving}
        preview={preview}
        whoeverJoins={giving.whoeverJoins}
      />
      {question}
      {plan}
    </>
  );
}
