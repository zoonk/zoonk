"use client";

import { useTakingLong } from "@zoonk/ui/hooks/use-taking-long";
import { useExtracted } from "next-intl";

/** A call's feedback takes a few seconds, an exam's grade 13 to 33 s (about 23 for most). */
const SLOW_SAVE_MS = { feedback: 20_000, grade: 45_000 } as const;

export function SavingLine({ grading }: { grading: boolean }) {
  const t = useExtracted();
  const afterMs = SLOW_SAVE_MS[grading ? "grade" : "feedback"];
  const isSlow = useTakingLong({ active: true, afterMs });

  if (grading) {
    return isSlow
      ? t("Still rating your speaking. This is taking longer than usual.")
      : t("Rating your speaking on the exam’s criteria. It usually takes about half a minute.");
  }

  return isSlow
    ? t("Still writing your feedback. This is taking longer than usual.")
    : t("Writing your feedback…");
}
