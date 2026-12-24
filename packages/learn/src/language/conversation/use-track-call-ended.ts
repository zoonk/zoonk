"use client";

import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";
import { useCallback } from "react";
import { useLearnAnalytics } from "../../learn-context";
import { type CallEndReason, type EndedCall } from "../../live-call/use-call-report";

const REASONS = {
  done: "done",
  dropped: "dropped",
  failed: "failed",
  goodbye: "goodbye",
  hardStop: "hard_stop",
  learnerEnded: "learner_ended",
  left: "character_left",
  quiet: "quiet",
  time: "time",
} as const satisfies Record<CallEndReason, string>;

const KINDS = {
  checkpoint: "checkpoint",
  examSpeaking: "exam_speaking",
  practice: "practice",
  speakingMock: "speaking_mock",
} as const satisfies Record<LanguageConversationView["kind"], string>;

export function useTrackCallEnded(kind: LanguageConversationView["kind"]) {
  const analytics = useLearnAnalytics();

  return useCallback(
    ({ durationSeconds, learnerTurns, reason, replyGaps, talkSeconds }: EndedCall) =>
      analytics.track({
        name: "Call Ended",
        properties: {
          conversation_kind: KINDS[kind],
          duration_seconds: durationSeconds,
          learner_turns: learnerTurns,
          reason: REASONS[reason],
          talk_seconds: talkSeconds,
          ...replyGaps,
        },
      }),
    [analytics, kind],
  );
}
