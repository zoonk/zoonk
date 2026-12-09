"use client";

import { DEFAULT_BUDDY } from "@zoonk/core/profile/default-buddy";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type BuddyChoice, BuddyPicker } from "../../buddies/buddy-picker";
import { type OnboardingAnswer } from "../onboarding-actions";
import { StepForm } from "./step-form";

const NEW_BUDDY_LOOK = { beltColor: "white" as const, energy: 50 };

export function BuddyStep({
  onAnswer,
  pending,
}: {
  onAnswer: (input: OnboardingAnswer) => void;
  pending: boolean;
}) {
  const t = useExtracted();
  const [choice, setChoice] = useState<BuddyChoice>({ ...DEFAULT_BUDDY, name: "" });
  const name = choice.name.trim();

  return (
    <StepForm
      description={t("Your buddy grows as you learn.")}
      onContinue={() => {
        onAnswer({ buddy: { kind: choice.kind, name: name || null }, question: "buddy" });
      }}
      pending={pending}
      title={t("Choose your buddy")}
    >
      <BuddyPicker choice={choice} look={NEW_BUDDY_LOOK} onChange={setChoice} />
    </StepForm>
  );
}
