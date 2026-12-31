"use client";

import { type WrittenPractice } from "@zoonk/core/plans/written-practice-contract";
import { PenLineIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { SelectRow } from "../_components/select-row";
import { usePlanScreen } from "./plan-context";
import { usePlanChange } from "./use-plan-change";
import { useTappedChoice } from "./use-tapped-choice";

type WrittenCadence = WrittenPractice["cadence"];

/** From the least writing to the most. */
const CADENCES = ["finalWeeks", "biweekly", "weekly"] as const satisfies WrittenCadence[];

export function useWrittenCadenceWords() {
  const t = useExtracted();

  const changes: Record<WrittenCadence, string> = {
    biweekly: t("Writing practice now and then from now on."),
    finalWeeks: t("Writing practice only close to the exam from now on."),
    weekly: t("Writing practice more often from now on."),
  };

  return {
    changed: (cadence: WrittenCadence) => changes[cadence],
    label: (cadence: WrittenCadence, practice: WrittenPractice) =>
      cadence === "finalWeeks"
        ? t("Close to the exam")
        : t("{count, plural, one {Every # lesson} other {Every # lessons}}", {
            count: practice.lessonsBetween[cadence],
          }),
  };
}

export function WrittenCadenceChoice({
  onChange,
  pending,
  practice,
}: {
  onChange: (cadence: WrittenCadence, answered: () => void) => void;
  pending: boolean;
  practice: WrittenPractice;
}) {
  const t = useExtracted();
  const words = useWrittenCadenceWords();
  const choice = useTappedChoice(practice.cadence);

  // The parts' names come from the notice, so none is set mid-sentence in a language's own casing.
  return (
    <SelectRow
      icon={<PenLineIcon />}
      label={t("When to practice writing")}
      onChange={(value) => {
        const cadence = CADENCES.find((option) => option === value);

        if (cadence) {
          onChange(cadence, choice.pick(cadence));
        }
      }}
      pending={pending}
      shown={words.label(choice.shown, practice)}
      value={choice.shown}
    >
      {CADENCES.map((cadence) => (
        <option key={cadence} value={cadence}>
          {words.label(cadence, practice)}
        </option>
      ))}
    </SelectRow>
  );
}

export function PlanWrittenPractice() {
  const { plan } = usePlanScreen();
  const { change, isPending } = usePlanChange();
  const practice = plan.writtenPractice;

  if (!practice) {
    return null;
  }

  return (
    <WrittenCadenceChoice
      onChange={(cadence, answered) => change([{ cadence, kind: "setWrittenCadence" }], answered)}
      pending={isPending}
      practice={practice}
    />
  );
}
