"use client";

import { type WrittenPractice } from "@zoonk/core/plans/written-practice-contract";
import { PenLineIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { SelectRow } from "../_components/select-row";
import { usePlanScreen } from "./plan-context";
import { usePlanChange } from "./use-plan-change";
import { useTappedChoice } from "./use-tapped-choice";

type WrittenCadence = WrittenPractice["cadence"];

const CADENCES = ["weekly", "biweekly", "finalWeeks"] as const satisfies WrittenCadence[];

export function useWrittenCadenceWords() {
  const t = useExtracted();

  const changes: Record<WrittenCadence, string> = {
    biweekly: t("Writing practice half as often as recommended from now on."),
    finalWeeks: t("Writing practice only in the final weeks from now on."),
    weekly: t("Writing practice as often as recommended from now on."),
  };

  return {
    changed: (cadence: WrittenCadence) => changes[cadence],
    label: (cadence: WrittenCadence, practice: WrittenPractice) =>
      cadence === "finalWeeks"
        ? t("Only the final weeks")
        : t("{count, plural, one {About every # lesson} other {About every # lessons}}", {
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

  const cadences = CADENCES.filter(
    (cadence) => cadence !== "finalWeeks" || practice.finalWeeksFrom !== null,
  );

  // The parts' names come from the notice, so none is set mid-sentence in a language's own casing.
  return (
    <SelectRow
      icon={<PenLineIcon />}
      label={t("When to practice writing")}
      onChange={(value) => {
        const cadence = cadences.find((option) => option === value);

        if (cadence) {
          onChange(cadence, choice.pick(cadence));
        }
      }}
      pending={pending}
      shown={words.label(choice.shown, practice)}
      value={choice.shown}
    >
      {cadences.map((cadence) => (
        <option key={cadence} value={cadence}>
          {cadence === "weekly"
            ? t(
                "{count, plural, one {About every # lesson (recommended)} other {About every # lessons (recommended)}}",
                { count: practice.lessonsBetween.weekly },
              )
            : words.label(cadence, practice)}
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
