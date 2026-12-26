"use client";

import { useCompany } from "@/components/app/company-context";
import { useQuestionsFirst } from "@/components/required/use-questions-first";
import { runsCompany } from "@/lib/places";
import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { Button } from "@zoonk/ui/components/button";
import { DrawerContent } from "@zoonk/ui/components/drawer";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { latest } from "@zoonk/utils/calendar-day";
import { toUTCMidnight } from "@zoonk/utils/date";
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
  type When,
  getProposedDay,
  hasTargets,
  toGiving,
} from "./giving";
import { useGiveIt } from "./use-give-it";
import { type Preview, countPeople, countWaiting, getStarting, usePreview } from "./use-preview";

type What = Pick<NamedThing, "law" | "minutes" | "thing">;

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

function canLink({ draft, from }: { draft: Draft; from: GiveFrom }): boolean {
  return Boolean(from.group) || draft.everyone || draft.groupIds.length === 1;
}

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

/** Nobody finishes more than this in a week beside their work. */
const LONG_MINUTES = 120;

/** Null for the day we propose, which follows when they hear of it. */
function getFirstWhen({ law, minutes = 0, thing }: What): When | null {
  if (typeof law?.days === "number") {
    return { days: law.days, kind: "daysIn" };
  }

  return thing.kind === "language" || minutes > LONG_MINUTES ? { kind: "none" } : null;
}

/** Only whoever runs training gives to everybody. Somebody picked by name has no days counted from their first one. */
function useDraft({
  from: { group, people },
  what: { law, minutes, thing },
}: {
  from: GiveFrom;
  what: What;
}) {
  const mine = useCompany()?.current;

  return useState<Draft>(() => ({
    everyMonths: law?.everyMonths ?? null,
    everyone:
      !group && !people && law?.everyone === true && mine !== undefined && runsCompany(mine),
    groupIds: [],
    showOne: false,
    when: getFirstWhen({ law: people ? null : law, minutes, thing }),
    whoeverJoins: true,
  }));
}

/** The day the last of them hears of it: when the email leaves, or their first one. */
function getToldOn({
  choices,
  preview,
  today,
}: {
  choices: GiveChoices | null;
  preview: Preview | null;
  today: Date;
}): Date {
  const leavesAt = preview?.hears.leavesAt;

  return latest(
    leavesAt ? toUTCMidnight(leavesAt) : (choices?.targets.toldOn ?? today),
    ...getStarting(preview).map(({ firstDay }) => firstDay),
  );
}

export function GiveForm({
  choices,
  company,
  from,
  onBack,
  onDone,
  today,
  what,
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
  const { law, minutes, thing } = what;
  const [draft, setDraft] = useDraft({ from, what });
  const { preview, read } = usePreview({ company, draft, from, thing });

  const { giveByLink, giveIt, link, pending } = useGiveIt({
    company,
    onDone,
    preview,
    waiting: countWaiting(preview),
  });

  const toldOn = getToldOn({ choices, preview, today });
  const when = draft.when ?? { day: getProposedDay(toldOn), kind: "day" };
  const giving = toGiving(draft, { from, thing, when });
  const { askFirst, left, question } = useQuestionsFirst(company, from.first);
  const isCourse = thing.kind === "training" || thing.kind === "situation";

  const update = (next: Partial<Draft>) => {
    const changed = { ...draft, ...next };

    // Days after somebody starts are only for whoever joins.
    const isLost = !changed.whoeverJoins && changed.when?.kind === "daysIn";
    setDraft(isLost ? { ...changed, when: getFirstWhen({ minutes, thing }) } : changed);

    if ("everyone" in next || "groupIds" in next) {
      void read(changed);
    }
  };

  if (link) {
    return <GiveLink offer={choices?.offer ?? null} path={link} />;
  }

  return (
    <>
      <DrawerContent className="flex flex-col gap-7 pt-2">
        <GiveTo
          draft={draft}
          from={from}
          linkButton={
            <Button
              busy={pending}
              className="w-fit"
              edge="start"
              onClick={() => askFirst(() => giveByLink(giving))}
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
            onChange={(picked) => update({ when: picked })}
            there={preview?.people}
            today={today}
            toldOn={toldOn}
            when={when}
            lawDays={law?.days ?? null}
            withDaysIn={giving.whoeverJoins}
          />
        )}
        {isCourse && (
          <GiveMore draft={draft} onChange={update} withPractice={Boolean(preview?.practice)} />
        )}
        <GiveNotes
          company={company}
          cost={choices?.cost ?? null}
          hasDate={isCourse && when.kind !== "none"}
          onAsked={() => read(draft)}
          preview={preview}
          thing={thing}
        />
      </DrawerContent>
      <GiveFooter
        canGive={hasTargets(draft, from)}
        onBack={onBack}
        left={left}
        onGive={() => (left > 0 ? askFirst() : giveIt(giving))}
        pending={pending}
        people={countPeople(preview)}
        preview={preview}
        whoeverJoins={giving.whoeverJoins}
      />
      {question}
    </>
  );
}
