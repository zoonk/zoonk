"use client";

import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { Button } from "@zoonk/ui/components/button";
import { DrawerContent } from "@zoonk/ui/components/drawer";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { LinkIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type GiveChoices } from "./give-actions";
import { GiveFooter } from "./give-footer";
import { GiveLink } from "./give-link";
import { GiveNotes } from "./give-notes";
import { GiveWhen } from "./give-when";
import { GiveWho } from "./give-who";
import {
  type Draft,
  type GiveFrom,
  type NamedThing,
  type Thing,
  type When,
  getFridays,
  hasTargets,
  toGiving,
} from "./giving";
import { useGiveIt } from "./use-give-it";
import { usePreview } from "./use-preview";

const YEAR = 12;
const EVERY_MONTHS: readonly number[] = [3, 6, YEAR, 24, 36];

function GiveAgain({
  everyMonths,
  onChange,
}: {
  everyMonths: number | null;
  onChange: (everyMonths: number | null) => void;
}) {
  const t = useExtracted();

  return (
    <div className="flex flex-col">
      <SwitchSettingRow
        checked={everyMonths !== null}
        label={t({
          description: "A switch: people take a course again every so many months.",
          message: "Do it again",
        })}
        onCheckedChange={(checked) => onChange(checked ? YEAR : null)}
      />
      {everyMonths !== null && (
        <NativeSelect
          aria-label={t({
            description: "How often people take a course again.",
            message: "How often",
          })}
          onChange={(event) => onChange(Number(event.target.value))}
          value={String(everyMonths)}
        >
          {[...new Set([...EVERY_MONTHS, everyMonths])]
            .toSorted((a, b) => a - b)
            .map((months) => (
              <NativeSelectOption key={months} value={String(months)}>
                {months % YEAR === 0
                  ? t("{count, plural, one {Every year} other {Every # years}}", {
                      count: months / YEAR,
                    })
                  : t("{count, plural, one {Every month} other {Every # months}}", {
                      count: months,
                    })}
              </NativeSelectOption>
            ))}
        </NativeSelect>
      )}
    </div>
  );
}

/** Whom the link brings people to: one team, or everybody. */
function canLink({ draft, from }: { draft: Draft; from: GiveFrom }): boolean {
  return Boolean(from.group) || draft.everyone || draft.groupIds.length === 1;
}

/** Who gets it, whoever joins them later, and a link for whoever isn't there yet. */
function GiveTo({
  draft,
  from,
  linkButton,
  onChange,
  targets,
}: {
  draft: Draft;
  from: GiveFrom;
  linkButton: React.ReactNode;
  onChange: (change: Partial<Draft>) => void;
  targets: GiveChoices["targets"] | null;
}) {
  const t = useExtracted();

  const [onlyGroup] = from.group
    ? [from.group]
    : (targets?.groups.filter(
        ({ id }) => draft.groupIds.length === 1 && draft.groupIds[0] === id,
      ) ?? []);

  return (
    <div className="flex flex-col gap-2">
      <GiveWho draft={draft} from={from} onChange={onChange} targets={targets} />
      {!from.people && (
        <SwitchSettingRow
          checked={draft.whoeverJoins}
          label={
            onlyGroup && !draft.everyone
              ? t({
                  description:
                    "A switch: people who join a team later get it too. {name} is the team.",
                  message: "And whoever joins {name}",
                  values: { name: onlyGroup.name },
                })
              : t({
                  description: "A switch: people who join later get it too.",
                  message: "And whoever joins later",
                })
          }
          onCheckedChange={(whoeverJoins) => onChange({ whoeverJoins })}
        />
      )}
      {!from.people && canLink({ draft, from }) && linkButton}
    </div>
  );
}

