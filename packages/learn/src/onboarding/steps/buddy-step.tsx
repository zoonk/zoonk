"use client";

import { DEFAULT_BUDDY } from "@zoonk/core/profile/default-buddy";
import { type BuddyKind } from "@zoonk/utils/buddy";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { AnswersSaveError } from "../../_components/save-error";
import { type BuddyChoice, BuddyPicker, useSavedBuddyName } from "../../buddies/buddy-picker";
import { StepForm } from "./step-form";

const NEW_BUDDY_LOOK = { beltColor: "white" as const, energy: 50 };

export type PickedBuddy = { kind: BuddyKind; name: string | null };

/** A first goal's buddy, Zu chosen: one Continue keeps it or saves the one tapped, named or not. */
export function BuddyStep({
  failures = 0,
  initialBuddy,
  onContinue,
  pending,
}: {
  failures?: number;
  initialBuddy: { kind: BuddyKind; name?: string | null } | null;
  onContinue: (buddy: PickedBuddy) => void;
  pending: boolean;
}) {
  const t = useExtracted();
  const savedName = useSavedBuddyName();

  // Empty until typed: the field shows the buddy's own name, and a name typed before the page
  // hydrates is kept.
  const [choice, setChoice] = useState<BuddyChoice>(() => ({
    ...DEFAULT_BUDDY,
    kind: initialBuddy?.kind ?? DEFAULT_BUDDY.kind,
    name: initialBuddy?.name ?? "",
  }));

  const submit = () => onContinue({ kind: choice.kind, name: savedName(choice) });

  return (
    <StepForm
      description={t("Your AI study buddy will guide you through your first lesson and plan.")}
      notice={failures > 0 && !pending && <AnswersSaveError failures={failures} onRetry={submit} />}
      onContinue={submit}
      pending={pending}
      title={t("Choose your buddy")}
    >
      <BuddyPicker choice={choice} look={NEW_BUDDY_LOOK} onChange={setChoice} />
    </StepForm>
  );
}
