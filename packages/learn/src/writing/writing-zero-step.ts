"use client";

import { type WritingResult } from "@zoonk/core/exams/essays/writing-contract";
import { useExtracted } from "next-intl";

type ZeroKind = NonNullable<WritingResult["zeroKind"]>;

/**
 * A zeroed answer's next step, by the rule it broke. The notice's rule shows above it, so the step
 * is the one action, with no line restating it.
 */
export function useZeroStepTitle() {
  const t = useExtracted();

  return function zeroTitle(zeroKind: ZeroKind | undefined): string | null {
    switch (zeroKind) {
      case "blank":
        return t("Write an answer");
      case "offTopic":
        return t("Answer the question asked");
      case "wrongForm":
        return t({
          description:
            "The next step of a written answer zeroed for being in the wrong form, such as a list where an essay was asked.",
          message: "Write it in the form asked",
        });
      case "tooFewLines":
        return t({
          description:
            "The next step of a written answer zeroed for being shorter than the exam's minimum number of lines.",
          message: "Reach the minimum length",
        });
      case "copiedSupport":
        return t("Use your own words");
      case "identification":
        return t("Leave out anything that identifies you");
      case undefined:
        return null;
      default:
        return zeroKind satisfies never;
    }
  };
}