/** Taking it again, and asking to be shown one practice. */
function GiveMore({
  draft,
  onChange,
  withPractice,
}: {
  draft: Draft;
  onChange: (change: Partial<Draft>) => void;
  withPractice: boolean;
}) {
  const t = useExtracted();

  return (
    <div className="flex flex-col">
      <GiveAgain
        everyMonths={draft.everyMonths}
        onChange={(everyMonths) => onChange({ everyMonths })}
      />
      {withPractice && (
        <SwitchSettingRow
          checked={draft.showOne}
          label={t({
            description:
              "A switch: each person is asked to show whoever leads them one practice, which they pick.",
            message: "Ask each one to show me a practice they pick",
          })}
          onCheckedChange={(showOne) => onChange({ showOne })}
        />
      )}
    </div>
  );
}

function getFirstWhen({
  law,
  thing,
  today,
}: Pick<GiveFrom, "law"> & { thing: Thing; today: Date }): When {
  if (typeof law?.days === "number") {
    return { days: law.days, kind: "daysIn" };
  }

  return thing.kind === "language"
    ? { kind: "none" }
    : { day: getFridays(today).next, kind: "day" };
}

function getFirstDraft(first: Pick<GiveFrom, "law"> & { thing: Thing; today: Date }): Draft {
  return {
    everyMonths: first.law?.everyMonths ?? null,
    everyone: first.law?.everyone ?? false,
    groupIds: [],
    showOne: false,
    when: getFirstWhen(first),
    whoeverJoins: true,
  };
}

/** Who, by when and every how long. */
export function GiveForm({
  choices,
  company,
  from,
  onBack,
  onDone,
  today,
  what: { thing },
}: {
  choices: GiveChoices | null;
  company: string;
  from: GiveFrom;
  onBack?: () => void;
  onDone: () => void;
  today: Date;
  what: NamedThing;
}) {
  const t = useExtracted();
  const [draft, setDraft] = useState<Draft>(() => getFirstDraft({ law: from.law, thing, today }));
  const { preview, read } = usePreview({ company, draft, from, thing });

  const waiting = (preview?.languages ?? [])
    .filter(({ state }) => state === "onItsWay")
    .reduce((sum, { people }) => sum + people, 0);

  const { giveByLink, giveIt, link, pending } = useGiveIt({
    company,
    getting: preview?.people ?? null,
    onDone,
    waiting,
  });

  const giving = toGiving(draft, { from, thing });
  const isCourse = thing.kind === "training" || thing.kind === "situation";

  const update = (next: Partial<Draft>) => {
    const changed = { ...draft, ...next };

    // Days after somebody starts are only for whoever joins.
    const isLost = !changed.whoeverJoins && changed.when.kind === "daysIn";
    setDraft(isLost ? { ...changed, when: getFirstWhen({ thing, today }) } : changed);

    if ("everyone" in next || "groupIds" in next) {
      void read(changed);
    }
  };

  if (link) {
    return <GiveLink path={link} />;
  }

  return (
    <>
      <DrawerContent className="flex flex-col gap-7">
        <GiveTo
          draft={draft}
          from={from}
          linkButton={
            <Button
              busy={pending}
              className="w-fit"
              edge="start"
              onClick={() => giveByLink(giving)}
              variant="ghost"
            >
              <LinkIcon aria-hidden="true" data-icon="inline-start" />
              {t({
                description:
                  "A button. Gives a course and makes a link that brings people to it, for a group chat.",
                message: "Give it with a link for a group chat",
              })}
            </Button>
          }
          onChange={update}
          targets={choices?.targets ?? null}
        />
        {thing.kind !== "language" && (
          <GiveWhen
            onChange={(when) => update({ when })}
            today={today}
            when={draft.when}
            lawDays={from.law?.days ?? null}
            withDaysIn={giving.whoeverJoins}
          />
        )}
        {isCourse && (
          <GiveMore draft={draft} onChange={update} withPractice={Boolean(preview?.practice)} />
        )}
        <GiveNotes
          company={company}
          cost={choices?.cost ?? null}
          hasDate={isCourse && draft.when.kind !== "none"}
          onAsked={() => read(draft)}
          preview={preview}
          thing={thing}
        />
      </DrawerContent>
      <GiveFooter
        canGive={hasTargets(draft, from)}
        onBack={onBack}
        onGive={() => giveIt(giving)}
        pending={pending}
        people={preview?.people ?? 0}
        whoeverJoins={giving.whoeverJoins}
      />
    </>
  );
}
