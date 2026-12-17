"use client";

import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { useExtracted } from "next-intl";
import { countSetStops } from "../session/set-stops";

export function useSetProgressText() {
  const t = useExtracted();

  return (stops: readonly Pick<GoalStop, "status">[]): string => {
    const { done, total } = countSetStops(stops);

    return t({
      description:
        "[session-progress] Read aloud for a line of study steps: how many of them are done, such as “1 of 4 done”.",
      message:
        "{done, plural, =0 {# of {total, number} done} one {# of {total, number} done} other {# of {total, number} done}}",
      values: { done, total },
    });
  };
}
