"use client";

import { type previewGiving } from "@zoonk/core/teams/giving/preview-giving";
import { latest as latestDay } from "@zoonk/utils/calendar-day";
import { toUTCMidnight } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { useEffect, useRef, useState } from "react";
import { type z } from "zod";
import { type GiveChoices, previewGivingAction } from "./give-actions";
import { type Draft, type GiveFrom, type Thing, hasTargets, toTargets } from "./giving";

export type Preview = z.output<typeof previewGiving.output>;

/** Whoever starts on a day ahead and gets it then because of this. */
export function getStarting(preview: Preview | null): Preview["starting"] {
  return preview?.starting.filter(({ hasIt }) => !hasIt) ?? [];
}

/** Whoever isn't in yet and gets it as they come. Of a team or everybody, only when it's for whoever joins too. */
export function countArriving(
  preview: Preview | null,
  { from, whoeverJoins }: { from: GiveFrom; whoeverJoins: boolean },
): number {
  return from.people || whoeverJoins ? (preview?.arriving ?? 0) : 0;
}

/** Whoever gets it now, and whoever does on their first day. */
export function countPeople(preview: Preview | null): number {
  return (preview?.people ?? 0) + getStarting(preview).length;
}

/** Whoever gets it once it's written in the language they read. */
export function countWaiting(preview: Preview | null): number {
  return (preview?.languages ?? [])
    .filter(({ state }) => state === "onItsWay")
    .reduce((sum, { people }) => sum + people, 0);
}

/** The day turns on when the email leaves, so none is shown or given before that's known. */
export function knowsDay({
  choices,
  isRead,
}: {
  choices: GiveChoices | null;
  isRead: boolean;
}): boolean {
  return choices !== null && isRead;
}

/** The day the last of them hears of it: when the email leaves, or their first one. */
export function getToldOn({
  choices,
  preview,
  today,
}: {
  choices: GiveChoices | null;
  preview: Preview | null;
  today: Date;
}): Date {
  const leavesAt = preview?.hears.leavesAt;

  return latestDay(
    leavesAt ? toUTCMidnight(leavesAt) : (choices?.targets.toldOn ?? today),
    ...getStarting(preview).map(({ firstDay }) => firstDay),
  );
}

/** `isRead` once whoever the sheet opened with was looked up. */
export function usePreview({
  company,
  draft,
  from,
  thing,
}: {
  company: string;
  draft: Draft;
  from: GiveFrom;
  thing: Thing;
}) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [isRead, setIsRead] = useState(() => !hasTargets(draft, from));
  const latest = useRef(0);

  const read = async (asking: Draft) => {
    latest.current += 1;
    const asked = latest.current;

    if (!hasTargets(asking, from)) {
      setPreview(null);
      return;
    }

    const input = { to: toTargets(asking, from), what: thing };
    const { data: answer } = await safeAsync(() => previewGivingAction({ company, input }));

    if (asked === latest.current) {
      setPreview(answer?.status === "ready" ? answer.data : null);
      setIsRead(true);
    }
  };

  // Whoever the sheet was opened for is picked before anybody touches it.
  useEffect(() => {
    if (latest.current === 0) {
      void read(draft);
    }
  });

  return { isRead, preview, read };
}
