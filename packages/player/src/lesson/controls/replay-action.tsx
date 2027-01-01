"use client";

import { TASK_BACK_ACTION_CLASS } from "@zoonk/learn/_components/task-layout";
import { Button } from "@zoonk/ui/components/button";
import { RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { pressKeepingFocus } from "../_utils/lesson-focus";

export function ReplayAction({ onReplay }: { onReplay: () => void }) {
  const t = useExtracted();

  return (
    <Button
      aria-label={t({
        description: "A round arrow on a lesson's last screen, which starts the lesson again.",
        message: "Start again",
      })}
      className={TASK_BACK_ACTION_CLASS}
      onClick={(event) => pressKeepingFocus(event, onReplay)}
      size="icon"
      variant="outline"
    >
      <RotateCcwIcon aria-hidden="true" />
    </Button>
  );
}
