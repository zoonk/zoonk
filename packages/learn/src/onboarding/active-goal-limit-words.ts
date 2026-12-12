"use client";

import { useExtracted } from "next-intl";
import { type LimitWords } from "../_components/help-limit-notice";

export function useActiveGoalLimitWords() {
  const t = useExtracted("goalErrors");

  return (reason: "activeGoals" | "guest"): LimitWords =>
    reason === "guest"
      ? {
          line: t(
            "Without an account, you study one goal. Create a free account to start another.",
          ),
        }
      : {
          line: t("Pause one in your Plan, or subscribe to study more at once."),
          title: t("That's all the goals you can study at once"),
        };
}
