"use client";

import { type previewGiving } from "@zoonk/core/teams/giving/preview-giving";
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
