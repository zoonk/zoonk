"use client";

import { SureButton } from "../app/sure-button";
import { usePlanChange } from "./use-plan-change";

/** Changes what a school pays, once whoever pressed it has read what that does. */
export function PlanChangeButton({
  change,
  children,
  className,
  description,
  title,
}: {
  change: Parameters<ReturnType<typeof usePlanChange>["send"]>[0];
  /** What the button says, here and in the question. */
  children: string;
  className?: string;
  description: string;
  title: string;
}) {
  const { busy, send } = usePlanChange();

  return (
    <SureButton
      busy={busy}
      className={className}
      description={description}
      onSure={(close) => send(change, close)}
      title={title}
      variant="outline"
    >
      {children}
    </SureButton>
  );
}
