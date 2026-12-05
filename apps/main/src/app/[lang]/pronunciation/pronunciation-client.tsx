"use client";

import { SessionCeremony } from "@/components/learn/session-ceremony";
import { useRouter } from "@/i18n/navigation";
import { postToApp } from "@/lib/http/post-to-app";
import { type LearnerBuddy } from "@/lib/learn/learner-buddy";
import { type PronunciationReviewsView } from "@zoonk/core/language/pronunciation/pronunciation-contract";
import {
  type PronunciationAnswerOutcome,
  PronunciationReviewScreen,
  type PronunciationRoundActions,
} from "@zoonk/learn/language/pronunciation/pronunciation-review-screen";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useMemo } from "react";
import { finishPronunciationRoundAction } from "./pronunciation-actions";

export function PronunciationClient({
  buddy,
  reviews,
}: {
  buddy: LearnerBuddy;
  reviews: PronunciationReviewsView;
}) {
  const { bfcacheId } = useRouter();

  const actions = useMemo(
    () => ({
      answer: ({
        attemptId,
        audio,
        durationMs,
        micStartupMs,
        reviewId,
        roundId,
      }: Parameters<PronunciationRoundActions["answer"]>[0]) => {
        const form = new FormData();
        form.set("attemptId", attemptId);
        form.set("audio", audio);
        form.set("durationMs", String(durationMs));
        form.set("goalId", reviews.goalId);

        if (micStartupMs !== undefined) {
          form.set("micStartupMs", String(micStartupMs));
        }

        form.set("roundId", roundId);
        form.set("timeZone", getLocalTimeZone());

        return postToApp<PronunciationAnswerOutcome>({
          body: form,
          path: `/api/pronunciation-reviews/${encodeURIComponent(reviewId)}/answers`,
        }).then((outcome): PronunciationAnswerOutcome => outcome ?? { status: "failed" });
      },
      finish: (roundId: string) =>
        finishPronunciationRoundAction(roundId, {
          goalId: reviews.goalId,
          timeZone: getLocalTimeZone(),
        }),
    }),
    [reviews.goalId],
  );

  return (
    /** Fresh link entries start a new round; answer refreshes and history keep the active cohort. */
    <PronunciationReviewScreen
      actions={actions}
      buddy={buddy}
      exitHref="/today"
      key={`${bfcacheId}:${reviews.goalId}`}
      renderCeremony={(moments, onClose) => (
        <SessionCeremony buddy={buddy} moments={moments} onClose={onClose} />
      )}
      reviews={reviews}
    />
  );
}
