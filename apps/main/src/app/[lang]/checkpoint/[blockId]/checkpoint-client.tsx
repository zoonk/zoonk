"use client";

import { SessionCeremony } from "@/components/learn/session-ceremony";
import { useRouter } from "@/i18n/navigation";
import { sendStudyAnswer } from "@/lib/session/study-answer-request";
import { finishStudyBlockAction } from "@/lib/session/study-session-actions";
import { type CheckpointView } from "@zoonk/core/checkpoints/checkpoint-contract";
import { type LearnBuddy } from "@zoonk/learn/buddies/use-buddy-name";
import {
  type CheckpointActions,
  CheckpointScreen,
} from "@zoonk/learn/checkpoints/checkpoint-screen";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useMemo } from "react";

export function CheckpointClient({
  buddy,
  checkpoint,
  continueHref,
  soundsEnabled,
}: {
  buddy: LearnBuddy;
  checkpoint: CheckpointView;
  continueHref: string;
  soundsEnabled: boolean;
}) {
  const { blockId, sessionId } = checkpoint;
  const router = useRouter();

  const actions = useMemo<CheckpointActions>(() => {
    const ids = { blockId, sessionId };

    return {
      answer: async (input) => {
        const outcome = await sendStudyAnswer({ ...ids, ...input });

        if (outcome.status !== "answered") {
          router.refresh();
        }

        return outcome.status === "answered"
          ? {
              isCorrect: outcome.feedback.isCorrect,
              reinforcementLessons: outcome.feedback.reinforcementLessons,
              transcript: outcome.feedback.transcript,
            }
          : null;
      },
      finish: async () => {
        const outcome = await finishStudyBlockAction({ ...ids, timeZone: getLocalTimeZone() });
        return outcome.status === "finished" ? outcome.moment : null;
      },
    };
  }, [blockId, router, sessionId]);

  const hrefs = useMemo(() => ({ continue: continueHref, exit: "/today" }), [continueHref]);

  return (
    // A link back opens the duel as the server has it now; Back and forward keep the screen as it was.
    <CheckpointScreen
      actions={actions}
      buddy={buddy}
      checkpoint={checkpoint}
      hrefs={hrefs}
      soundsEnabled={soundsEnabled}
      renderCeremony={(moments, onClose) => (
        <SessionCeremony buddy={buddy} moments={moments} onClose={onClose} />
      )}
      key={`${router.bfcacheId}:${checkpoint.questions.map((question) => question.itemId).join(",")}`}
    />
  );
}
