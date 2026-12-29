"use client";

import { useExtracted } from "next-intl";
import { useStopTitle } from "../_components/stop-copy";
import { type StudyBlock } from "./session-types";

type BlockCopyInput = Pick<StudyBlock, "easier" | "fullReview" | "kind" | "mistakesOnly" | "title">;

export function useBlockTitle() {
  const t = useExtracted();
  // Elsewhere "Practice" names an action; here it names a block.
  const tBlock = useExtracted("practiceBlock");
  const stopTitle = useStopTitle();

  return (block: BlockCopyInput): string => {
    if (block.easier) {
      return stopTitle({ easier: true, kind: "review", number: null, title: null });
    }

    if (block.kind === "review" || block.fullReview) {
      return t({ description: "[noun] Names a review activity.", message: "Review" });
    }

    if (block.mistakesOnly) {
      return t("Practice mistakes");
    }

    // A subject's practice asks only about it; any other practice mixes topics, so none names it.
    if (block.title) {
      return t({
        description:
          'A block practising one subject the learner chose. {subject} names it, like "Percentages".',
        message: "Practice: {subject}",
        values: { subject: block.title },
      });
    }

    return tBlock({
      description: "[noun] A block of the day's practice questions, when it's the day's only one",
      message: "Practice",
    });
  };
}
