"use client";

import { useExtracted, useFormatter } from "next-intl";

export function useGoalSlots() {
  const t = useExtracted();
  const format = useFormatter();

  return (used: number, limit: number) => {
    const count = t("{held} of {total}", {
      held: format.number(used),
      total: format.number(limit),
    });

    return {
      count,
      overLimit:
        used > limit
          ? { count, label: t("Make room"), pauses: format.number(used - limit + 1) }
          : null,
    };
  };
}
