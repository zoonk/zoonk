"use client";

import { sayWhatTheySaidAction, sayWhereTheyAreAction } from "@/lib/message-actions";
import { useChange } from "@/lib/use-change";
import { type WaitingAbsence, type seeAbsences } from "@zoonk/core/schools/absences/list-absences";
import { useState } from "react";
import { type z } from "zod";
import { FamilySaid } from "./family-said";
import { OwnWords, useFoundWords } from "./say-where";
import { useCaseReasons } from "./use-case-reasons";

/**
 * Why a child is away, in somebody's own words. What the family says while they type shows over the field, and what they
 * typed stays. An explanation never ends an alarm that began meanwhile: then it asks where the child is, and the same
 * words answer that only with a second press.
 */
export function SomethingElse({
  absence: { absenceId, firstName, heard, personId, state, steps },
  adultId,
  from,
  onClose,
  onClosed,
  seen: { mayOpenFiles, timeZone, today },
  title,
}: {
  absence: WaitingAbsence;
  /** Who said it on the phone. */
  adultId: string | null;
  /** How many steps the story had when they began to type. */
  from: number;
  onClose: () => void;
  onClosed: () => void;
  seen: Pick<z.output<typeof seeAbsences.output>, "mayOpenFiles" | "timeZone" | "today">;
  title: string;
}) {
  const found = useFoundWords(firstName);
  const [asksWhere, setAsksWhere] = useState(false);

  const { change, pending } = useChange(
    { ...useCaseReasons(), isAlarm: null },
    { onRefused: { isAlarm: () => setAsksWhere(true) } },
  );

  const about = { absenceId, personId, seen: steps };
  const isAlarm = state === "alarm";
  const hasNews = heard.some(({ step }) => step >= from);

  return (
    <OwnWords
      action={asksWhere ? found.action : undefined}
      busy={pending}
      onClose={onClose}
      onSay={(words) =>
        change<unknown>(
          () =>
            asksWhere
              ? sayWhereTheyAreAction({ ...about, adultId: adultId ?? undefined, words })
              : sayWhatTheySaidAction({ ...about, adultId, said: "other", words }),
          { onDone: onClosed },
        )
      }
      title={asksWhere ? found.title : title}
    >
      {(isAlarm || hasNews) && (
        <div className="flex flex-col gap-3" role="status">
          {isAlarm && (
            <p className="bg-warning text-foreground rounded-xl px-5 py-4 font-semibold dark:text-black">
              {found.alarm}
            </p>
          )}
          {hasNews && (
            <FamilySaid
              from={from}
              heard={heard}
              mayOpenFiles={mayOpenFiles}
              timeZone={timeZone}
              today={today}
            />
          )}
        </div>
      )}
    </OwnWords>
  );
}
