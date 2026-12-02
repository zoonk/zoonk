"use client";

import { type ActivityCheckedProps } from "../activity-renderer";
import { BalanceSteps } from "./balance-steps";
import { useBalanceSteps } from "./use-balance-steps";

/** Every move of the worked solution, with the equation it leaves. */
export function BalanceExplain({ content }: ActivityCheckedProps<"balance">) {
  const steps = useBalanceSteps(content.fields);

  return <BalanceSteps reached={steps.length} steps={steps} />;
}
