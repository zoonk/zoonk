"use client";

import { Button } from "@zoonk/ui/components/button";
import { usePlanChange } from "./use-plan-change";

/** One press that changes the plan or opens Stripe's page. */
export function PlanButton({
  children,
  sent,
  variant,
}: Pick<React.ComponentProps<typeof Button>, "children" | "variant"> & {
  sent: Parameters<ReturnType<typeof usePlanChange>["send"]>[0];
}) {
  const { busy, send } = usePlanChange();

  return (
    <Button busy={busy} onClick={() => send(sent)} size="lg" type="button" variant={variant}>
      {children}
    </Button>
  );
}
