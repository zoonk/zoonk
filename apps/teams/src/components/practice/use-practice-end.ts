"use client";

import { type SeenPractice } from "@zoonk/core/practice/see-practice";
import { useState, useTransition } from "react";
import { type PracticeAnswer, usePracticeAction } from "./use-practice-action";

type Review = NonNullable<SeenPractice["end"]>["review"];

/** How a practice ends. The press that ends it also asks for the moment it turned, which comes after. */
export function usePracticeEnd({
  askEnd,
  askReview,
  practice,
}: {
  askEnd: () => Promise<PracticeAnswer>;
  askReview: () => Promise<{ isFailed: true } | { review: Review }>;
  practice: SeenPractice;
}) {
  const [review, setReview] = useState<Review>(null);
  const [isReviewing, startReview] = useTransition();
  const { isBusy: isEnding, run } = usePracticeAction();

  function askForReview() {
    setReview(null);

    startReview(async () => {
      const answer = await askReview().catch(() => null);

      if (answer && "review" in answer) {
        setReview(answer.review);
      }
    });
  }

  function end() {
    run(async () => {
      const failed = await askEnd();

      if (!failed) {
        askForReview();
      }

      return failed;
    });
  }

  return {
    askForReview,
    end,
    ended: practice.end && { ...practice.end, review: review ?? practice.end.review },
    isEnding,
    isReviewing,
  };
}
