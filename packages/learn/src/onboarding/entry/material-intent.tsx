"use client";

import { useExtracted } from "next-intl";
import { type Choice, ChoiceList } from "../choice-list";
import { OnboardingColumn, OnboardingHeading, OnboardingTitle } from "../onboarding-frame";
import { AttachedChips } from "./attached-chips";
import { type StartAttachment } from "./material-goal";

export type MaterialIntent = "exam" | "questions" | "understand";

/**
 * Material sent with no words doesn't say what it's for, so this asks once, under the material it's
 * about; words sent with it say it themselves. Picking sends.
 */
export function MaterialIntentScreen({
  items,
  onChoose,
}: {
  items: readonly StartAttachment[];
  onChoose: (intent: MaterialIntent) => void;
}) {
  const t = useExtracted();

  const choices: Choice<MaterialIntent>[] = [
    {
      description: t("Lessons and practice until exam day"),
      label: t({
        description: "The learner preparing themselves for an exam.",
        message: "Prepare for an exam",
      }),
      value: "exam",
    },
    {
      description: t("Short lessons, in the right order"),
      label: t("Understand this material"),
      value: "understand",
    },
    {
      description: t("Answers show the page they came from"),
      label: t("Ask questions"),
      value: "questions",
    },
  ];

  return (
    <OnboardingColumn>
      <OnboardingHeading>
        <OnboardingTitle>{t("What do you want to do?")}</OnboardingTitle>
      </OnboardingHeading>

      <AttachedChips items={items} />

      <ChoiceList
        choices={choices}
        label={t("What you want to do with your material")}
        onChange={onChoose}
        value={null}
      />
    </OnboardingColumn>
  );
}
