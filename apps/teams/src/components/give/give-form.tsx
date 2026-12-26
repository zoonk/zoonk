"use client";

import { useQuestionsFirst } from "@/components/required/use-questions-first";
import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { Button } from "@zoonk/ui/components/button";
import { DrawerContent } from "@zoonk/ui/components/drawer";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { latest } from "@zoonk/utils/calendar-day";
import { toUTCMidnight } from "@zoonk/utils/date";
import { LinkIcon } from "lucide-react";
import { useExtracted } from "next-intl";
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
  getDueIn,
  getProposedDay,
  hasTargets,
  toGiving,
} from "./giving";
import { PickLawGroup } from "./pick-law-group";
import { getFirstWhen, getLawDueIn, toGroup, useDraft } from "./use-draft";
import { useGiveIt } from "./use-give-it";
import { type Preview, countPeople, countWaiting, getStarting, usePreview } from "./use-preview";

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
  isUndecided,
  onChange,
  withPractice,
}: {
  draft: Draft;
  /** Its law has more than one schedule, and nobody said which is the company's. */
  isUndecided: boolean;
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
      {isUndecided && (
        <p className="text-muted-foreground text-sm">
          {t({
            description:
              "Under a switch that repeats a course, for a law with different dates by a company's size. The question “Which is yours?” is on the course's page.",
            message: "The law’s own dates come once you say which is yours, on its page.",
          })}
        </p>
      )}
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

/** The day turns on when the email leaves, so none is shown or given before that's known. */
function knowsDay({ choices, isRead }: { choices: GiveChoices | null; isRead: boolean }): boolean {
  return choices !== null && isRead;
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
  const { isRead, preview, read } = usePreview({ company, draft, from, thing });

  const { giveByLink, giveIt, link, pending } = useGiveIt({
    company,
    onDone,
    preview,
    waiting: countWaiting(preview),
  });

  const isDayKnown = knowsDay({ choices, isRead });
  const toldOn = getToldOn({ choices, preview, today });
  const when = draft.when ?? { day: getProposedDay(toldOn), kind: "day" };
  const giving = toGiving(draft, { from, thing, when });
  const { askFirst, left, question } = useQuestionsFirst(company, from.first);
  const isCourse = thing.kind === "training" || thing.kind === "situation";

  const update = (next: Partial<Draft>) => {
    const changed = { ...draft, ...next };

    // Days after somebody starts are only for whoever joins.
    const isLost = !changed.whoeverJoins && getDueIn(changed.when) !== null;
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
        <PickLawGroup
          groups={law?.groups}
          onPick={(group) => update(toGroup({ draft, from, group, minutes, thing }))}
          picked={draft.lawGroup ? [draft.lawGroup] : []}
        />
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
            isKnown={isDayKnown}
            onChange={(picked) => update({ when: picked })}
            there={preview?.people}
            today={today}
            toldOn={toldOn}
            when={when}
            lawDueIn={getLawDueIn({ draft, law })}
            withDaysIn={giving.whoeverJoins}
          />
        )}
        {isCourse && (
          <GiveMore
            draft={draft}
            isUndecided={law?.groups.find(({ id }) => id === draft.lawGroup)?.isUndecided ?? false}
            onChange={update}
            withPractice={Boolean(preview?.practice)}
          />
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
        isDayKnown={isDayKnown}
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
