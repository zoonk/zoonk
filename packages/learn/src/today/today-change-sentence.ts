"use client";

import { type PlanChangeView } from "@zoonk/core/plans/plan-view-contract";
import { useChangeWords } from "../plan/use-change-sentence";

export function useTodayChangeWords() {
  const words = useChangeWords();

  return (change: Omit<PlanChangeView, "id">) =>
    words({ ...change, lessonsKnown: change.lessonsSkipped });
}
