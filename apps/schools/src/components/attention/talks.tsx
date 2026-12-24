"use client";

import { type TalkRow } from "@zoonk/core/schools/attention/see-to-talk";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { Button } from "@zoonk/ui/components/button";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useEffectEvent, useState } from "react";
import { ListSkeleton } from "../student-app/list-skeleton";
import { AddSheet } from "./add-sheet";
import { NoticeSheet } from "./notice-sheet";
import { PlanSheet } from "./plan-sheet";
import { PrintNotice } from "./print-notice";
import {
  type AbsenceNotice,
  type Talks,
  bringTalkBackAction,
  endTalkAction,
  openNoticeAction,
  openTalksAction,
} from "./talk-actions";
import { TalkItem } from "./talk-row";
import { useTalkChange } from "./use-talk-change";

/** A student has a row for each step, and one for what nobody decided about yet. */
const toKey = ({ lookAgainOn, nextStep, personId }: TalkRow) =>
  [personId, nextStep ?? "", lookAgainOn ?? ""].join(":");

/** Null while it opens. */
function useTalks(schoolId: string) {
  const [seen, setSeen] = useState<Talks | "failed" | null>(null);

  const open = () =>
    void safeAsync(() => openTalksAction(schoolId)).then(({ data }) => setSeen(data ?? "failed"));

  const openFirst = useEffectEvent(open);

  useEffect(() => {
    openFirst();
  }, []);

  return { open, seen, setSeen };
}

/**
 * The week's list. It's opened here and not with the page, since each opening is written down, and what
 * somebody presses changes its own row instead of opening everything again.
 */
export function TalkList({ schoolId }: { schoolId: string }) {
  const t = useExtracted();
  const { open, seen, setSeen } = useTalks(schoolId);
  const [plannedKey, setPlannedKey] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [notice, setNotice] = useState<AbsenceNotice | null>(null);
  const [toPick, setToPick] = useState<AbsenceNotice | null>(null);

  const readAgain = () => {
    setPlannedKey(null);
    open();
  };

  const { change } = useTalkChange(readAgain);

  const page = {
    back: { href: "/today", label: t("Today") },
    title: t({
      description: "Students the school's team talks about in its weekly meeting.",
      message: "To talk about this week",
    }),
  };

  if (seen === null) {
    return (
      <PlaceChildPage {...page}>
        <ListSkeleton />
      </PlaceChildPage>
    );
  }

  if (seen === "failed") {
    return (
      <PlaceChildPage {...page}>
        <Button className="self-start" onClick={open} variant="outline">
          {t("Try again")}
        </Button>
      </PlaceChildPage>
    );
  }

  const { canChange, languages, people, talks } = seen;
  const planned = talks.find((talk) => toKey(talk) === plannedKey);

  /** Null takes the row off the list. */
  const update = (changedTalk: TalkRow, changed: Partial<TalkRow> | null) => {
    const next = changed && { ...changedTalk, ...changed };

    // Two rows of one student became one thing to talk about, which the list knows how to put together.
    if (next && talks.some((talk) => talk !== changedTalk && toKey(talk) === toKey(next))) {
      open();
      return;
    }

    setSeen({
      ...seen,
      talks: talks.flatMap((talk) => (talk === changedTalk ? (next ?? []) : talk)),
    });
  };

  const end = (talk: TalkRow) => {
    const { nextStep, personId } = talk;

    change(() => endTalkAction({ nextStep, personId }), {
      onDone: ({ endedIds }) => {
        setPlannedKey(null);
        update(talk, null);

        showSuccessToast(t("Taken off the list"), {
          label: t("Undo"),
          onClick: () =>
            change(() => bringTalkBackAction({ endedIds, personId }), { onDone: open }),
        });
      },
    });
  };

  const print = async (personId: string) => {
    const { data } = await safeAsync(() => openNoticeAction(personId));

    if (data) {
      setPlannedKey(null);

      if (data.done.steps.length > 0) {
        setToPick(data);
      } else {
        setNotice(data);
      }
    } else {
      showErrorToast(t("The notice didn’t open. Try again."));
    }
  };

  return (
    <PlaceChildPage
      {...page}
      readout={
        canChange && (
          <Button
            aria-haspopup="dialog"
            onClick={() => setIsAdding(true)}
            size="lg"
            variant="outline"
          >
            <PlusIcon aria-hidden="true" data-icon="inline-start" />
            {t({ description: "Puts a student on the week's list.", message: "Student" })}
          </Button>
        )
      }
    >
      {talks.length > 0 ? (
        <ul>
          {talks.map((talk) => (
            <TalkItem
              canChange={canChange}
              key={toKey(talk)}
              languages={languages}
              onChange={(changed) => update(talk, changed)}
              onPlan={() => setPlannedKey(toKey(talk))}
              onStale={readAgain}
              talk={talk}
            />
          ))}
        </ul>
      ) : (
        <p className="flex items-center gap-2.5 text-base">
          <DoneMark className="size-5" />
          {t("Nobody to talk about this week")}
        </p>
      )}
      {planned && (
        <PlanSheet
          onClose={() => setPlannedKey(null)}
          onEnd={() => end(planned)}
          onNotice={planned.canRefer ? () => void print(planned.personId) : null}
          onPlanned={(plan) => {
            update(planned, { ...plan, lookAgainOn: null, state: "planned" });
            setPlannedKey(null);
          }}
          onStale={readAgain}
          people={people}
          talk={planned}
        />
      )}
      {isAdding && (
        <AddSheet
          onAdded={() => {
            setIsAdding(false);
            open();
          }}
          onClose={() => setIsAdding(false)}
          schoolId={schoolId}
        />
      )}
      {toPick && (
        <NoticeSheet
          notice={toPick}
          onClose={() => setToPick(null)}
          onPrint={(steps) => {
            setToPick(null);
            setNotice({ ...toPick, done: { ...toPick.done, steps } });
          }}
        />
      )}
      {notice && <PrintNotice notice={notice} onDone={() => setNotice(null)} />}
    </PlaceChildPage>
  );
}
