"use client";

import { type LessonQuestionResource } from "@zoonk/core/lesson-questions/contract";
import { type TeachingChangeView } from "@zoonk/core/lesson-questions/teaching-change-contract";
import { ChangeSaveError } from "@zoonk/learn/_components/save-error";
import { useTutorActionVariant } from "@zoonk/learn/conversation/tutor-offer-card";
import { Button, ButtonSkeleton } from "@zoonk/ui/components/button";
import { safeAsync } from "@zoonk/utils/error";
import { Undo2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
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
  const [error, setError] = useState<"failed" | null>(null);

  const decide = (status: "applied" | "undone") => {
    setError(null);

    startTransition(async () => {
      const { data: result } = await safeAsync(() =>
        decideTeachingChange({
          change,
          questionId: question.id,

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
  cardRef,
  change,
  question,
}: {
  cardRef: React.RefObject<HTMLElement | null>;
  change: TeachingChangeView;
  question: LessonQuestionResource;
}) {
  const t = useExtracted();
  const variant = useTutorActionVariant("default");
  const { decide, error, isPending } = useDecision({ cardRef, change, question });

  return (
    <>
      {change.status !== "applied" && question.figure?.status === "drawing" && (
        <ButtonSkeleton className="w-full" />
      )}
      {change.status !== "applied" && change.canApply && (
        <Button
          className="w-full"
          busy={isPending}
          onClick={() => decide("applied")}
          variant={variant}
        >
          {t("Use in my lessons")}
        </Button>
      )}

      {change.status === "applied" && (
        <div className="self-start">
          <Button
            busy={isPending}
            icon={<Undo2Icon aria-hidden="true" />}
            onClick={() => decide("undone")}
            size="sm"
            variant="outline"
          >
            {t("Undo")}
          </Button>
        </div>
      )}

      {error === "failed" && <ChangeSaveError />}
    </>
  );
}
