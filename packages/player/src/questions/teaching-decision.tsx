"use client";

import { type LessonQuestionResource } from "@zoonk/core/lesson-questions/contract";
import { type TeachingChangeView } from "@zoonk/core/lesson-questions/teaching-change-contract";
import { ChangeSaveError } from "@zoonk/learn/_components/save-error";
import { useTutorActionVariant } from "@zoonk/learn/conversation/tutor-offer-card";
import { UndoRefusedNote } from "@zoonk/learn/plan/undo-refused-note";
import { Button } from "@zoonk/ui/components/button";
import { safeAsync } from "@zoonk/utils/error";
import { Undo2Icon } from "lucide-react";
import { useState, useTransition } from "react";
import { useLessonQuestionController } from "./lesson-question-provider";

function useDecision({
  cardRef,
  change,
  question,
}: {
  cardRef: React.RefObject<HTMLElement | null>;
  change: TeachingChangeView;
  question: LessonQuestionResource;
}) {
  const { decideTeachingChange } = useLessonQuestionController();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<"failed" | "refused" | null>(null);

  const decide = (status: "applied" | "undone") => {
    setError(null);

    startTransition(async () => {
      const { data: result } = await safeAsync(() =>
        decideTeachingChange({
          change,
          questionId: question.id,
          quote: question.planChange?.quote ?? null,
          status,
        }),
      );

      setError(result === "saved" ? null : (result ?? "failed"));
      cardRef.current?.focus();
    });
  };

  return { decide, error, isPending };
}

export function TeachingDecision({
  applyLabel,
  undoLabel,
  cardRef,
  change,
  question,
}: {
  applyLabel: string;
  undoLabel: string;
  cardRef: React.RefObject<HTMLElement | null>;
  change: TeachingChangeView;
  question: LessonQuestionResource;
}) {
  const variant = useTutorActionVariant("default");
  const { decide, error, isPending } = useDecision({ cardRef, change, question });

  return (
    <>
      {change.status !== "applied" && change.canApply && (
        <Button
          className="w-full"
          disabled={isPending}
          focusableWhenDisabled
          onClick={() => decide("applied")}
          variant={variant}
        >
          {applyLabel}
        </Button>
      )}

      {error === "refused" && <UndoRefusedNote />}

      {change.status === "applied" && error !== "refused" && (
        <div className="self-start">
          <Button
            busy={isPending}
            icon={<Undo2Icon aria-hidden="true" />}
            onClick={() => decide("undone")}
            size="sm"
            variant="outline"
          >
            {undoLabel}
          </Button>
        </div>
      )}

      {error === "failed" && <ChangeSaveError />}
    </>
  );
}
