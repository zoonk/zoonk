"use client";

import { planItemAction } from "@/lib/plan-actions";
import { getPlanPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useExtracted } from "next-intl";
import { usePlanReasons } from "./use-plan-reasons";

/** Puts a topic on a class's calendar and opens its plan. */
export function PlanItButton({
  classSubjectId,
  gradeKey,
  isWritten,
  itemId,
  time,
}: {
  classSubjectId: string;
  /** Null for the whole class. */
  gradeKey: string | null;
  isWritten: boolean;
  itemId: string;
  /** Null for the class's next empty one. */
  time: { day: string; slot: number } | null;
}) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange(usePlanReasons());
  const at = time ? { day: time.day, slot: time.slot } : {};

  return (
    <EnterButton
      busy={pending}
      onClick={() =>
        change(() => planItemAction({ ...at, classSubjectId, gradeKey, itemId }), {
          onDone: ({ sessionId }) => router.push(getPlanPath(sessionId)),
        })
      }
      size="lg"
    >
      {isWritten
        ? t({ description: "[button] Plans a class.", message: "Plan it" })
        : t({
            description: "[button] Has a topic's plan and lessons written.",
            message: "Make it for me",
          })}
    </EnterButton>
  );
}
