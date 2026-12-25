"use client";

import { StepDots as KitStepDots } from "@zoonk/ui/components/step-dots";
import { useExtracted } from "next-intl";

/** The kit's `StepDots`, saying its step in the reader's language. */
export function StepDots({
  current,
  total,
  ...props
}: Omit<React.ComponentProps<typeof KitStepDots>, "label">) {
  const t = useExtracted();

  return (
    <KitStepDots
      current={current}
      label={t("Step {current, number} of {total, number}", { current: current + 1, total })}
      total={total}
      {...props}
    />
  );
}
