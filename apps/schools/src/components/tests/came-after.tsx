"use client";

import { countLateTestAction } from "@/lib/tests/test-actions";
import { useChange } from "@/lib/use-change";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useTestReasons } from "./use-test-reasons";

/** Their score came in after the term closed. Whoever may change a closed grade puts it in with one press. */
export function CameAfter({
  assignmentId,
  enrollmentId,
  mayCount,
  onCounted,
}: {
  assignmentId: string;
  enrollmentId: string;
  mayCount: boolean;
  onCounted: () => void;
}) {
  const t = useExtracted();
  const { change, pending } = useChange(useTestReasons());

  return (
    <div className="bg-muted/60 flex items-center justify-between gap-3 rounded-xl px-4 py-3">
      <p className="text-sm">{t("Came in after grades closed")}</p>
      {mayCount && (
        <Button
          busy={pending}
          onClick={() =>
            change((why) => countLateTestAction({ assignmentId, enrollmentId, why }), {
              onDone: onCounted,
            })
          }
          variant="outline"
        >
          {t({
            description: "[button] Puts a late test's score in a term that's closed.",
            message: "Count it",
          })}
        </Button>
      )}
    </div>
  );
}
