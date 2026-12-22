"use client";

import {
  type ChallengeDestination,
  type ChallengeView,
} from "@zoonk/core/checkpoints/challenge-contract";
import { type HelpLimit } from "@zoonk/learn/_components/help-limit-notice";
import { type ChallengeActions, ChallengeScreen } from "@zoonk/learn/challenge/challenge-screen";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { noteAppWrite } from "@zoonk/learner-web/lib/http/app-write-ledger";
import { useReadAgainAfterWrites } from "@zoonk/learner-web/lib/http/use-read-again-after-writes";
import { STUDY_SESSION_PARAM } from "@zoonk/learner-web/lib/lessons/lesson-player-params";
import { requestQuestionWriting } from "@zoonk/learner-web/lib/questions/question-writing";
import { answerHere, openingHere } from "@zoonk/learner-web/lib/session/tap-answer";
import { useResetWhenDone } from "@zoonk/learner-web/lib/use-reset-when-done";
import { useWorkflowRun } from "@zoonk/learner-web/lib/workflow/use-workflow-run";
import { getLocalTimeZone } from "@zoonk/utils/time-zone";
import { useEffect, useEffectEvent, useMemo, useState, useTransition } from "react";
import { startChallengeAction } from "./challenge-actions";
import { ChallengeSkeleton } from "./challenge-skeleton";

function getBlockHref({ blockId, search }: { blockId: string; search: string }) {
  return `/checkpoint/${blockId}${search}` as const;
}

type StartOutcome = Awaited<ReturnType<ChallengeActions["start"]>>;

type Writing = { generationId: string; kind: "writing" } | { kind: "refused"; limit: HelpLimit };

type ScreenProps = Omit<React.ComponentProps<typeof ChallengeScreen>, "writing">;

function requestChallengeWriting(planItemId: string) {
  return requestQuestionWriting(`/challenges/${encodeURIComponent(planItemId)}/generations`);
}

function WritingChallenge({
  generationId,
  onEnded,
  onReady,
  restart,
  screen,
}: {
  generationId: string;
  onEnded: () => void;
  onReady: () => void;
  restart: () => Promise<string | null>;
  screen: ScreenProps;
}) {
  const run = useWorkflowRun({ generationId, kind: "challengeQuestions", onReady, restart });
  const failed = run.failure === "generation";
  const end = useEffectEvent(onEnded);

  useEffect(() => {
    if (failed) {
      end();
    }
  }, [failed]);

  return <ChallengeScreen {...screen} writing={{ kind: "writing", run }} />;
}

type ChallengeClientProps = {
  challenge: ChallengeView;
  sessionId: string | null;
  soundsEnabled: boolean;
};

function ChallengeVisit({
  challenge,
  onDone,
  sessionId,
  soundsEnabled,
}: ChallengeClientProps & { onDone: () => void }) {
  const router = useRouter();
  const { planItemId } = challenge;
  const search = sessionId ? `?${STUDY_SESSION_PARAM}=${sessionId}` : "";
  const [writing, setWriting] = useState<Writing | null>(null);
  const [rereading, startRereading] = useTransition();
  const waiting = useReadAgainAfterWrites(challenge);

  const { actions, openWritten, startAfterWriting } = useMemo(() => {
    const open = ({ blockId }: Pick<ChallengeDestination, "blockId">): StartOutcome => {
      router.push(getBlockHref({ blockId, search }));
      return "started";
    };

    const startOnce = async (
      afterWriting: boolean,
      here: () => Promise<boolean>,
    ): Promise<StartOutcome | "questionsNeeded"> => {
      const answered = await answerHere(
        noteAppWrite(startChallengeAction(planItemId, getLocalTimeZone(), afterWriting)),
        here,
      );

      if (typeof answered === "string") {
        return answered === "left" ? "started" : "failed";
      }

      const started = answered.answer;

      // None of these is worth retrying: the intro, read again, says where it stands.
      if (started === "notToday") {
        startRereading(() => router.refresh());
        return started;
      }

      // A kept intro can say Continue after another tab already finished this block.
      if (started === "blockFinished" && challenge.blockId) {
        return open({ blockId: challenge.blockId });
      }

      if (started === "plusRequired") {
        router.refresh();
        return "plusRequired";
      }

      if (!started || typeof started === "string") {
        return started === "blockFinished" ? "failed" : (started ?? "failed");
      }

      return open(started);
    };

    const write = async (here: () => Promise<boolean>): Promise<StartOutcome> => {
      const asked = await answerHere(requestChallengeWriting(planItemId), here);

      if (typeof asked === "string") {
        return asked === "left" ? "started" : "failed";
      }

      const result = asked.answer;

      if (result.status === "writing") {
        setWriting({ generationId: result.generationId, kind: "writing" });
        return "writing";
      }

      if (result.status === "refused") {
        setWriting({ kind: "refused", limit: result.limit });
        return "writing";
      }

      const again = result.status === "ready" ? await startOnce(true, here) : "failed";
      return again === "questionsNeeded" ? "failed" : again;
    };

    const start = async (afterWriting: boolean): Promise<StartOutcome> => {
      onDone();
      const here = openingHere();
      const outcome = await startOnce(afterWriting, here);
      return outcome === "questionsNeeded" ? write(here) : outcome;
    };

    const challengeActions: ChallengeActions = { start: () => start(false) };

    return {
      actions: challengeActions,
      openWritten: () => startOnce(true, openingHere()),
      startAfterWriting: () => start(true),
    };
  }, [challenge.blockId, onDone, planItemId, router, search, startRereading]);

  const hrefs = useMemo(
    () => ({
      exit: "/today",
      open: challenge.blockId ? getBlockHref({ blockId: challenge.blockId, search }) : null,
    }),
    [challenge.blockId, search],
  );

  if (waiting) {
    return <ChallengeSkeleton />;
  }

  const screen = { actions, challenge, hrefs, rereading, soundsEnabled };

  if (writing?.kind !== "writing") {
    return <ChallengeScreen {...screen} writing={writing} />;
  }

  return (
    <WritingChallenge
      generationId={writing.generationId}
      onEnded={() => void openWritten()}
      onReady={() =>
        void startAfterWriting().then((outcome) => {
          if (outcome !== "started" && outcome !== "writing") {
            setWriting(null);
          }
        })
      }
      restart={async () => {
        const again = await requestChallengeWriting(planItemId);
        return again.status === "writing" ? again.generationId : null;
      }}
      screen={screen}
    />
  );
}

/** Back or a link shows this page as it was left, so a visit that started or moved its block starts over. */
export function ChallengeClient(props: ChallengeClientProps) {
  const reset = useResetWhenDone();
  return <ChallengeVisit key={reset.key} {...props} onDone={reset.done} />;
}
