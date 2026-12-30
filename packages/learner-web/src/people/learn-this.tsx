"use client";

import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useSendGoal } from "../lib/goals/use-send-goal";

/** Starts a goal from what somebody did, the way a typed one starts. */
export function LearnThis({
  className,
  goal,
  variant,
}: { className?: string; goal: string } & Pick<React.ComponentProps<typeof Button>, "variant">) {
  const t = useExtracted();
  const sendGoal = useSendGoal();

  return (
    <Button
      className={cn("grow lg:grow-0", className)}
      onClick={() => sendGoal(goal)}
      size="lg"
      variant={variant}
    >
      {t({
        description:
          "Under somebody's work or skill: starts a plan to learn to do the same. A button.",
        message: "Learn this",
      })}
    </Button>
  );
}
