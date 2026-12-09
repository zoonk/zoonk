"use client";

import { type PathLearnerOperation } from "@zoonk/core/plans/path-plan-contract";
import { FootprintsIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { SwitchSettingRow } from "../_components/setting-rows";
import { usePlanScreen } from "./plan-context";
import { usePlanChange } from "./use-plan-change";
import { useTappedChoice } from "./use-tapped-choice";

/** The one change that keeps an exam's plan going after the exam. */
export const STUDY_AFTER_EXAM: PathLearnerOperation[] = [
  { fullCourse: true, kind: "setFullCourse" },
];

export function KeepStudyingRow() {
  const t = useExtracted();
  const { plan } = usePlanScreen();
  const { change, isPending } = usePlanChange();
  const choice = useTappedChoice(plan.keepsStudying);

  return (
    <SwitchSettingRow
      checked={choice.shown}
      label={t("Keep studying after the exam")}
      leading={<FootprintsIcon />}
      onCheckedChange={(on) => {
        if (!isPending) {
          void change([{ fullCourse: on, kind: "setFullCourse" }], choice.pick(on));
        }
      }}
    />
  );
}
