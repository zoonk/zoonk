"use client";

import { planItemAction } from "@/lib/plan-actions";
import { getPlanPath } from "@/lib/school-paths";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useExtracted } from "next-intl";
import { usePlanChange } from "./use-plan-reasons";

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
  const { change, pending } = usePlanChange();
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
            description: "[button] Has a class's plan written, with its lessons.",
            message: "Make the plan",
          })}
    </EnterButton>
  );
}
