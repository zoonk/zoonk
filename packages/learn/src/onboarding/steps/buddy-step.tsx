"use client";

import { DEFAULT_BUDDY } from "@zoonk/core/profile/default-buddy";
import { type BuddyKind } from "@zoonk/utils/buddy";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type BuddyChoice, BuddyPicker, useSavedBuddyName } from "../../buddies/buddy-picker";
import { useDefaultBuddyName } from "../../buddies/use-buddy-name";
import { StepForm } from "./step-form";

const NEW_BUDDY_LOOK = { beltColor: "white" as const, energy: 50 };

export type PickedBuddy = { kind: BuddyKind; name: string | null };

/** A first goal's buddy, Zu chosen: one Continue keeps it or saves the one tapped, named or not. */
export function BuddyStep({
  initialBuddy,
  onContinue,
  pending,
}: {
  initialBuddy: { kind: BuddyKind; name?: string | null } | null;
  onContinue: (buddy: PickedBuddy) => void;
  pending: boolean;
}) {
  const t = useExtracted();
  const ownName = useDefaultBuddyName();
  const savedName = useSavedBuddyName();
  const kind = initialBuddy?.kind ?? DEFAULT_BUDDY.kind;

  const [choice, setChoice] = useState<BuddyChoice>(() => ({
    ...DEFAULT_BUDDY,
    kind,
    name: initialBuddy?.name || ownName(kind),
  }));

  return (
    <StepForm
      description={t("Your AI study buddy will guide you through your first lesson and plan.")}
      onContinue={() => onContinue({ kind: choice.kind, name: savedName(choice) })}
      pending={pending}
      title={t("Choose your buddy")}
    >
      <BuddyPicker choice={choice} look={NEW_BUDDY_LOOK} onChange={setChoice} />
    </StepForm>
  );
}
