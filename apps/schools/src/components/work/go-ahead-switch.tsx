"use client";

import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { SwitchSettingRow } from "@zoonk/learn/_components/setting-rows";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useOptimistic, useTransition } from "react";
import { letGoAheadAction } from "./work-actions";

/** Whether students may open the lessons their class hasn't reached, under the ones it opens. */
export function GoAheadSwitch({
  classSubjectId,
  mayGoAhead,
}: {
  classSubjectId: string;
  mayGoAhead: boolean;
}) {
  const t = useExtracted();
  const failed = useChangeSaveFailed();
  const [isOn, setIsOn] = useOptimistic(mayGoAhead);
  const [, startSaving] = useTransition();

  const change = (next: boolean) =>
    startSaving(async () => {
      setIsOn(next);

      const { data: saved } = await safeAsync(() =>
        letGoAheadAction({ classSubjectId, mayGoAhead: next }),
      );

      if (!saved) {
        failed();
      }
    });

  return (
    <SwitchSettingRow
      checked={isOn}
      label={t({
        description:
          "A switch under a course's next lessons: students may open them before their class.",
        message: "Students can go ahead",
      })}
      onCheckedChange={change}
    />
  );
}
