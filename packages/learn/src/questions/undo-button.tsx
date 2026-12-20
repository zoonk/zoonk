"use client";

import { Button } from "@zoonk/ui/components/button";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { Undo2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { ChangeSaveError } from "../_components/save-error";
import { OnboardingSecondaryButton } from "../onboarding/onboarding-frame";

/**
 * A bar's second action. A failure takes the line above the row, so the buttons stay put. `quiet`
 * is a bar's other action on the way into a goal, as a test's result there offers it.
 */
export function UndoButton({
  disabled,
  failed,
  label,
  onUndo,
  pending,
  quiet = false,
}: {
  disabled?: boolean;
  failed: boolean;
  label?: string;
  onUndo: () => void;
  pending: boolean;
  quiet?: boolean;
}) {
  const t = useExtracted();

  return (
    <>
      {failed && <ChangeSaveError className="order-first basis-full lg:text-right" />}
      <form action={onUndo} className="contents">
        {quiet ? (
          <OnboardingSecondaryButton
            busy={pending}
            disabled={disabled}
            icon={<Undo2Icon aria-hidden="true" />}
            type="submit"
          >
            {label ?? t("Undo")}
          </OnboardingSecondaryButton>
        ) : (
          <Button
            busy={pending}
            className="shrink-0"
            icon={<Undo2Icon aria-hidden="true" />}
            disabled={disabled}
            type="submit"
            size="xl"
            variant="outline"
          >
            {label ?? t("Undo")}
          </Button>
        )}
      </form>
    </>
  );
}

export type ResultUndo = {
  changeId: string | null | undefined;
  onUndo: (changeId: string) => Promise<boolean>;
};

export function useResultUndo({ changeId, onUndo }: ResultUndo) {
  const t = useExtracted();
  const [undoneId, setUndoneId] = useState<string | null>(null);
  const [failedId, setFailedId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const undone = Boolean(changeId && undoneId === changeId);

  const undo = () => {
    if (!changeId) {
      return;
    }

    startTransition(async () => {
      const saved = await untilNavigation(onUndo(changeId)).catch(() => false);

      if (saved === LEFT) {
        return;
      }

      setFailedId(saved ? null : changeId);

      if (saved) {
        setUndoneId(changeId);
      }
    });
  };

  return {
    button: (disabled: boolean) =>
      changeId &&
      !undone && (
        <UndoButton
          disabled={disabled}
          failed={failedId === changeId}
          label={t("Undo")}
          onUndo={undo}
          pending={pending}
          quiet
        />
      ),
    pending,
    undone,
  };
}
